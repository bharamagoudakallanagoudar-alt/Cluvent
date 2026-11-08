# TASKS.md - Cluvent

How to use: give Cursor ONE task at a time. Start every task with:
"Read AGENTS.md and PRD.md. Do only Task X below. Tests first where marked. Do not build anything else."
Commit after each task. New git branch per task group.

Legend: [P0] must-have, [P1] signature, [P2] only if time remains.

---

## Phase 0 - Setup
### T0.1 Project setup [P0]  **[Owner: M1]**
Create `client` (Vite React + Tailwind) and `server` (Express + Mongoose), `.env.example`, `.gitignore`, eslint/prettier, health route `GET /api/health`, Mongo connection.
Done when: both apps start, health route returns ok.

### T0.2 Seed script [P0]  **[Owner: M1]**
`npm run seed`: 1 admin, 5 BMSCE-style venues, 5 clubs, 10 demo students, 2 approved club leads.
Done when: running seed twice does not duplicate data.

## Phase 1 - Core (P0)
### T1 Models [P0]  **[Owner: ALL (each owns own models)]**
Create Mongoose schemas for users, clubs, venues, events, registrations, certificates, points_ledger, login_logs, audit_logs, club_leadership with the indexes in AGENTS.md.
Done when: models load, unique indexes exist.

### T2 Auth + roles [P0] (tests first)  **[Owner: M1]**
Register/login with JWT + bcrypt, email domain check (`ALLOWED_EMAIL_DOMAIN`), role middleware, `GET /auth/me`. Students are active on signup. Club Leads are `pending`.
Tests: wrong domain rejected, student can log in, pending Club Lead cannot, role-protected route blocks wrong role.

### T3 Club Lead approval [P0]  **[Owner: M1]**
Admin endpoints: list pending Club Leads, approve, reject (reason), suspend. Pending/rejected/suspended see a clear message on login. Email to the Club Lead (can be console log for now).
Done when: full flow works in Postman/Thunder Client.

### T4 Login logs + audit logs [P0]  **[Owner: M1]**
Record every Admin/Club Lead login (time, IP, device type, browser, OS, success/fail). Audit middleware for sensitive actions. TTL index: login_logs delete after 90 days. Lock account for 15 minutes after 5 failed logins.
Done when: logs appear in DB, failed login lockout works.

### T5 Venues [P0]  **[Owner: M1]**
Admin CRUD for venues.

### T6 Venue conflict service [P0] (TESTS FIRST - most important)  **[Owner: M2]**
Write tests first in `tests/venueConflict.test.js`: exact overlap, partial overlap (start and end side), event inside another, back-to-back allowed, different venue allowed, rejected/cancelled events ignored, editing own event does not conflict with itself.
Then implement `services/venueConflict.js`.
Done when: all tests pass.

### T7 Event CRUD + status [P0]  **[Owner: M2]**
Create (Club Lead, status `pending`), read with filters (club, category, venue, date), update (re-run conflict check), cancel (archive). Only approved events visible to students. Use the conflict service. Return the clashing event details on conflict. Add the Mongoose pre-find hook that hides archived events (with `includeArchived` option) and test that archived events never appear in the calendar or conflict check.

### T8 Admin event approval [P0]  **[Owner: M1]**
Pending queue, approve, reject with reason, show conflict result beside each. Audit log entries.

### T9 Registration + seat limit [P0] (TESTS FIRST)  **[Owner: M2]**
Tests: last seat with many parallel requests, duplicate registration blocked, deadline respected, cancel frees a seat.
Implement atomic seat update per AGENTS.md. Note for future task: cancelling an event must later cascade to its registrations (cancelling active registrations); not in T9.

### T10 QR attendance [P0] (TESTS FIRST, separate branch)  **[Owner: M3]**
Generate unique signed `qrToken` per registration, student QR view, Club Lead scan endpoint, attendance idempotent.
Tests: same QR twice does not double-count.
Frontend: html5-qrcode scanner page for Club Lead with live registered vs present counter. Lock the scanner and show "Processing..." until the server replies; ignore new scans meanwhile.

### T11 Certificate [P0] (same branch as T10)  **[Owner: M3]**
On first successful check-in, generate PDF with pdfkit, unique `verificationId`, "My Certificates" list and public `GET /verify/:id`.

### T12 Custom calendar + dashboard shell [P0]  **[Owner: M2 (shell Day 2) + each member adds own pages]**
Month/week/agenda calendar (Tailwind grid), colour by club, click an event for details and Register. Sticky-sidebar dashboard layout with a role switch to Student / Club Lead / Admin dashboards.
Done when: all three roles land on the correct dashboard.

---

## Phase 2 - Signature features (P1)
### T13 Skill Passport [P1]  **[Owner: M3]**
Events carry `skillsTagged`; verified attendance increments `skillsEarned`; levels by thresholds; student Skill Passport page.

### T14 Activity Points + export [P1]  **[Owner: M3]**
Credit points on attendance (idempotent) into `points_ledger`; Admin export to CSV/Excel in BMSCE HOD format (confirm the exact columns first).

### T15 Heatmap Calendar [P1]  **[Owner: M2]**
`GET /events/heatmap` returns count per day; calendar colours days low/medium/full; clicking a day shows events and free venues.

### T16 Smart Slot Finder [P1]  **[Owner: M2]**
`GET /events/free-slots?date&duration` reusing the conflict service; "Use this slot" pre-fills the event form.

### T17 Club analytics [P1]  **[Owner: M3]**
Registered vs attended, branch-wise and year-wise charts (Recharts), CSV download.

### T18 Notifications [P1]  **[Owner: M3]**
Email + in-app: change alerts, cancellation, approval/rejection, reminders 1 day and 1 hour before (node-cron).

### T19 Home page + news wall + comments [P1]  **[Owner: M3]**
Public home (carousel, ticker, events grid). Club Leads/Admin post news with images (Cloudinary), students comment/reply, delete rules, report button, rate limit, HTML stripped, comments on/off per post.

### T20 Reports [P1]  **[Owner: M1]**
Admin semester report (PDF/Excel): totals, club-wise, attendance %, venue utilization.

### T21 Clash detector + waitlist [P1]  **[Owner: M2]**
Warn on overlapping registrations; auto-promote first waitlisted student on cancel.

### T22 Leadership changes [P1]  **[Owner: M1]**
Leadership change requests, Admin approve/reject, old lead loses access immediately, leadership history page.

### T23 Device approval (Phase 2 security) [P1]  **[Owner: M1]**
Random device token in a secure cookie (store only its hash). First device after approval trusted; new devices create a Device Request; Admin approve/reject/revoke; limit 3 devices.
Add email OTP fallback (10 minutes, max 5 attempts) so a lead is never locked out after clearing cookies. Do NOT use browser fingerprinting. Before the viva, pre-approve all demo devices.

---

## Phase 3 - Only if time remains (P2)
- Team Finder board
- Event Buddy, streaks and badges, feedback and ratings, Club Health Score, Volunteer Manager

---

## Final polish (Week 9 buffer)
- Seed realistic BMSCE demo data (clubs, venues, events, students)
- Test the full flow on a real phone
- Deploy: client on Vercel, server on Render, DB on Atlas. Warm up the server before the viva.
- Rehearse demo: double-book a hall (blocked) -> register -> scan QR -> certificate + skill + points -> export sheet -> home page and news comment -> login activity.
