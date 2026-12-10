# Zayd — Personal AI Money Assistant

Zayd is a mobile-first personal finance tracker. The FastAPI/MongoDB API includes account registration, login, rotating refresh tokens, password reset flow, profile settings, per-user categories, budgets, savings goals, analytics, persistent AI conversation history, audit events, rate limits, and secure response headers. The React/Vite client includes authentication, a responsive finance workspace, transaction and category management, daily activity, dashboards, reports, savings goals, settings, and AI-assisted transaction previews.

## Project layout

- `backend/app`: FastAPI application, auth/security, database and services.
- `frontend/src`: React application in JavaScript/JSX, responsive pages, charts, and centralized API client.
- `frontend/public/manifest.webmanifest`: PWA manifest foundation (service worker and offline behavior are not configured).
- `render.yaml`: Render API service definition.
- `vercel.json`: Vercel SPA build and route fallback.

## Local development

1. Copy `backend/.env.example` to `backend/.env`, then fill in your MongoDB URI, a unique `JWT_SECRET`, and `GROQ_API_KEY` if you want general AI replies and transaction extraction.
2. In `backend`, create a virtual environment, install `requirements.txt`, then run `python run.py`.
3. Copy `frontend/.env.example` to `frontend/.env` if you need to change the API URL.
4. In `frontend`, run `npm install` and `npm run dev`.

The API docs are available at `/docs`; health is reported at `/api/health`.

## Environment variables

Backend: `MONGODB_URI`, `DATABASE_NAME`, `JWT_SECRET`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`, `GROQ_API_KEY`, `GROQ_MODEL`, `FRONTEND_URL`, `ENVIRONMENT`, and optional VAPID settings.

Frontend: `VITE_API_BASE_URL`. Never put backend secrets in frontend variables.

## Frontend and API status

- Implemented: login/registration, responsive desktop/mobile navigation, dashboard, daily activity, transaction CRUD and filters, category CRUD, analytics/report export, profile/settings, and an AI chat interface.
- Transactions, categories, daily summaries, dashboard totals, analytics, budgets, savings goals, profile changes, notification preferences, and conversations use authenticated API services.
- Budget progress and analytics are computed from confirmed account transactions. Savings contributions update goal progress but do not modify the calculated account balance.
- AI chat uses server-side `GROQ_API_KEY`. Financial question summaries are computed from account data; transaction requests return a pending preview and create a transaction only after explicit confirmation. When the model key is unavailable, the API returns a clear error without saving a fake reply.
- The manifest and app icon are in place. Service-worker registration, offline behavior, and push-notification delivery remain future work.

## Remaining work

Add PWA service-worker/offline synchronization and device push-notification support before describing the app as installable or offline-ready. Configure `GROQ_API_KEY` on the backend to enable general-purpose AI replies and transaction extraction.

MongoDB collections are user-owned: `users`, `transactions`, `categories`, `budgets`, `savings_goals`, `recurring_rules`, `chat_sessions`, `chat_messages`, `notifications`, and `audit_logs`. Money is represented as integer paise (`amount_minor`); timestamps are stored in UTC and displayed in the user's timezone.
