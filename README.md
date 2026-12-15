# Zayd — Personal AI Money Assistant

Zayd is a mobile-first personal finance tracker. The FastAPI/MongoDB API includes account registration, login, rotating refresh tokens, password reset flow, profile settings, per-user categories, budgets, savings goals, analytics, persistent AI conversation history, audit events, rate limits, and secure response headers. The React/Vite client includes authentication, a responsive finance workspace, transaction and category management, daily activity, dashboards, reports, savings goals, settings, and AI-assisted transaction previews.

## Project layout

- `backend/app`: FastAPI application split into `api/` (routers), `database/`, `schemas/`, `security/` (auth and middleware), `services/`, `utils/` (money, timezone, observability) plus `config.py`, with pytest coverage in `backend/tests`.
- `frontend/src`: React application in JavaScript/JSX split into `pages/`, `layouts/`, `components/{common,layout,dashboard,transactions,analytics,budgets,savings,assistant,forms}`, `routes/`, `context/`, `hooks/`, `services/`, `utils/`, `constants/`, and `styles/`.
- `frontend/public/sw.js` + `frontend/public/offline.html`: installable app shell, offline fallback page, and offline transaction outbox. Bump `SHELL_VERSION` in `sw.js` with each release so clients drop stale caches.
- `render.yaml`: Render API service definition.
- `vercel.json`: Vercel SPA build and route fallback, plus no-shared-cache headers for `sw.js`.

## Local development

1. Copy `.env.example` to `backend/.env`, then fill in your MongoDB URI, a unique `JWT_SECRET`, and `GROQ_API_KEY` if you want general AI replies and transaction extraction.
2. In `backend`, create a virtual environment, install `requirements.txt`, then run `python run.py`.
3. Copy `frontend/.env.example` to `frontend/.env` if you need to change the API URL.
4. In `frontend`, run `npm install` and `npm run dev`.

The API docs are available at `/docs`; health is reported at `/api/health`.

## Environment variables

Backend: `MONGODB_URI`, `DATABASE_NAME`, `JWT_SECRET`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`, `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_TIMEOUT_SECONDS`, `FRONTEND_URL`, `ENVIRONMENT`, and optional VAPID settings.

<!-- Frontend: `VITE_API_BASE_URL`. Never put backend secrets in frontend variables. -->

## Frontend and API status

- Implemented: login/registration, responsive desktop/mobile navigation, dashboard with total, UPI and cash balance cards over the per-payment-method breakdown, daily activity, transaction CRUD with transfers between payment methods and filters, category CRUD, analytics/report export, profile/settings, and an AI chat interface.
- Transactions, categories, daily summaries, dashboard totals, analytics, budgets, savings goals, profile changes, notification preferences, and conversations use authenticated API services.
- Budget progress and analytics are computed from confirmed account transactions. Savings contributions update goal progress but do not modify the calculated account balance. `GET /api/dashboard/overview` also returns `balance_breakdown`: each payment method's opening share, its confirmed income and expenses, and its remaining balance, plus a total that always equals the closing balance. Settings → *Money at the start* assigns the opening balance across Cash, UPI, cards, bank and Other; unassigned money is reported as `opening_unallocated_minor` instead of being guessed, and an account that never set a split keeps its opening balance in Cash.
- A third transaction type, `transfer`, moves money between two payment methods (`payment_method` is the source, `to_payment_method` the destination) and has no category. Transfers are never counted as income, expenses or category spending, so they leave the total balance unchanged while shifting it between pockets; the breakdown reports them as `transfer_in_minor` / `transfer_out_minor` and always includes a `wallets` array for UPI and Cash, even at zero. `GET /api/dashboard/balances` returns that same board for the forms. Moving more than a pocket holds is rejected outright, because a transfer is always recoverable — spending more than a pocket holds is only warned about and then recorded, leaving the pocket shown as overdue. If the dashboard overview cannot load, the pocket cards wait for it rather than reporting ₹0.00 in every pocket.
- Light and dark appearance is stored on the device and applied when the app boots, so a refresh keeps the chosen theme instead of reverting to light.
- AI chat uses server-side `GROQ_API_KEY`. Money questions answered from account data are computed in the backend, never by the model; transaction requests — including "move ₹500 from UPI to cash", which the model returns as a transfer preview — create a transaction only after explicit confirmation. If `GROQ_MODEL` names a model Groq has retired, the backend retries the fallback models in `GROQ_FALLBACK_MODELS` and logs it; if none work, the error names the model or key that needs fixing instead of saving a fake reply.
- The app is installable: `public/sw.js` precaches the app shell and static assets, serves `offline.html` when a navigation cannot reach the network, and never caches `/api/` responses. An update prompt appears when a new shell version is waiting. Device push-notification delivery is still not implemented.
- While offline, new transactions are stored in a local outbox and only marked as synced after the backend accepts them; each draft carries an `idempotency_key`, which the API enforces with a unique index so a replay cannot create a duplicate.

## Remaining work

Device push-notification support (including VAPID delivery) is still to be built. Configure `GROQ_API_KEY` on the backend to enable general-purpose AI replies and transaction extraction. When releasing a new shell, raise `SHELL_VERSION` in `frontend/public/sw.js` so installed clients discard old caches.

MongoDB collections are user-owned: `users`, `transactions`, `categories`, `budgets`, `savings_goals`, `recurring_rules`, `chat_sessions`, `chat_messages`, `notifications`, and `audit_logs`. Money is represented as integer paise (`amount_minor`); timestamps are stored in UTC and displayed in the user's timezone.
