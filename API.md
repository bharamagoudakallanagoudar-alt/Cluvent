# API.md - shared contract

Base path: `/api`. All responses: `{ success: true, data }` or `{ success: false, message }`.
Auth header: `Authorization: Bearer <jwt>`. Token payload and `req.user` shape (fixed): `{ id, role, clubId }` where role is `student | club_lead | admin`.

## Owner areas and main endpoints
**M1 Auth & Admin:** POST /auth/register, POST /auth/login, GET /auth/me; GET /admin/club-leads/pending, POST /admin/club-leads/:id/approve|reject|suspend; GET /admin/login-logs, GET /admin/audit-logs; CRUD /venues; GET /admin/pending (events), POST /admin/events/:id/approve|reject; leadership and devices endpoints; GET /admin/reports/semester.

**M2 Events & Calendar:** GET/POST /events, PUT/DELETE /events/:id, GET /events/heatmap, GET /events/free-slots; POST/DELETE /events/:id/register, GET /me/registrations.

**M3 Attendance & Engagement:** POST /attendance/scan, GET /events/:id/attendance; GET /me/certificates, GET /verify/:verificationId; GET /me/skills, GET /me/points, GET /admin/points/export; GET/POST /news, comments endpoints; GET /clubs/:id/analytics; notifications.

## Rules
- A change to this file needs a PR reviewed by the other members.
- Never rename a field listed in AGENTS.md data models.
