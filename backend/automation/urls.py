from django.urls import path
from automation.auth_views import (
    RegisterView,
    VerifySignupOTPView,
    ResendSignupOTPView,
    LoginView,
    JWTRefreshView,
    LogoutView,
    MeView,
    ChangePasswordView,
    RequestPasswordOTPView,
    VerifyOTPResetPasswordView,
)
from automation.views import (
    ParseCommandView,
    ApproveJobView,
    JobStatusView,
    UploadJobMediaView,
    PublishJobView,
    PublishStatusView,
    HistoryListView,
    QuotaStatusView,
    OutroCardSettingsView,
    MetaCredentialsSettingsView,
    SchedulePendingJobView,
    DeleteJobView,
    ProcessScheduledJobsView,
    VideoQualitySettingsView,
)

urlpatterns = [
    # Authentication (JWT + Blacklist + EmailJS OTP)
    path('auth/register/', RegisterView.as_view(), name='auth_register'),
    path('auth/register/verify-otp/', VerifySignupOTPView.as_view(), name='auth_register_verify_otp'),
    path('auth/register/resend-otp/', ResendSignupOTPView.as_view(), name='auth_register_resend_otp'),
    path('auth/login/', LoginView.as_view(), name='auth_login'),
    path('auth/refresh/', JWTRefreshView.as_view(), name='auth_refresh'),
    path('auth/logout/', LogoutView.as_view(), name='auth_logout'),
    path('auth/me/', MeView.as_view(), name='auth_me'),
    path('auth/change-password/', ChangePasswordView.as_view(), name='auth_change_password'),
    path('auth/password-reset/request-otp/', RequestPasswordOTPView.as_view(), name='auth_request_otp'),
    path('auth/password-reset/verify-otp/', VerifyOTPResetPasswordView.as_view(), name='auth_verify_otp'),

    path('commands/parse/', ParseCommandView.as_view(), name='parse_command'),
    path('jobs/schedule-pending/', SchedulePendingJobView.as_view(), name='schedule_pending_job'),
    path('jobs/process-scheduled/', ProcessScheduledJobsView.as_view(), name='process_scheduled_jobs'),
    path('jobs/<str:job_identifier>/approve/', ApproveJobView.as_view(), name='approve_job'),
    path('jobs/<str:job_identifier>/status/', JobStatusView.as_view(), name='job_status'),
    path('jobs/<str:job_identifier>/media/', UploadJobMediaView.as_view(), name='upload_job_media'),
    path('jobs/<str:job_identifier>/publish/', PublishJobView.as_view(), name='publish_job'),
    path('jobs/<str:job_identifier>/publish-status/', PublishStatusView.as_view(), name='publish_status'),
    path('jobs/<str:job_identifier>/', DeleteJobView.as_view(), name='delete_job'),
    path('history/', HistoryListView.as_view(), name='history_list'),
    path('quota/', QuotaStatusView.as_view(), name='quota_status'),
    path('settings/outro-card/', OutroCardSettingsView.as_view(), name='outro_card_settings'),
    path('settings/meta/', MetaCredentialsSettingsView.as_view(), name='meta_credentials_settings'),
    path('settings/video-quality/', VideoQualitySettingsView.as_view(), name='video_quality_settings'),
]

