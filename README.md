# ShootFlow

Pre-production operations POC: shoot requests (vendor quotes → approval → invoice → finance) and IT assets & repairs (approvals, Slack, invoices). **Production data lives in Railway PostgreSQL** — there is no automatic backup. This repo is application code only; see [`migrations/`](migrations/) for optional manual SQL reference files (do not run without understanding impact).

## Architecture (Railway)

Two separate services in one project:

| Service | Root / build | Start command | Role |
|---------|----------------|---------------|------|
| **Frontend** | Repository root | `npm run build` then `serve -s dist` (see `railway.json`, `nixpacks.toml`) | React + Vite static app |
| **API** (`divine-nature` or similar) | `server/` | `node index.js` (see `server/railway.json`) | Express API, PostgreSQL, file uploads under `server/uploads/` |

```
Browser → Frontend (*.up.railway.app)
              ↓ HTTPS
          API (Express) → PostgreSQL
              ↓
          server/uploads/  (invoice PDFs on disk)
```

The frontend talks to the API URL configured at build/runtime (see env vars below). Uploaded shoot and repair invoices are stored on the **API service filesystem**, not in the frontend bundle.

## Local development

**Requirements:** Node.js ≥ 18, npm.

### 1. API

```bash
cd server
npm install
cp .env.local.example .env.local   # localhost Postgres only — never Railway production URL
createdb shootflow                 # once, if using Homebrew Postgres
npm start
```

In another terminal after the API is up:

```bash
cd server && npm run seed:local      # refuses non-localhost DATABASE_URL
```

Set environment variables locally (names only — use your own values):

- `DATABASE_URL` — **local** PostgreSQL (`localhost` / `127.0.0.1`). Use `server/.env.local` to override root `.env`.
- `PORT` — optional; defaults to `3001`
- `SENDGRID_API_KEY` — optional; outbound email (SendGrid HTTP API)
- `EMAIL_FROM` — optional; sender address for email
- `RESEND_API_KEY` — optional; email fallback if SendGrid is not set

```bash
npm start
```

Health check: `GET /api/health`

### 2. Frontend

From repository root:

```bash
npm install
npm run dev
```

Vite dev server defaults to port **3000**. In development, `src/App.tsx` points the API at `http://localhost:3001` when `import.meta.env.DEV` is true.

Production build:

```bash
npm run build
npm start   # serves dist/ on PORT (Railway sets PORT)
```

### Environment variables (names only)

**Frontend (optional on Railway if API URL is hardcoded in code for prod):**

- `VITE_API_URL` — full API origin, e.g. `https://your-api.up.railway.app` (no trailing slash; `https://` required on Railway)

**API:**

- `DATABASE_URL` — required in production
- `PORT` — set by Railway
- `SENDGRID_API_KEY`, `EMAIL_FROM`, `RESEND_API_KEY` — email
- `APP_URL` — optional; used in some notification links

Never commit `.env` or `.env.local`. Do not put secrets in this README.

## Deploying on Railway

1. Connect the GitHub repo to **two services**: frontend (repo root) and API (`server` root directory).
2. Add **PostgreSQL**; attach `DATABASE_URL` to the API service (variable reference).
3. Set email-related variables on the API if you use notifications.
4. Generate public domains for frontend and API; ensure the frontend build targets the correct API base URL.
5. Push to the connected branch; let Railway build and deploy **both** services.

Manual SQL or data fixes belong in [`migrations/README.md`](migrations/README.md) — not in deploy hooks.

## Manual database scripts

See [`migrations/`](migrations/). These files are **reference only**. The API also applies some schema changes on startup (`server/index.js`). **`migrations/RESET_SHOOTS_STATUS.sql` is destructive** — it resets vendor workflow state.

## Modules (app)

- **Shoots:** dashboard, vendor quote link (`?vendor=`), approvals, invoices, finance, catalog, archive, Slack settings, role panel.
- **Repairs:** IT assets & repairs, finance repairs tab, module access via Role Panel.

## Troubleshooting

- **Empty shoots after login:** hard-refresh; confirm API `GET /api/shoots` returns data; check API logs and `DATABASE_URL`.
- **Invoice upload fails:** use PDFs under the API upload size limit; confirm the **API** service was deployed (multipart route lives on API, not static frontend).
- **Vendor link spins forever:** vendor links load shoots without login; API must be reachable.

## License

Private / internal use.