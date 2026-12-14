import os
import secrets
from datetime import timedelta

import requests
from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken, BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from automation.models import PasswordResetOTP

User = get_user_model()


def _user_payload(user):
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "full_name": user.get_full_name() or user.username,
    }


def _tokens_for_user(user):
    refresh = RefreshToken.for_user(user)
    return {
        "refresh": str(refresh),
        "access": str(refresh.access_token),
        "user": _user_payload(user),
    }


def _blacklist_all_user_tokens(user):
    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)


def _send_emailjs_otp(to_email: str, otp_code: str, user_name: str) -> tuple[bool, str]:
    """
    Sends the 6-digit OTP via EmailJS REST API (`https://api.emailjs.com/api/v1.0/email/send`).
    Template variables passed: to_email, otp_code, user_name, from_email, reply_to.
    """
    host_email = getattr(settings, 'EMAILJS_HOST_EMAIL', '') or os.getenv('EMAILJS_HOST_EMAIL', '')
    service_id = getattr(settings, 'EMAILJS_SERVICE_ID', '') or os.getenv('EMAILJS_SERVICE_ID', '')
    template_id = getattr(settings, 'EMAILJS_TEMPLATE_ID', '') or os.getenv('EMAILJS_TEMPLATE_ID', '')
    public_key = getattr(settings, 'EMAILJS_PUBLIC_KEY', '') or os.getenv('EMAILJS_PUBLIC_KEY', '')
    private_key = getattr(settings, 'EMAILJS_PRIVATE_KEY', '') or os.getenv('EMAILJS_PRIVATE_KEY', '')

    if not (service_id and template_id and public_key):
        return False, "EmailJS credentials are not configured yet. Please fill EMAILJS_* in .env."

    payload = {
        "service_id": service_id,
        "template_id": template_id,
        "user_id": public_key,
        "template_params": {
            "to_email": to_email,
            "email": to_email,
            "otp_code": otp_code,
            "user_name": user_name,
            "from_email": host_email,
            "reply_to": host_email,
        },
    }
    if private_key:
        payload["accessToken"] = private_key

    try:
        resp = requests.post(
            "https://api.emailjs.com/api/v1.0/email/send",
            json=payload,
            timeout=15,
        )
        if resp.status_code in (200, 201):
            return True, ""
        return False, f"EmailJS failed ({resp.status_code}): {resp.text[:120]}"
    except Exception as e:
        return False, f"EmailJS request failed: {e}"


