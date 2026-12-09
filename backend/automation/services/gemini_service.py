import os
import json
import re
import base64
from io import BytesIO
import requests
from PIL import Image, ImageDraw, ImageFont
from django.conf import settings
from google import genai
from google.genai import types
from automation.models import GlobalRateLimitConfig
from automation.services.storage_service import StorageService
from automation.services.video_service import VideoService


class GeminiService:
    @classmethod
    def get_client(cls) -> genai.Client | None:
        api_key = getattr(settings, 'GEMINI_API_KEY', '') or os.getenv('GEMINI_API_KEY', '')
        if api_key:
            try:
                return genai.Client(api_key=api_key)
            except Exception as e:
                print(f"Error initializing Gemini client: {e}")
                return None
        return None

    @classmethod
    def parse_command(cls, command_text: str) -> dict:
        """
        Parses the user's spoken or typed legal command (English, Roman Urdu, or Urdu script)
        into structured intent: topic, statute, platform, format, and personal avatar reply.
        """
        client = cls.get_client()
        if client:
            prompt = f"""
You are the Chief of Staff for a prominent Pakistani High Court Advocate (Chambers of Rana Shujaa Farooq Adv.).
Parse the following command from the advocate into structured JSON:
Command: "{command_text}"

JSON Structure:
{{
  "platform": "instagram" | "facebook" | "both",
  "format": "post" | "reel" | "both",
  "topic": "Concise dignified legal title in English",
  "topic_urdu": "Title in Urdu script",
  "statute_reference": "Specific Pakistani law / section (e.g., Family Courts Act 1964 Section 10(4), CrPC 498)",
  "avatar_reply": "A dignified, polite personal Chief of Staff response in Urdu or English addressing the advocate as Rana Sahib"
}}
Return only valid JSON.
"""
            try:
                response = client.models.generate_content(
                    model="gemini-3.5-flash-lite",
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        temperature=0.2
                    )
                )
                parsed = json.loads(response.text)
                return parsed
            except Exception as e:
                print(f"Gemini command parsing fallback due to: {e}")

        # Intelligent local fallback rule engine
        return cls._fallback_parse_command(command_text)

    @classmethod
    def _fallback_parse_command(cls, text: str) -> dict:
        lower = text.lower()

        # Platform detection
        has_insta = 'insta' in lower or 'انسٹا' in text
        has_fb = 'facebook' in lower or 'fb' in lower or 'فیس بک' in text
        has_both = (has_insta and has_fb) or 'both' in lower or 'dono' in lower or 'دونوں' in text

        if has_both:
            platform = 'both'
        elif has_insta:
            platform = 'instagram'
        elif has_fb:
            platform = 'facebook'
        else:
            platform = 'both'

        # Format detection
        has_reel = 'reel' in lower or 'video' in lower or 'ریل' in text or 'ویڈیو' in text
        has_post = 'post' in lower or 'graphic' in lower or 'card' in lower or 'پوسٹ' in text or 'تصویر' in text

        if has_reel and has_post:
            format_choice = 'both'
        elif has_post and not has_reel:
            format_choice = 'post'
        else:
            format_choice = 'reel'

        # Topic detection
        if any(w in lower for w in ['khula', 'خلع']):
            topic = "Khula Decrees & Procedure under Family Courts Act 1964"
            statute = "Family Courts Act 1964, Section 10(4)"
        elif any(w in lower for w in ['custody', 'bachay', 'guardian', 'حضانت']):
            topic = "Child Custody & Interim Visitation Rights in Guardian Courts"
            statute = "Guardians and Wards Act 1890, Section 12"
        elif any(w in lower for w in ['tafweez', 'clause 18', 'talaq', 'طلاق']):
            topic = "Talaq-e-Tafweez: Delegated Divorce Rights under Nikahnama Clause 18"
            statute = "Muslim Family Laws Ordinance 1961, Section 8"
        elif any(w in lower for w in ['maintenance', 'kharja', 'kharcha', 'نان نفقہ']):
            topic = "Interim Maintenance Decrees & Property Attachment Procedures"
            statute = "Family Courts Act 1964, Section 17-A"
        elif any(w in lower for w in ['bail', 'zamanat', 'ضمانت', '498']):
            topic = "Pre-Arrest Bail Jurisprudence & Section 498 CrPC Procedure"
            statute = "Code of Criminal Procedure 1898, Section 498"
        elif any(w in lower for w in ['mulzim', 'begunah', 'riha', 'saboot', 'jaj', 'judge', 'acquittal', '249', '265', 'court']):
            topic = "Criminal Trial, Burden of Proof & Acquittal Under Pakistani Law"
            statute = "Code of Criminal Procedure 1898, Sections 249-A & 265-K · Qanun-e-Shahadat Order 1984"
        else:
            topic = "Pakistani Statutory Rights & Court Procedure Advisory"
            statute = "Constitution of Pakistan 1973, Article 10-A · Code of Criminal Procedure 1898"

        format_label = "a post and reel" if format_choice == 'both' else f"a {format_choice}"
        platform_label = "Instagram and Facebook" if platform == 'both' else platform.capitalize()
        avatar_reply = f"Understood, Rana Sahib. I have drafted {format_label} on \"{topic}\" for {platform_label}. Please review and approve."

        return {
            "platform": platform,
            "format": format_choice,
            "topic": topic,
            "topic_urdu": "قانونی آگاہی و رہنمائی",
            "statute_reference": statute,
            "avatar_reply": avatar_reply,
        }

    @classmethod
    def generate_legal_content(
        cls,
        topic: str,
        statute: str,
        format_choice: str,
        user_command: str = '',
    ) -> dict:
        """
        Generates concise, Bar Council-compliant legal copy tailored to the scenario,
        with exact Pakistani law section numbers, brief practical details, and hashtags.
        """
        combined_text = f"{topic} {user_command}".lower()
        # Auto-infer specific Pakistani statute from topic/scenario if generic or missing
        if not statute or statute == "Family Courts Act 1964":
            if any(w in combined_text for w in ['tafweez', 'clause 18', 'talaq', 'طلاق']):
                statute = "Muslim Family Laws Ordinance 1961, Section 8"
            elif any(w in combined_text for w in ['custody', 'guardian', 'bachay', 'حضانت']):
                statute = "Guardians and Wards Act 1890, Sections 12 & 25"
            elif any(w in combined_text for w in ['bail', 'zamanat', '498', 'ضمانت']):
                statute = "Code of Criminal Procedure 1898, Sections 497 & 498"
            elif any(w in combined_text for w in ['cheque', '489', 'bounce', 'چیک']):
                statute = "Pakistan Penal Code 1860, Section 489-F"
            elif any(w in combined_text for w in ['stay', 'injunction', 'property', 'kabza', 'قبضہ']):
                statute = "Specific Relief Act 1877, Sections 54 & 55 / CPC Order XXXIX"
            elif any(w in combined_text for w in ['cyber', 'peca', 'blackmail', 'harassment']):
                statute = "Prevention of Electronic Crimes Act (PECA) 2016, Sections 20 & 24"
            elif any(w in combined_text for w in ['khula', 'خلع']):
                statute = "Family Courts Act 1964, Section 10(4)"
            elif any(w in combined_text for w in ['maintenance', 'kharja', 'kharcha', 'نان نفقہ']):
                statute = "Family Courts Act 1964, Section 17-A"

        config = GlobalRateLimitConfig.get_config()
        client = cls.get_client()
        if client:
            prompt = f"""
You are a senior legal content writer for Pakistani High Court Advocate {config.advocate_name} ({config.advocate_title}).
Write a concise, authoritative, and professional social media description for a {format_choice} based on the user's scenario.

User Scenario / Prompt: "{user_command or topic}"
Detected Topic: {topic}
Primary Statute Reference: {statute}

Strict Requirements:
1. DO NOT copy or repeat the user's raw prompt text. Rewrite it into a polished, dignified legal awareness description matching the scene/scenario.
2. Keep the description concise and readable (around 80–120 words, not too long).
3. Cite exact Pakistani law name(s) and section numbers relevant to the scenario (e.g. Section 10(4) Family Courts Act 1964, Section 498 CrPC, Section 489-F PPC, etc.) and give 2–3 clear, practical legal details/rights.
4. Strictly follow Pakistan Bar Council Canons of Ethics (public legal education only, no fee solicitation).
5. End with a brief chambers sign-off ({config.advocate_name} · {config.advocate_chambers} · {config.advocate_phone}) and 5–6 relevant Pakistani legal hashtags.

Return valid JSON only:
{{
  "caption": "Concise, well-formatted description with Pakistani law section citations, brief chambers sign-off, and hashtags at the end",
  "hashtags": ["#PakistanLaw", "#LegalAwarenessPK", "#LahoreHighCourt", "#KnowYourRights", "#PakistaniAdvocate"],
  "statute_reference": "{statute}",
  "preview_graphic": {{
    "title": "Short dignified legal headline (max 8 words)",
    "subtitle": "Statutory Rights & Court Procedure",
    "points": ["Concise point 1 with section", "Concise point 2", "Concise point 3"],
    "courtCitation": "PLD 2021 SC 429 · Lahore High Court",
    "barRegPassed": true
  }}
}}
"""
            try:
                response = client.models.generate_content(
                    model="gemini-3.5-flash-lite",
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        temperature=0.3
                    )
                )
                result = json.loads(response.text)
                # Ensure hashtags are also present in caption if model omitted them
                tags = result.get('hashtags') or []
                cap = (result.get('caption') or '').strip()
                if tags and not any(t in cap for t in tags):
                    cap = f"{cap}\n\n{' '.join(tags)}"
                    result['caption'] = cap
                return result
            except Exception as e:
                print(f"Gemini legal content generation fallback: {e}")

        # Local fallback content generator (concise, statute-backed, with hashtags)
        hashtags = ["#PakistanLaw", "#LegalAwarenessPK", "#LahoreHighCourt", "#KnowYourRights", "#RanaShujaaFarooqAdv"]
        caption = (
            f"⚖️ Know Your Legal Rights Under Pakistani Law\n\n"
            f"Under {statute}, Pakistani law provides clear statutory protection and a structured judicial remedy for citizens facing this issue.\n\n"
            f"• Statutory Remedy: Relief is governed strictly by {statute} with defined court timelines.\n"
            f"• Procedural Protection: Parties retain full legal standing to seek interim orders and preserve ancillary claims.\n"
            f"• High Court Precedent: Enforced in line with settled Lahore High Court and Supreme Court directives.\n\n"
            f"{config.advocate_name}\n"
            f"{config.advocate_chambers} · {config.advocate_phone}\n\n"
            f"{' '.join(hashtags)}"
        )
        return {
            "caption": caption,
            "hashtags": hashtags,
            "statute_reference": statute,
            "preview_graphic": {
                "title": topic[:60],
                "subtitle": "Statutory Procedure & Rights Under Law",
                "points": [
                    f"Governed by {statute}",
                    "Structured court timelines & interim relief",
                    "Aligned with High Court precedent"
                ],
                "courtCitation": "PLD 2021 SC 429 · Lahore High Court",
                "barRegPassed": True
            }
        }

    @classmethod
    def _overlay_advocate_footer(cls, img_bytes: bytes) -> bytes:
        """Composites a clean Advocate Chambers footer (Name, Address, Contact) at the bottom of the image."""
        import io
        try:
            config = GlobalRateLimitConfig.get_config()
            adv_name = getattr(config, 'advocate_name', '') or getattr(settings, 'ADVOCATE_NAME', 'Rana Shujaa Farooq Adv.')
            adv_addr = getattr(config, 'advocate_chambers', '') or getattr(settings, 'ADVOCATE_CHAMBERS', '4-Turner Road, Near High Court, Lahore')
            adv_phone = getattr(config, 'advocate_phone', '') or getattr(settings, 'ADVOCATE_PHONE', '+92 300 1234567')

            base = Image.open(io.BytesIO(img_bytes)).convert('RGB')
            base = base.resize((1080, 1080), Image.Resampling.LANCZOS)
            width, height = base.size

            footer_h = 150
            footer_top = height - footer_h
            overlay = Image.new('RGBA', (width, height), (0, 0, 0, 0))
            ov_draw = ImageDraw.Draw(overlay)
            ov_draw.rectangle([0, footer_top, width, height], fill=(10, 16, 32, 238))
            ov_draw.line([(40, footer_top), (width - 40, footer_top)], fill=(200, 162, 74, 255), width=3)

            combined = Image.alpha_composite(base.convert('RGBA'), overlay).convert('RGB')
            draw = ImageDraw.Draw(combined)

            try:
                font_name = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", 34)
                font_info = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 22)
            except Exception:
                font_name = font_info = ImageFont.load_default()

            draw.text((width // 2, footer_top + 46), adv_name, font=font_name, fill=(223, 190, 110), anchor="mm")
            draw.text((width // 2, footer_top + 92), f"{adv_addr}  |  {adv_phone}", font=font_info, fill=(243, 238, 227), anchor="mm")

            out = io.BytesIO()
            combined.save(out, format='PNG')
            return out.getvalue()
        except Exception as e:
            print(f"Advocate footer composite warning: {e}")
            return img_bytes

    @classmethod
    def generate_image_graphic(cls, topic: str, graphic_meta: dict) -> str:
        """
        Generates a creative visual editorial image explaining the legal topic using
        low-cost Gemini Flash Lite Image (`gemini-3.1-flash-lite-image`, fallback
        `gemini-2.5-flash-image`), composites the Advocate's Name, Address, and Contact
        footer at the bottom, and uploads to Supabase Storage.
        """
        client = cls.get_client()
        if client:
            points = graphic_meta.get('points', []) if isinstance(graphic_meta, dict) else []
            points_hint = "; ".join(str(p) for p in points[:3])
            prompt = (
                f"Create a creative, high-impact 1:1 editorial visual illustration and infographic storytelling artwork "
                f"that visually explains the legal concept: '{topic}'. "
                f"Key visual ideas to illustrate creatively: {points_hint or topic}. "
                f"Style: dignified dark navy blue and warm metallic gold, symbolic legal storytelling visuals "
                f"(scales of justice, courtroom architecture, protective shield, clear visual metaphors). "
                f"Keep the bottom 15% dark and uncluttered for branding. No garbled text, no watermarks."
            )
            for img_model in ("gemini-3.1-flash-lite-image", "gemini-2.5-flash-image"):
                try:
                    resp = client.models.generate_content(
                        model=img_model,
                        contents=prompt,
                        config=types.GenerateContentConfig(response_modalities=["IMAGE"]),
                    )
                    parts = getattr(resp.candidates[0].content, "parts", []) if getattr(resp, "candidates", None) else []
                    img_bytes = next(
                        (p.inline_data.data for p in parts if getattr(p, "inline_data", None) and p.inline_data.data),
                        None,
                    )
                    if img_bytes:
                        branded_bytes = cls._overlay_advocate_footer(img_bytes)
                        return StorageService.upload_file(branded_bytes, f"graphic_{topic[:20]}.png", "image/png")
                except Exception as e:
                    print(f"{img_model} generation notice: {e}")

        # High-res Pillow rendering fallback
        return cls._render_pillow_legal_card(topic, graphic_meta)

    @classmethod
    def _render_pillow_legal_card(cls, topic: str, graphic_meta: dict) -> str:
        width = 1080
        height = 1080
        img = Image.new('RGB', (width, height), color=(17, 26, 46))  # #111A2E
        draw = ImageDraw.Draw(img)

        # Border
        margin = 40
        draw.rectangle([margin, margin, width - margin, height - margin], outline=(200, 162, 74), width=2)
        draw.rectangle([margin + 10, margin + 10, width - margin - 10, height - margin - 10], outline=(200, 162, 74, 60), width=1)

        try:
            font_title = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", 46)
            font_sub = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 26)
            font_body = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 28)
            font_small = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 22)
        except Exception:
            font_title = font_sub = font_body = font_small = ImageFont.load_default()

        # Header
        draw.text((width // 2, 110), "LEGAL PUBLIC NOTICE & STATUTORY ADVISORY", font=font_sub, fill=(200, 162, 74), anchor="mm")
        draw.line([(180, 150), (width - 180, 150)], fill=(200, 162, 74), width=1)

        # Title
        draw.text((width // 2, 280), topic[:65], font=font_title, fill=(243, 238, 227), anchor="mm")
        if len(topic) > 65:
            draw.text((width // 2, 340), topic[65:130], font=font_title, fill=(243, 238, 227), anchor="mm")

        # Points
        points = graphic_meta.get('points', ['Statutory procedure explained', 'High Court jurisdiction', 'Protection of legal rights'])
        py = 460
        for pt in points[:3]:
            draw.rectangle([120, py, 130, py + 10], fill=(200, 162, 74))
            draw.text((150, py - 6), str(pt), font=font_body, fill=(243, 238, 227))
            py += 90

        # Footer with Advocate Name, Address & Contact
        config = GlobalRateLimitConfig.get_config()
        adv_name = getattr(config, 'advocate_name', '') or getattr(settings, 'ADVOCATE_NAME', 'Rana Shujaa Farooq Adv.')
        adv_addr = getattr(config, 'advocate_chambers', '') or getattr(settings, 'ADVOCATE_CHAMBERS', '4-Turner Road, Near High Court, Lahore')
        adv_phone = getattr(config, 'advocate_phone', '') or getattr(settings, 'ADVOCATE_PHONE', '+92 300 1234567')

        draw.line([(margin + 20, 900), (width - margin - 20, 900)], fill=(200, 162, 74, 80), width=1)
        draw.text((width // 2, 945), adv_name, font=font_sub, fill=(223, 190, 110), anchor="mm")
        draw.text((width // 2, 988), f"{adv_addr}  |  {adv_phone}", font=font_small, fill=(243, 238, 227), anchor="mm")

        buf = BytesIO()
        img.save(buf, format='PNG')
        return StorageService.upload_file(buf.getvalue(), "legal_card.png", "image/png")

    @classmethod
    def refine_video_prompt(cls, topic: str, user_command: str = '', duration: int = 10, audio_language: str = 'english') -> str:
        """
        Refines the user's raw command into a dynamic 9:16 live-action scene
        with spoken character dialogue (never static B-roll with voiceover)
        for Gemini Omni 1.1 Flash.
        """
        safe_duration = max(5, min(int(duration or 10), 90))
        lang_norm = 'urdu' if str(audio_language).strip().lower() == 'urdu' else 'english'
        scene_seed = (user_command or topic).strip()
        dialogue_lang_label = "Pakistani Urdu (اردو)" if lang_norm == 'urdu' else "English"
        fallback_prompt = (
            f"Cinematic 9:16 vertical {safe_duration}-second live-action dramatic scene enacting: {scene_seed}. "
            f"Real human characters in natural motion, expressive facial acting, dynamic medium-close and over-the-shoulder camera movement. "
            f"No static shots, no background narrator voiceover. "
            f"Audio: characters on screen speak clear, natural, emotionally grounded dialogue in {dialogue_lang_label} with realistic room ambience."
        )
        client = cls.get_client()
        if not client:
            return fallback_prompt

        refinement_instruction = f"""
You are a film director creating a {safe_duration}-second, 9:16 vertical live-action scene for Gemini Omni 1.1 Flash.

User Scene Prompt: "{scene_seed}"
Legal Context / Topic: "{topic}"
Target Video Duration: {safe_duration} seconds
MANDATORY Spoken Dialogue Language: {dialogue_lang_label}

CRITICAL RULES:
1. Treat the User Scene Prompt directly as a LIVE-ACTION SCENE and enact it visually (characters, setting, action, conflict/resolution, courtroom or office interaction as described by the user).
2. NEVER make a static video of books, gavels, or empty rooms with a background voiceover/narrator.
3. Describe real characters in motion, expressive acting, natural body language, and dynamic camera movement (tracking shot, cut-ins, medium close-ups) paced for {safe_duration} seconds.
4. Include 1-2 short, natural SPOKEN DIALOGUE lines spoken directly by the characters on screen strictly in {dialogue_lang_label} (write the spoken dialogue words in {dialogue_lang_label}—do NOT write dialogue in any other language).
5. Strictly no text overlays, no subtitles, no watermarks.
6. Return ONLY the refined scene + dialogue prompt (max 95 words).
"""
        lang_tag = (
            "Audio language: Pakistani Urdu dialogue ONLY (اردو میں مکالمے)."
            if lang_norm == 'urdu'
            else "Audio language: English dialogue ONLY."
        )
        try:
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=refinement_instruction,
                config=types.GenerateContentConfig(temperature=0.4),
            )
            refined = (response.text or "").strip()
            if refined:
                return f"{refined} {lang_tag}"
            return fallback_prompt
        except Exception as e:
            print(f"Gemini prompt refinement fallback: {e}")
            return fallback_prompt

    @classmethod
    def start_veo_video_operation(
        cls,
        topic: str,
        duration: int = 10,
        user_command: str = '',
        audio_language: str = 'english',
    ) -> tuple[str | None, str | None]:
        """
        Refines the user's prompt with Gemini 3.5 Flash Lite and starts an asynchronous
        video generation interaction with Gemini Omni 1.1 Flash (`gemini-omni-1.1-flash`).
        Returns (interaction_id, direct_video_url_if_immediate).
        """
        client = cls.get_client()
        if not client:
            return None, None

        safe_duration = max(5, min(int(duration or 10), 90))
        config = GlobalRateLimitConfig.get_config()
        resolution = config.video_resolution if config.video_resolution in ('360p', '720p') else '360p'

        refined_prompt = cls.refine_video_prompt(
            topic=topic,
            user_command=user_command,
            duration=safe_duration,
            audio_language=audio_language,
        )
        try:
            from google.genai import interactions
            interaction = client.interactions.create(
                model="gemini-omni-1.1-flash",
                input=refined_prompt,
                background=True,
                api_version="v1beta",
                response_format=interactions.VideoResponseFormat(
                    aspect_ratio="9:16",
                    duration=f"{safe_duration}s",
                    resolution=resolution,
                ),
            )
            return interaction.id, None
        except Exception as e:
            print(f"Gemini Omni 1.1 Flash operation error: {e}")
            return None, None

    @classmethod
    def _download_video_uri(cls, client, uri: str) -> bytes | None:
        try:
            api_key = getattr(settings, 'GEMINI_API_KEY', '') or os.getenv('GEMINI_API_KEY', '')
            headers = {'x-goog-api-key': api_key} if api_key else {}
            resp = requests.get(uri, headers=headers, timeout=60)
            if resp.ok:
                return resp.content
        except Exception:
            pass
        try:
            return client.files.download(file=uri)
        except Exception as e:
            print(f"Video URI download fallback failed: {e}")
        return None

    @classmethod
    def _extract_video_bytes_from_interaction(cls, client, interaction) -> bytes | None:
        """Extracts raw MP4 bytes from a completed Gemini Omni interaction."""
        # 1. Check convenience attribute `output_video`
        output_video = getattr(interaction, "output_video", None)
        if output_video:
            data = getattr(output_video, "data", None)
            if isinstance(data, bytes):
                return data
            if isinstance(data, str) and data:
                return base64.b64decode(data)
            uri = getattr(output_video, "uri", None)
            if uri:
                downloaded = cls._download_video_uri(client, uri)
                if downloaded:
                    return downloaded

        # 2. Check `steps` -> `model_output` -> `content`
        for step in getattr(interaction, "steps", None) or []:
            if getattr(step, "type", None) == "model_output":
                for content in getattr(step, "content", None) or []:
                    data = getattr(content, "data", None)
                    if isinstance(data, bytes):
                        return data
                    if isinstance(data, str) and data:
                        return base64.b64decode(data)
                    uri = getattr(content, "uri", None)
                    if uri:
                        downloaded = cls._download_video_uri(client, uri)
                        if downloaded:
                            return downloaded
        return None

    @classmethod
    def check_veo_operation_status(cls, operation_id: str) -> tuple[bool, bytes | None]:
        """
        Polls the status of an ongoing Gemini Omni 1.1 Flash background interaction.
        Returns (is_done, video_bytes).
        """
        client = cls.get_client()
        if client and operation_id:
            try:
                interaction = client.interactions.get(id=operation_id, api_version="v1beta")
                status_val = getattr(interaction, "status", None)
                if status_val == "completed":
                    video_bytes = cls._extract_video_bytes_from_interaction(client, interaction)
                    return True, video_bytes
                if status_val in ("failed", "cancelled", "incomplete", "budget_exceeded"):
                    print(f"Gemini Omni interaction ended with status={status_val}: {getattr(interaction, 'errors', None)}")
                    return True, None
                return False, None
            except Exception as e:
                print(f"Error checking Gemini Omni interaction: {e}")
                return False, None

        return True, None
