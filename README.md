# LawyerAssistant

AI-powered legal content, poster, and video reel automation platform with a Django REST backend (`backend/`) and a React + Vite + TypeScript frontend (`frontend/`).

## Repository Structure

```text
.
├── backend/                  # Django 5 + DRF API & AI/Meta automation services
│   ├── automation/           # Models, views, serializers, services, migrations, tests
│   ├── core/                 # Django settings, URLs, WSGI/ASGI entrypoints
│   ├── .env.example          # Backend environment variable template
│   ├── requirements.txt      # Production / Vercel Python dependencies
│   ├── requirements-local.txt# Local dependencies (includes imageio-ffmpeg)
│   └── vercel.json           # Vercel Python serverless configuration
├── frontend/                 # React 18 + Vite + TypeScript SPA
│   ├── src/                  # Components, API hooks, types
│   ├── .env.example          # Frontend environment variable template
│   ├── package.json
│   └── vercel.json           # Vercel Vite SPA configuration
├── .gitignore
└── README.md
```

---

## Local Development Setup

### 1. Backend (`backend/`)

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements-local.txt
cp .env.example .env
```

Fill in your values in `backend/.env`, then run migrations and start the server:

```bash
python manage.py migrate
python manage.py runserver
```

To run the backend test suite (using local SQLite):

```bash
DATABASE_URL="" python manage.py test automation
```

### 2. Frontend (`frontend/`)

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

By default in development, Vite proxies `/api` and `/media` to `VITE_BACKEND_URL` or `http://localhost:8000`.

---

## Environment Variables

### Backend (`backend/.env.example`)

| Variable | Description |
| --- | --- |
| `DEBUG` | `True` for local dev, `False` for production |
| `SECRET_KEY` | Django cryptographic secret key |
| `ALLOWED_HOSTS` | Comma-separated allowed hostnames (e.g. `.vercel.app,localhost,127.0.0.1`) |
| `DATABASE_URL` | PostgreSQL connection string (e.g. Neon); falls back to SQLite if unset |
| `GEMINI_API_KEY` | Google Gemini API key |
| `SUPABASE_URL` | Supabase project URL for media storage |
| `SUPABASE_KEY` | Supabase service/anon key |
| `SUPABASE_BUCKET_NAME` | Supabase storage bucket name |
| `META_PAGE_ID` | Facebook Page ID |
| `META_PAGE_ACCESS_TOKEN` | Meta Graph API Page access token |
| `META_INSTAGRAM_ACCOUNT_ID` | Connected Instagram Business Account ID |
| `ADVOCATE_NAME` | Advocate name shown on letterhead & generated media |
| `ADVOCATE_TITLE` | Advocate title / designation |
| `ADVOCATE_PHONE` | Contact phone number |
| `ADVOCATE_CHAMBERS` | Chambers / office address |

Optional production variable:
- `CSRF_TRUSTED_ORIGINS`: Comma-separated origins (defaults to `https://*.vercel.app`).

### Frontend (`frontend/.env.example`)

| Variable | Description |
| --- | --- |
| `VITE_BACKEND_URL` | Base URL of the deployed backend (e.g. `https://your-backend.vercel.app`) |

---

## Deploying to Vercel

Deploy `backend/` and `frontend/` as **two separate Vercel projects** connected to the same GitHub repository (`main` branch).

### 1. Deploy Backend

1. Import the repository in Vercel and set **Root Directory** to `backend`.
2. Vercel will detect `backend/vercel.json` (`@vercel/python`, `python3.12`, `core/wsgi.py`).
3. Add all environment variables from `backend/.env.example` in the Vercel project settings (set `DEBUG=False`, provide `DATABASE_URL` for Neon PostgreSQL, and include `.vercel.app` in `ALLOWED_HOSTS`).
4. Deploy and copy your backend URL (e.g. `https://lawyer-assistant-api.vercel.app`).

> **Note on FFmpeg in Serverless:** `backend/requirements.txt` intentionally excludes `imageio-ffmpeg` (~68 MB wheel) so the deployment stays within Vercel's serverless bundle size limit. On Vercel, video generation safely skips FFmpeg outro stitching and returns the generated MP4 directly. Full FFmpeg outro stitching is enabled when running locally or on a container/VPS host with `requirements-local.txt`.

### 2. Deploy Frontend

1. Import the same repository in Vercel a second time and set **Root Directory** to `frontend`.
2. Framework Preset: **Vite** (configured via `frontend/vercel.json` with `vite build`, output `dist`, and SPA rewrites).
3. Add `VITE_BACKEND_URL` in Environment Variables pointing to your deployed Vercel backend URL.
4. Deploy.