class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        username = (request.data.get("username") or "").strip()
        email = (request.data.get("email") or "").strip().lower()
        password = request.data.get("password") or ""
        full_name = (request.data.get("full_name") or "").strip()

        if not username or not email or not password:
            return Response(
                {"error": "Username, email, and password are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(password) < 6:
            return Response(
                {"error": "Password must be at least 6 characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if User.objects.filter(username__iexact=username, is_active=True).exists():
            return Response({"error": "Username is already taken."}, status=status.HTTP_400_BAD_REQUEST)
        if User.objects.filter(email__iexact=email, is_active=True).exists():
            return Response({"error": "An account with this email already exists."}, status=status.HTTP_400_BAD_REQUEST)

        # Reuse unverified inactive account for the same email/username if user retries signup
        user = User.objects.filter(email__iexact=email, is_active=False).first()
        if user:
            if User.objects.filter(username__iexact=username).exclude(pk=user.pk).exists():
                return Response({"error": "Username is already taken."}, status=status.HTTP_400_BAD_REQUEST)
            user.username = username
            user.first_name = full_name
            user.set_password(password)
            user.save()
        else:
            if User.objects.filter(username__iexact=username, is_active=False).exists():
                return Response({"error": "Username is already taken."}, status=status.HTTP_400_BAD_REQUEST)
            user = User.objects.create_user(
                username=username,
                email=email,
                password=password,
                first_name=full_name,
                is_active=False,
            )

        PasswordResetOTP.objects.filter(user=user, purpose="signup", is_used=False).update(is_used=True)
        otp_code = f"{secrets.randbelow(900000) + 100000}"
        PasswordResetOTP.objects.create(
            user=user,
            email=email,
            otp_code=otp_code,
            purpose="signup",
            expires_at=timezone.now() + timedelta(minutes=15),
        )

        sent, err = _send_emailjs_otp(email, otp_code, full_name or username)
        if not sent:
            return Response(
                {"error": err},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {
                "requires_otp": True,
                "email": email,
                "message": f"A 6-digit verification OTP has been sent to {email}.",
            },
            status=status.HTTP_201_CREATED,
        )


class VerifySignupOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        otp_code = (request.data.get("otp_code") or "").strip()

        if not email or not otp_code:
            return Response(
                {"error": "Email and 6-digit OTP code are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        otp_obj = (
            PasswordResetOTP.objects.filter(
                email__iexact=email,
                otp_code=otp_code,
                purpose="signup",
                is_used=False,
                expires_at__gt=timezone.now(),
            )
            .order_by("-created_at")
            .first()
        )
        if not otp_obj:
            return Response(
                {"error": "Invalid or expired verification OTP."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        otp_obj.is_used = True
        otp_obj.save()

        user = otp_obj.user
        user.is_active = True
        user.save(update_fields=["is_active"])

        return Response(_tokens_for_user(user), status=status.HTTP_200_OK)


class ResendSignupOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        if not email:
            return Response({"error": "Email is required."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email__iexact=email, is_active=False).first()
        if not user:
            return Response(
                {"error": "No pending unverified account found for this email."},
                status=status.HTTP_404_NOT_FOUND,
            )

        PasswordResetOTP.objects.filter(user=user, purpose="signup", is_used=False).update(is_used=True)
        otp_code = f"{secrets.randbelow(900000) + 100000}"
        PasswordResetOTP.objects.create(
            user=user,
            email=email,
            otp_code=otp_code,
            purpose="signup",
            expires_at=timezone.now() + timedelta(minutes=15),
        )

        sent, err = _send_emailjs_otp(email, otp_code, user.get_full_name() or user.username)
        if not sent:
            return Response({"error": err}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        return Response(
            {"sent": True, "message": f"A new 6-digit verification OTP has been sent to {email}."},
            status=status.HTTP_200_OK,
        )


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        identifier = (request.data.get("username") or request.data.get("email") or "").strip()
        password = request.data.get("password") or ""

        if not identifier or not password:
            return Response(
                {"error": "Username/email and password are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        lookup_username = identifier
        if "@" in identifier:
            matched = User.objects.filter(email__iexact=identifier).first()
            if matched:
                lookup_username = matched.username

        user = authenticate(request, username=lookup_username, password=password)
        if not user:
            inactive_user = User.objects.filter(username__iexact=lookup_username, is_active=False).first()
            if inactive_user and inactive_user.check_password(password):
                return Response(
                    {
                        "error": "Please verify your email with the 6-digit OTP before signing in.",
                        "requires_otp": True,
                        "email": inactive_user.email,
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )
            return Response(
                {"error": "Invalid username/email or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        if not user.is_active:
            return Response(
                {"error": "This account is disabled."},
                status=status.HTTP_403_FORBIDDEN,
            )

        return Response(_tokens_for_user(user), status=status.HTTP_200_OK)


class JWTRefreshView(TokenRefreshView):
    permission_classes = [AllowAny]


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = request.data.get("refresh") or ""
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except TokenError:
                pass
        return Response({"logged_out": True}, status=status.HTTP_200_OK)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(_user_payload(request.user), status=status.HTTP_200_OK)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        old_password = request.data.get("old_password") or ""
        new_password = request.data.get("new_password") or ""

        if not old_password or not new_password:
            return Response(
                {"error": "Old password and new password are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(new_password) < 6:
            return Response(
                {"error": "New password must be at least 6 characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not request.user.check_password(old_password):
            return Response(
                {"error": "Old password is incorrect."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        request.user.set_password(new_password)
        request.user.save()
        _blacklist_all_user_tokens(request.user)
        return Response(
            {
                "message": "Password updated successfully. Please sign in again with your new password.",
                "require_relogin": True,
            },
            status=status.HTTP_200_OK,
        )


class RequestPasswordOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        if not email:
            return Response({"error": "Email address is required."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email__iexact=email).first()
        if not user:
            return Response(
                {"error": "No account found with that email address."},
                status=status.HTTP_404_NOT_FOUND,
            )

        # Invalidate previous active OTPs for this user
        PasswordResetOTP.objects.filter(user=user, purpose="password_reset", is_used=False).update(is_used=True)

        otp_code = f"{secrets.randbelow(900000) + 100000}"
        PasswordResetOTP.objects.create(
            user=user,
            email=email,
            otp_code=otp_code,
            purpose="password_reset",
            expires_at=timezone.now() + timedelta(minutes=15),
        )

        sent, err = _send_emailjs_otp(email, otp_code, user.get_full_name() or user.username)
        if not sent:
            return Response(
                {"error": err},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {"sent": True, "message": f"A 6-digit OTP has been sent to {email}."},
            status=status.HTTP_200_OK,
        )


class VerifyOTPResetPasswordView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        otp_code = (request.data.get("otp_code") or "").strip()
        new_password = request.data.get("new_password") or ""

        if not email or not otp_code or not new_password:
            return Response(
                {"error": "Email, OTP code, and new password are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(new_password) < 6:
            return Response(
                {"error": "New password must be at least 6 characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        otp_obj = (
            PasswordResetOTP.objects.filter(
                email__iexact=email,
                otp_code=otp_code,
                purpose="password_reset",
                is_used=False,
                expires_at__gt=timezone.now(),
            )
            .order_by("-created_at")
            .first()
        )
        if not otp_obj:
            return Response(
                {"error": "Invalid or expired OTP code."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        otp_obj.is_used = True
        otp_obj.save()

        user = otp_obj.user
        user.set_password(new_password)
        user.save()
        _blacklist_all_user_tokens(user)

        return Response(
            {"message": "Password reset successfully. You can now sign in with your new password."},
            status=status.HTTP_200_OK,
        )
