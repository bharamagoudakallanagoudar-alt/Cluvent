# TEAM_PLAN.md - 3 members, Cluvent

Tools: VS Code (editor), Cursor (task-by-task coding), Antigravity Pro (bigger agent tasks, browser testing).
Rule: one person per folder area, one tool editing a file at a time. Commit before switching tools.

## Who owns what
| | M1: Auth and Admin | M2: Events and Calendar | M3: Attendance and Engagement |
|---|---|---|---|
| Backend | Auth, roles, Club Lead approval, login and audit logs, venues, event approval, leadership changes, device approval + OTP, reports | Event CRUD, venue conflict service, registration + seat limit, clash detector, waitlist, heatmap, slot finder | QR attendance, certificates, Skill Passport, Activity Points + export, analytics, notifications, news + comments |
| Frontend | Login/signup, Admin dashboard (approval queues, venue matrix, logs, reports) | Dashboard shell and sidebar, custom calendar, heatmap, event pages, Student dashboard | Public home page, news wall + comments, QR scanner and QR wallet, Club Lead dashboard, certificates and Skill Passport pages |
| Hardest part | Security, logs, device flow | Venue conflict, seat race conditions | QR idempotency, PDF, news moderation |
| Tasks (TASKS.md) | T0.1, T0.2, T2, T3, T4, T5, T8, T20, T22, T23 | T6, T7, T9, T12, T15, T16, T21 | T10, T11, T13, T14, T17, T18, T19 |

Everyone owns the Mongoose models for their own collections in T1.

## Day 1 (all together, about 3 hours)
1. M1 creates the GitHub repo, adds the zip files, creates `main` and `dev` branches, sets up the Vite client and Express server (T0.1). Everyone clones.
2. Everyone reads `AGENTS.md`, `API.md`, `TASKS.md` once.
3. Add the auth stub (`req.user = { id, role, clubId }`) so M2 and M3 can start before real auth is ready.
4. Each member creates their own models (T1) and opens a PR.
5. Create a shared WhatsApp group and a 10-minute daily sync (what I did, what I will do, what is blocking).

## Week-by-week
| Week | M1 | M2 | M3 |
|---|---|---|---|
| 1 | Setup, seed, models, auth + roles (T2) | Models, venue conflict tests then service (T6) | Models, QR token generation, home page skeleton |
| 2 | Club Lead approval (T3), login and audit logs (T4), venues (T5) | Event CRUD + soft delete hook (T7), dashboard shell | Scanner page and attendance endpoint with tests (T10) |
| 3 | Event approval queue (T8), Admin dashboard | Registration + seat limit with tests (T9) | Certificates (T11) |
| 4 | Real auth merged, all dashboards guarded | Custom calendar (T12), event detail and Register | QR end-to-end test, Club Lead dashboard |
| 5 | Leadership changes (T22) | Clash detector + waitlist (T21) | Skill Passport (T13), Activity Points (T14) |
| 6 | Reports (T20) | Heatmap (T15) | Analytics (T17), notifications (T18) |
| 7 | Device approval + OTP (T23) | Smart Slot Finder (T16) | News wall + comments (T19) |
| 8 | Deployment setup, security review | Polish calendar and Student dashboard | Polish home page, PPT demo data |
| 9 (buffer) | Everyone: bug fixes, seed BMSCE data, viva rehearsal, test on real phones |

If you are ahead, pick up P2 items (Team Finder) only after all P0 and P1 are stable.

## Git workflow
- Branches: `main` (always demo-safe), `dev` (integration), `feat/<member>/<task>` (your work).
- Never push to `main` directly. PR into `dev`, another member reviews, then merge. Merge `dev` into `main` every Friday after a quick test.
- Commit message: `feat(T6): venue conflict service`. Keep commits small.
- Pull `dev` every morning before starting.
- If two people need a shared file (`app.js`, `App.jsx`), make a tiny PR just for that line.

## Definition of done (for every task)
1. Works when you run it yourself, not only when the AI says it works.
2. Tests pass (and were written first for T6, T9, T10).
3. No secrets in code, `.env` not committed.
4. Role check on the server for protected routes.
5. PR reviewed by another member, merged into `dev`.

## Starter prompt for each member (paste into Cursor or Antigravity)
**M1:** "Read AGENTS.md, API.md and TASKS.md. I am M1 (Auth and Admin). Do only Task T0.1, then wait. Stay inside my owned folders."
**M2:** "Read AGENTS.md, API.md and TASKS.md. I am M2 (Events and Calendar). Write the venue conflict tests first (T6) exactly as listed, then implement the service. Do nothing else."
**M3:** "Read AGENTS.md, API.md and TASKS.md. I am M3 (Attendance and Engagement). Create my Mongoose models (registrations QR token fields, certificates, points_ledger, news_posts, comments) as in AGENTS.md. Do nothing else."

## Working with AI tools (all three)
- One task per prompt. Paste errors back as they are.
- Read the diff before committing; ask the AI to explain anything you do not understand (you must be able to explain it in the viva).
- Never paste `.env` values or API keys into any AI chat.
- Ask for a short summary after each task and keep it in your PR description.
- Antigravity: good for multi-step tasks and testing in a browser; review its plan before approving.
