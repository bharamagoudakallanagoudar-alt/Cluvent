# AGENTS.md - Cluvent

Read this file first. It is the single source of truth for every AI tool (Cursor, Antigravity, VS Code assistants).
Full product details are in `PRD.md`. Work items are in `TASKS.md`.

## What we are building
Cluvent: a college event platform for BMSCE. Public home page + news wall, three role dashboards
(Student, Club Lead, Admin), custom calendar, strict venue conflict checker, QR attendance,
auto certificates, Skill Passport, Activity Points export, login activity and audit logs.

## Stack (do not change without asking)
- Frontend: React (Vite) + Tailwind CSS, React Router, Recharts, html5-qrcode
- Backend: Node.js + Express (REST), Mongoose
- Database: MongoDB Atlas
- Auth: JWT + bcrypt, role middleware
- Other: qrcode, pdfkit, exceljs, Nodemailer, node-cron, Cloudinary (images)
- Tests: Jest (backend), Supertest for API

## Folder structure
```
cluvent/
  client/                 # React app
    src/
      components/         # shared UI (Sidebar, Calendar, StatCard...)
      pages/              # Home, Login, student/, club/, admin/
      hooks/  api/  utils/
  server/
    src/
      models/             # Mongoose schemas
      routes/             # one file per area (auth, events, ...)
      controllers/
      middleware/         # auth.js, role.js, validate.js, audit.js
      services/           # venueConflict.js, qr.js, certificate.js, points.js
      jobs/               # reminders, log cleanup (node-cron)
      tests/
  PRD.md  TASKS.md  AGENTS.md  README.md
```

## Roles
- `student`: browse, register, comment on news, own QR, skills, certificates.
- `club_lead`: own club events, scan QR, club analytics, post news. Needs Admin approval to log in.
- `admin`: approves events and Club Lead accounts, manages venues, reports, logs. Created by seed only, never by public signup.

Account status: `active | pending | rejected | suspended`. Only `active` can log in.
Login only with the BMSCE email domain from env `ALLOWED_EMAIL_DOMAIN`.

## Data models (keep exact field names)
- users: name, email, passwordHash, role, branch, year, rollNo, clubId, skillsEarned (Map<String,Number>), pointsTotal, accountStatus, approvedBy, approvedAt, rejectionReason
- clubs: name, description, logo, leadId
- venues: name, capacity, active
- events: clubId, title, description, category, venueId, startTime, endTime, seatLimit, registeredCount, registrationDeadline, status (draft|pending|approved|rejected|completed|cancelled), rejectionReason, skillsTagged[], activityPoints, posterUrl, createdBy, archived
- registrations: eventId, userId, status (registered|waitlisted|cancelled), qrToken, attended, attendedAt, checkedInBy. Unique (eventId, userId)
- certificates: registrationId, verificationId, issuedAt
- points_ledger: userId, eventId, points, creditedAt
- news_posts: clubId, authorId, authorRole, title, body, images[], eventId, status (published|removed), commentsEnabled, editedAt
- comments: postId, userId, parentId, text, reported, deleted
- login_logs: userId, role, success, ip, deviceType, browser, os, sessionId, loggedInAt, loggedOutAt (auto-delete after 90 days)
- audit_logs: actorId, role, action, targetType, targetId, details, createdAt (append-only, NO IP, keep 12 months)
- club_leadership: clubId, userId, role (primary|co-lead), status, requestedBy, approvedBy, startDate, endDate, reason
- trusted_devices (P1): userId, deviceTokenHash, deviceType, browser, os, status, decidedBy, decidedAt
- team_posts (P2)

Indexes: events (venueId, startTime, endTime); registrations unique (eventId, userId); unique qrToken, verificationId.

## Team ownership (3 members, see TEAM_PLAN.md)
- **M1 Auth & Admin:** `auth`, `admin`, `venues`, `leadership`, `devices`, `reports`, logs, Admin UI.
- **M2 Events & Calendar:** `events`, `registrations`, `venueConflict` service, calendar, heatmap, slot finder, Student UI.
- **M3 Attendance & Engagement:** `attendance`, `certificates`, `skills`, `points`, `news`, `comments`, `analytics`, `notifications`, home page, Club Lead UI.
Only edit files in your own area. Shared files (`app.js`, `App.jsx`, `AGENTS.md`, `API.md`) change only through a small PR reviewed by another member.
Until M1 merges real auth, use the stub in `server/src/middleware/auth.js` that sets `req.user = { id, role, clubId }`. This shape is a fixed contract; never change it.

## Core rules (never break)
1. **Venue conflict**: two events overlap if `existing.start < new.end AND existing.end > new.start`, same venue, status in (pending, approved), excluding the event being edited. Back-to-back (end == start) is allowed. This logic lives only in `services/venueConflict.js`. Note on insert race: T7 must insert then re-run checkVenueConflict (excluding own _id) with a deterministic tiebreak (earlier createdAt/_id wins; loser is removed and gets 409). Note for T8: admin approval must re-run the conflict check before approving.
2. **Seat limit** is enforced with one atomic update: `findOneAndUpdate({_id, registeredCount: {$lt: seatLimit}}, {$inc: {registeredCount: 1}})`. Never read-then-write. Note for future task: cancelling an event must later cascade to its registrations (cancelling active registrations); not in T9.
3. **Attendance is idempotent**: scanning the same QR twice must not double-credit points, skills or certificates. Use a transaction or conditional update.
4. **Roles are checked on the server** for every protected route. Never trust the client.
5. **Audit log** every sensitive action: approvals, rejections, suspensions, event edits and cancels, news posted or removed, comment deletes, exports.
6. Only Club Leads and Admin can post news. Students can only comment.
7. Cancelled events are archived (soft delete), never hard deleted. A Mongoose pre-find hook hides `archived: true` by default; pass `{ includeArchived: true }` for Admin reports and history. Hooks do NOT apply to `aggregate()`, so every aggregation pipeline must add `{ $match: { archived: { $ne: true } } }` itself unless it needs archived data.
8. Store all times in UTC, display in IST (Asia/Kolkata).
9. **QR scanner UI**: when a code is detected, pause the scanner and show "Processing..." until the server replies. Ignore new scans meanwhile. The server stays idempotent regardless (rule 3).
10. **Device approval (P1)**: new Club Lead device creates a Device Request for Admin. Fallback: email OTP (10 minutes, max 5 attempts) sent to the official college email. Device identified by random token cookie (store only the hash). No browser fingerprinting.

## Security rules
- Never hardcode secrets. Use `.env` and read via `process.env`. Never print or log secrets.
- Hash passwords with bcrypt. Validate every request body (zod or express-validator).
- Rate limit login and comment routes. Strip HTML from user text.
- Do not add a new npm package without saying why.

## Code style
- JavaScript (ES modules), async/await, small functions, clear names.
- API errors: `{ success: false, message }` with correct HTTP status.
- API success: `{ success: true, data }`.
- Comments only where logic is not obvious.

## How to work (important)
- Do ONE task from `TASKS.md` at a time. Do not build other features.
- For logic-heavy tasks (venue conflict, seats, attendance) write tests FIRST, then code.
- After each task: run tests, summarize changes in 3-5 lines, list files touched.
- If something in the PRD is unclear, ask instead of guessing.
- Commit per task: `feat: <task name>`.

## Commands
- `cd server && npm run dev` / `npm test`
- `cd client && npm run dev`
- Seed data: `cd server && npm run seed` (admin, venues, clubs, demo students)
- Index migration / sync: `cd server && npm run sync-indexes` (drops old strict indexes and synchronizes partial indexes on Atlas)
