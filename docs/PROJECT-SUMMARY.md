# Cluvent Project Summary

**Project:** Cluvent, a campus clubs and events platform for BMSCE  
**Current integration branch:** `dev`  
**Status:** Local development/demo preparation; deployment is pending.

## Purpose

Cluvent brings campus club events into one place. Students can discover events, register, receive QR tickets, check in, and collect certificates and activity points. Club leads propose and operate events. Administrators approve accounts and events and manage campus venues and activity categories.

## Technology

- **Client:** React 18, Vite, Tailwind CSS, React Router, Recharts, `html5-qrcode`
- **API:** Node.js, Express, REST, Mongoose
- **Database:** MongoDB (Atlas for hosted environments; MongoDB Memory Server for isolated tests)
- **Authentication:** signed JWTs, bcrypt password hashes, Google Identity Services ID-token verification, role-based server middleware
- **Supporting libraries:** `qrcode`, PDFKit, ExcelJS, Nodemailer, Cloudinary, `node-cron`
- **Verification:** Jest and Supertest on the server; Node tests and Playwright end-to-end tests in the client

## Architecture and levels

1. **Presentation level:** the React application renders public pages and student, club-lead, admin, and proctor experiences. It calls the API through shared client wrappers and keeps authentication tokens scoped by role panel.
2. **Application level:** Express routes apply authentication, role checks, validation, rate limits and audit middleware, then call focused controllers and services.
3. **Data level:** Mongoose models and indexes persist users, clubs, venues, events, registrations, certificates, points, activity categories, login records, audit records and club leadership records in MongoDB.

The client is not an authorization boundary. Protected operations are checked again by the API. Event seat allocation uses an atomic database update, attendance is idempotent, and venue scheduling checks for overlapping time ranges.

## Database model map

| Collection/model | Purpose and key links |
|---|---|
| User | Student, club lead, admin and proctor accounts; role, status, profile and point totals |
| Club | Club directory and its lead account |
| Venue | Campus location, capacity and active state |
| Event | Club event, venue, schedule, capacity, approval state and tagged skills |
| Registration | Unique student/event booking, waitlist state, QR token and attendance |
| Certificate | Issued credential with verification ID and immutable event/student snapshots |
| PointsLedger | Per-event points credit, verification and adjustment history |
| ActivityCategory | Admin-managed points groups and point options |
| LoginLog | Login/session metadata with a 90-day TTL index |
| AuditLog | Append-only record of sensitive administrative and account actions |
| ClubLeadership | Primary/co-lead membership, approval state and dates |
| ProctorAssignment | Branch, batch and section scope assigned to proctors |

Important indexes include unique `(eventId, userId)` registrations, unique QR tokens where present, unique certificate verification IDs, venue/time event indexes, and unique activity-category codes.

## Main workflow

1. A student opens the public event directory and signs in with an allowed BMSCE account.
2. The student registers for an approved event. The API enforces seat limits atomically and the active-registration quota, then returns a QR ticket.
3. A club lead proposes an event. The API checks its venue schedule; an administrator reviews the proposal and checks conflicts again before approval.
4. At the venue, an authorized club lead scans the QR code. The API records attendance idempotently and issues the eligible certificate/points records.
5. Students view their registrations, credentials and activity points. Public certificate verification uses a verification identifier.

## Demo and testing

`server/src/scripts/seedDemoEvents.js` defines nine `[Demo]` events across multiple clubs, venues and categories. Seed scripts should be run only against the intended demo database. Model tests use an isolated in-memory MongoDB. Playwright covers protected routes and key student registration/cancellation flows. Live service tests still require configured Google, email and deployment credentials.

## Security and reliability

- Server-side role checks protect admin, club and student APIs.
- Google ID tokens are verified against the configured client ID and the BMSCE email domain. Google sign-in for lead/admin portals requires an existing account whose stored role matches the selected portal; the client cannot create or promote privileged accounts.
- Passwords are hashed; authentication and sensitive routes are rate limited.
- Audit logs are append-only, and login logs expire after 90 days.
- Venue conflicts use strict interval overlap; back-to-back events are allowed.
- Event capacity increments are atomic and repeat attendance scans cannot double-credit points/certificates.

## Current status and pending work

- Pick the correct BMSCE academic calendar cohort/semester before adding official dates.
- Authentication routes now share a responsive split layout; admin venue/category controls are available at `/admin/catalog`.
- Automated server, client and browser suites have been run locally; actual college-account and production-service checks still require credentials.
- A read-only local load smoke test is included; hosted load testing should only be planned with permission and a suitable environment.
- Configure credentials, deploy and verify the live demo later. Hosting is intentionally deferred.
- Choose the official calendar cohort and review the project report against the college submission format.

## Repository references

- Setup: `README.md`
- Product requirements: `PRD.md`
- API contracts: `API.md`
- Architecture notes: `docs/FRONTEND.md`, `docs/CONCURRENCY.md`
- Deployment checklist: `DEPLOYMENT.md`
- Team plan: `TEAM_PLAN.md`
