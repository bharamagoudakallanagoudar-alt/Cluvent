# Cluvent – Deployment Notes

> This file captures the hosting-agnostic configuration decisions already
> implemented in the codebase.  
> Host-specific step-by-step guides (Vercel dashboard, Render dashboard) will
> be added once the hosting is confirmed.

---

## 1. Environment Variables

### Server (`server/`)

| Name | Required | Description |
|---|---|---|
| `MONGODB_URI` | ✅ | Full MongoDB Atlas connection string |
| `JWT_SECRET` | ✅ | Random string ≥ 32 chars; rotate by restarting |
| `NODE_ENV` | ✅ | `production` in hosted environments |
| `PORT` | auto | Hosting platform injects this; fallback is `5000` |
| `CLIENT_ORIGIN` | ✅ prod | Comma-separated explicit allowed origins (see §2) |
| `TRUST_PROXY` | ✅ prod | Hop count or string (see §3). **Log warning if unset in production.** |
| `ALLOWED_EMAIL_DOMAIN` | ✅ | e.g. `bmsce.ac.in` — restricts signup to your college |
| `CLOUDINARY_CLOUD_NAME` | if images | Cloudinary upload credentials |
| `CLOUDINARY_API_KEY` | if images | |
| `CLOUDINARY_API_SECRET` | if images | |
| `EMAIL_HOST` / `EMAIL_USER` / `EMAIL_PASS` | if email | Nodemailer SMTP |

### Client (`client/`)

| Name | Required | Description |
|---|---|---|
| `VITE_API_URL` | ✅ prod | Full server base URL, e.g. `https://cluvent-api.onrender.com`.<br>Works with or without a trailing `/api`. |
| `VITE_SHOW_SAMPLE_FALLBACK` | optional | Set to `false` in production to hide demo data |

---

## 2. CORS Rules

Implemented in `server/src/app.js`.

- **`CLIENT_ORIGIN` env var** — comma-separated list of exact allowed origins.  
  Example: `https://cluvent.vercel.app,https://cluvent-preview.vercel.app`
- Trailing slashes on each origin are stripped automatically.
- **`credentials: true`** — required for JWT cookies / auth headers.
- **No wildcard (`*`)** — incompatible with `credentials: true` and explicitly forbidden.
- **Disallowed origins**: the CORS callback returns `false` (not an `Error`).  
  The browser blocks the response; the server never returns a 500 for a bad origin.
- **Local development** (when `CLIENT_ORIGIN` is unset): allows  
  `http://localhost:5173` and `http://localhost:3000` automatically.

---

## 3. `TRUST_PROXY` Rules

Implemented in `server/src/app.js`.

- Set via the `TRUST_PROXY` env var **only** — never hard-coded.
- Value is interpreted as a number if it parses as one (e.g. `"1"` → `1`),
  otherwise as an Express trust-proxy string (e.g. `"loopback"`).
- **If `NODE_ENV=production` and `TRUST_PROXY` is not set**, the server logs a
  clear warning at startup. Rate limiters will bucket all users under the
  proxy's IP, which is a security risk.
- Render (Envoy LB): set `TRUST_PROXY=1`.
- Local dev (direct): leave unset.

---

## 4. Atlas Network Access — Risk and Mitigation

Render free-tier instances do not have fixed outbound IPs, so the Atlas
Network Access list must allow `0.0.0.0/0` (all IPs) for the server to
reach the database.

**Risk**: Anyone who discovers your connection string can connect to Atlas.

**Mitigations (all required for a test deployment):**

1. Create a **dedicated database user** (`cluvent-app`) with `readWrite` on the
   `cluvent` database only — not `Atlas Admin` or `readWriteAnyDatabase`.
2. Use a **high-entropy password** (≥ 32 random characters, URL-encoded in the
   connection string).
3. Enable **TLS** on all connections (Atlas default; never disable it).
4. Set `maxPoolSize=10` in the connection string to limit concurrent DB
   connections on the free M0 tier.
5. Enable Atlas **access logging** and **database auditing** (M10+ only;
   note this is not available on M0 free tier).
6. Remove the `0.0.0.0/0` rule and replace it with specific IPs once the
   hosting provider offers fixed egress IPs (Render paid plans, Railway, Fly.io
   dedicated VMs, etc.).

---

## 5. Smoke Test Checklist

Run these after every deployment to verify the system is healthy:

- [ ] `GET /api/health` → `{ success: true, db: "connected" }`
- [ ] Student signup with a `@<ALLOWED_EMAIL_DOMAIN>` address succeeds (201)
- [ ] Student login returns a JWT (200)
- [ ] `GET /api/public/events` returns an array (200)
- [ ] `GET /api/verify/:verificationId` for a known certificate returns 200
- [ ] Check browser DevTools → Network: no CORS errors on the above requests
- [ ] Check browser DevTools → Network: `X-Content-Type-Options: nosniff` present

---

## 6. Host-Specific Steps

> **To be completed once the hosting provider is confirmed.**
>
> The guide will cover exact Vercel dashboard settings (build command, root
> directory, env vars), Render dashboard settings (start command, health check
> path, env vars), and DNS / custom domain configuration.

---

## 7. Rollback

- **Server**: re-deploy the previous Git commit from the hosting dashboard
  (Render: "Manual Deploy" → select an older commit).
- **Client**: Vercel keeps every deployment; promote the previous one from the
  Vercel dashboard ("Deployments" → "Promote to Production").
- **JWT_SECRET rotation**: generate a new secret → update `JWT_SECRET` in the
  hosting dashboard → restart the server. All existing sessions are immediately
  invalidated; users must log in again. No database change needed.

---

## 8. Periodic Maintenance & Data Reconciliation

- **Points Total Reconciliation**: `npm run reconcile-points` (dry-run) or `npm run reconcile-points -- --apply`
- **Seat Counter Reconciliation (T24a)**: `npm run reconcile-registered-count` (dry-run) or `npm run reconcile-registered-count -- --apply --db=<DATABASE_NAME>`
  - See [docs/CONCURRENCY.md](CONCURRENCY.md) for concurrency mechanics, status accounting (`registered` and `offered` hold seats), and runbook.

