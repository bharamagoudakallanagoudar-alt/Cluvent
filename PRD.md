      Cluvent - Product Requirements Document
                        (PRD)
      College Club & Tech-Fest Schedule Hub · Final Hybrid Version 3.6 · Built for BMSCE · Name: Cluvent


1. Overview and Vision
Cluvent is a centralized web application that replaces the messy, fragmented way college events are run today
(WhatsApp groups, paper registers, loose Google Forms). It brings event discovery, registration, venue booking,
attendance, certificates and reporting into one platform with its own custom-built calendar.
This final version merges the best ideas from every earlier draft: the practical, scope-controlled core, the
automation features (Smart Slot Finder, Heatmap Calendar, Activity Points) and the community features (Skill
Passport, Team Finder). This version is built specifically for BMSCE, with a public home page and news wall,
three role-based dashboards and a comment system on news posts. It is designed to be impressive in a viva and
realistic to build in 8 weeks.
Vision: One campus network where events never clash, paperwork disappears, and every attended event builds
a student's skills.


2. Problem Statement
•   Event information is scattered across random WhatsApp groups and sheets, so students miss events.
•   Venue booking collisions happen because there is no real-time scheduling coordination.
•   Paper registers cause lost or wrong attendance data.
•   Club leads spend hours manually making and sending participation certificates.
•   Faculty find activity point validation painful, with endless physical paper verification.
•   Faculty have no proper record or report of events held in a semester.
•   Older college event websites have dated calendars and almost no automation.


3. Goals and Non-Goals
Goals
1   One centralized, good-looking calendar for all college events.
2   100% digital registration and attendance.
3   Zero venue double-booking.
4   Automate certificates, activity points and reports.
5   Turn attendance into a visible skill portfolio for students.
6   Stay buildable and demo-safe within 8 weeks.

Non-Goals (intentionally removed for scope control)
•   Voice/Chat Event Creator: parsing can break during a live demo.
•   Turnout Predictor: needs historical data that a new system does not have.
•   Google Calendar integration: replaced by the built-in custom calendar.
•   Paid ticketing, inter-college or public registration, native mobile app, live streaming.


4. Users, Roles and Permissions
Persona               Who they are                        Key needs

Student               Any student of the college          Browse the calendar, register, show a personal QR, view skills and
                                                          points, find hackathon teams, download certificates
Persona                   Who they are                        Key needs

Club Lead                 Club president or coordinator       Create and manage events for their own club, scan QR codes for
                                                              attendance, view club analytics

Admin                     Faculty coordinator or HOD          Approve or reject events with reasons, manage venues, export reports
(Faculty/HOD)                                                 and activity point sheets

Action                                         Student              Club Lead                          Admin

View approved events                           Yes                  Yes                                Yes

Register / cancel registration                 Yes                  Yes                                No

Create event                                   No                   Yes (own club)                     Yes

Edit / cancel event                            No                   Yes (own events)                   Yes (any)

Scan QR / mark attendance                      No                   Yes                                Yes

View analytics                                 No                   Own club                           All

Approve / reject event                         No                   No                                 Yes

Manage venues                                  No                   No                                 Yes

Export reports and points sheet                No                   Own club                           All

Post in Team Finder                            Yes                  Yes                                No

Post news and photos                           No                   Yes                                Yes

Comment on news                                Yes                  Yes                                Yes

Delete comments                                Own only             Own + own club posts               Any

Approve Club Lead accounts                     No                   No                                 Yes

Approve or revoke Club Lead devices            No                   No                                 Yes

Assign, replace or remove a Club Lead          No                   No                                 Yes

Request a leadership change for a club         No                   Yes (own club)                     Yes



5. Feature Matrix (Scope and Priority)
P0 = must-have for launch. P1 = signature features that make the project stand out. P2 = only if time remains.

#     Feature                                  Priority   Implementation strategy

1     Institutional authentication with        P0         JWT + role middleware in Express; login restricted to the BMSCE email
      role-based access                                   domain.

2     Three role-based dashboards              P0         One React app; after login a role switch opens the right dashboard with a
      (Student, Club Lead, Admin)                         sticky sidebar layout.

3     Login activity and audit trail for       P0         Log every login (time, IP, device, browser, OS, success or failure) plus key
      Admin and Club Leads                                actions; Admin can review it.

4     Admin approval for new Club Lead         P0         Club Lead signups stay Pending until Admin approves; pending, rejected
      accounts                                            and suspended accounts cannot log in.

5     Admin approval for new devices           P1         Login from an unrecognized device is blocked until Admin approves that
      (Club Leads) - Phase 2 security                     device; Admin can revoke devices anytime.

6     Admin-controlled Club Lead               P0         Only Admin can assign, replace or remove a Club Lead for a club; old lead
      changes (handover)                                  loses access immediately; history is kept.

7     Event CRUD with approval                 P0         Status flow: Draft, Pending, Approved or Rejected, Completed or
      workflow                                            Cancelled. Admin gives a reason on rejection.
#      Feature                                Priority   Implementation strategy

8      Custom-built calendar (month,          P0         Tailwind grid rendering events from the database directly; no third-party
       week, agenda)                                     calendar API.

9      Strict venue conflict checker          P0         Query by venue_id for overlapping start/end times across approved and
                                                         pending events; block submit and show the conflicting event.

10     Student registration with seat limit   P0         Atomic seat check to avoid race conditions; no duplicate registrations.

11     QR code attendance                     P0         Unique signed token per registration; Club Lead scans with phone camera
                                                         (html5-qrcode); one scan per student.

12     Auto-generated PDF certificate         P0         pdfkit generates it on check-in with a unique verification ID.

13     Skill Passport                         P1         Events carry skill tags; each verified attendance increments the student's
                                                         skill counters and level.

14     Activity Points auto-credit and        P1         Points credited on attendance; Admin exports CSV/Excel in the HOD
       export                                            verification format.

15     Campus Heatmap Calendar                P1         Each calendar day colored by event count and venue load (low, medium,
                                                         full); simple count query.

16     Smart Slot Finder                      P1         Given date range and duration, reuse the conflict query to list free slots or
                                                         venues; one tap fills the event form.

17     Team Finder board                      P2         Students post needed skills for a hackathon; others request to join,
                                                         matched against Skill Passport.

18     Club analytics dashboard               P1         Registered vs attended, branch-wise and year-wise charts (Recharts).

19     Notifications: change alerts and       P1         Email via Nodemailer; reminders 1 day and 1 hour before using node-cron.
       reminders

20     Clash detector and waitlist            P1         Warn on overlapping registrations; auto-promote the first waitlisted student
                                                         on cancellation.

21     Semester reports (PDF/Excel)           P1         Totals, club-wise events, attendance %, venue utilization.

22     Public home page with photo            P1         Public React page; hero carousel, ticker of latest approved news, upcoming
       carousel, news ticker and event grid              events grid with Login to Register.

23     News wall posts with comments          P1         Only Club Leads and Admin can post news and photos (published directly,
                                                         with full author record); students comment; author, post owner and Admin
                                                         can delete comments.

24     Event Buddy, streaks and badges,       P2         Add only if the P0 and P1 items are stable.
       feedback and rating, Club Health
       Score, Volunteer Manager



6. Functional Requirements
6.1 Authentication and Roles
•    Registration and login restricted to verified college email domains.
•    JWT access tokens with role-based middleware on every protected route.
•    Profile stores branch, year and roll number for analytics and reports.
•    Students can sign up themselves with their college email and log in right away (no approval needed).
•    Club Leads cannot log in on a new account until an Admin approves it. They sign up with their college email,
     club name and a short note or proof (for example a coordinator letter or club ID).
•    Club Lead account status: Pending, Active, Rejected or Suspended. Only Active accounts can log in; others
     see a clear message about their status.
•    Admin reviews each request in an Account Requests queue and chooses Approve or Reject (with a reason);
     the Club Lead gets an email either way.
•   Admin can later suspend or remove a Club Lead account, for example when a lead hands over the club.
•   Admin accounts are created only by the system owner (seeded or invited), never through public signup.
•   Approvals, rejections and suspensions are written to the audit log with who did it and when.

6.2 Event Management and Approval
Create: title, description, club, category, date, start/end time, venue, seat limit, registration deadline, poster, skill
tags and activity points. Read: calendar, grid and list views with filters for club, category, venue and date.
Update: venue or time changes re-run the conflict check and alert registered students. Delete/Cancel: cancelled
events are archived (soft delete) so reports stay accurate. Normal queries (calendar, conflict checker,
registration) hide archived events by default; only Admin reports and history can include them, and registered
students are notified.
New events start as Pending. Only Approved events appear to students. Admin sees a queue of pending events
with the venue conflict result shown next to each.

6.3 Custom Calendar and Heatmap
•   Month, week and agenda views, mobile friendly, color-coded by club or category.
•   Heatmap mode colors each day by how busy the campus is; tapping a day shows events and free venues.
•   A compact version is embedded in the Club Lead and Admin dashboards.

6.4 Venue Conflict Checker and Smart Slot Finder
•   Conflict check runs on every create and update, against approved and pending events at the same venue.
•   On conflict the form is blocked and shows the clashing event name, club and time.
•   Smart Slot Finder suggests the next free slots or alternate venues with enough capacity.

6.5 Registration, Waitlist and Clash Detector
•   One-click registration; the seat limit is enforced with an atomic update.
•   When full, students can join a waitlist; on cancellation the first student is auto-registered and notified.
•   If a new registration overlaps one the student already has, show a warning (not a block).

6.6 QR Attendance
•   A unique, signed qr_token is generated per registration and shown on the student profile.
•   The Club Lead scans it in the browser; the server marks attendance in a single transaction and rejects
    repeats.
•   Optional rotating or time-windowed validation to limit proxy attendance.
•   A live screen shows registered vs present counts.
•   The scanner locks as soon as it detects a code and shows "Processing..." until the server replies, so the same
    QR is never sent repeatedly on a slow network.

6.7 Certificates
•   On first successful check-in, the system generates a PDF certificate with student name, event, club, date and
    a verification ID.
•   Certificates are listed under "My Certificates" and can be verified through a public verification page.

6.8 Skill Passport
•   Events carry skill tags such as React, Public Speaking, UI Design.
•   Each verified attendance increments the matching skill counter; levels are derived from thresholds (for
    example Beginner, Intermediate, Advanced).
•   A shareable profile page summarizes skills, events attended and points.

6.9 Activity Points Auto-Credit
•   Each event has an activity_points value set at creation.
•   Points are credited automatically on attendance and stored in a ledger.
•   Admin exports CSV/Excel per student, department or semester in the format used for HOD verification,
    removing paper checks.

6.10 Team Finder (P2, only if time remains)
•   Students post a team request for a hackathon or fest with the skills needed.
•   Others browse and send join requests; the poster accepts or rejects.
•   Suggested matches use Skill Passport data.

6.11 Analytics and Reports
•   Club dashboard: registered vs attended, branch-wise and year-wise participation, trend over events.
•   Admin reports: total events, registrations, attendance %, club-wise activity, venue utilization; export to PDF
    and Excel.

6.12 Notifications
•   Immediate alerts on venue or time change, cancellation, approval or rejection, and waitlist promotion.
•   Reminders 1 day and 1 hour before an event.
•   Email and in-app notifications in v1.

6.13 Public Home Page and News Wall
•   Public page visible without login: hero carousel of photos from recent events, a ticker of the latest news and
    alerts, an upcoming events grid and a list of clubs.
•   Each event card has a "Login to Register" button that leads to login and then straight back to the event.
•   Only Club Leads and Admin can create news posts (text, up to a few images, optional link to an event); no
    one else has this permission. Posts go live immediately, and every post permanently records who posted it,
    their role, club and time, so accountability is always clear. Admin can remove any post, and edits are tracked.
•   Event changes and cancellations can automatically create a ticker alert.
•   Images are stored with an image service (for example Cloudinary), with file type and size limits.

6.14 Comments on News
•   Any logged-in user can comment on a news post and reply to a comment (one level of replies).
•   Comments are plain text with a length limit; HTML is stripped to prevent injection.
•   The author can edit or delete their own comment; the post owner (Club Lead) and Admin can delete any
    comment on it.
•   Any user can report a comment; reported comments are flagged for Admin review.
•   Basic rate limit (for example 5 comments per minute per user) and a simple blocked-words filter to reduce
    spam and abuse.
•   Comment count shows on each news card; the owner gets an in-app notification on new comments.
•   Comments can be turned off per post by the Club Lead or Admin.

6.15 Role Dashboards
•   All dashboards share a sticky sidebar layout; content on the right changes with the sidebar link.
•   Student: countdown banner for the next registered event, Skill Passport grid, personal calendar, QR wallet,
    points and certificates, Team Finder.
•   Club Lead: quick action cards (Create Event, Launch QR Scanner, Download Registrations), live registered
    vs present counter, club analytics, news posts and comment moderation.
•   Admin: approval queue for events, Club Lead account requests, new-device requests and leadership
    changes with Approve/Reject (reason), news moderation, login activity and audit log viewer, venue status
    matrix showing when each hall is booked, reports and Activity Points export, comment reports.

6.16 Login Activity and Audit Trail
•   Every login attempt by an Admin or Club Lead is recorded: user, role, date and time, IP address, device type,
    browser, operating system and whether it succeeded or failed.
•   Admin has a Login Activity page with filters by user, role, date and device, and can export it as CSV.
•   If a user logs in from a new device or location, they get an email alert and the entry is highlighted for Admin.
•   Users see their own active sessions and can log out of other devices; Admin can force-logout any session.
•   Repeated failed logins temporarily lock the account.
•   An audit log records key actions: event created, edited or cancelled, approvals, news posted or removed,
    comments deleted, attendance marked and exports done, each with who did it and when.
•   Logs cannot be edited or deleted from the app (append-only), so they can be trusted for investigation.

6.17 Device Approval for Club Leads (P1, Phase 2 security)
•   Implementation: after Admin approves a device, the server issues a random device token stored in a secure
    cookie and only its hash is saved in the database. This avoids unreliable browser fingerprinting.
•   Email OTP fallback: when a new device is detected, the Club Lead can instead verify it with a one-time code
    sent to their official college email (valid 10 minutes, limited attempts). This prevents lockout, for example after
    clearing cookies. Admin can switch this option off.
•   Each Club Lead has a list of trusted devices. The first device used right after the account is approved is
    registered as trusted automatically.
•   Logging in from any other device (new phone, new browser or another computer) is blocked and creates a
    Device Request for Admin; the Club Lead sees "Waiting for Admin approval for this device".
•   Admin receives a notification showing device type, browser, OS, IP and time, and chooses Approve or Reject
    (with a reason).
•   Once approved, that device is trusted and future logins from it work normally. A limit of trusted devices per
    lead (for example 3) is enforced.
•   Admin can revoke any device at any time, which logs that session out immediately.
•   Every device request, approval, rejection and revocation goes to the login log and audit log.
•   This rule applies to Club Leads; Admin accounts use their own stricter protection (for example email OTP on a
    new device).

6.18 Admin Control Over Club Leadership
•   Only Admin can assign, replace or remove a Club Lead for a club. Club Leads cannot add or promote other
    leads on their own.
•   Each club has one primary lead and optional co-leads, all approved by Admin.
•   When leadership changes (new office-bearers, handover), the current lead or the new person raises a
    Leadership Change Request naming the club and the new lead; Admin approves or rejects it with a reason.
•   The new lead account goes through the normal approval (6.1) and device approval (6.17) steps.
•   When Admin approves a change, the old lead loses Club Lead access immediately: active sessions end,
    trusted devices are cleared and the account moves back to a normal student role (or is suspended if Admin
    chooses).
•   Admin can also remove or suspend a lead directly, for example in case of misuse.
•   Events, news posts and comments created earlier stay with the club, and the original author record is never
    changed, so history remains clear.
•   A Club Leadership History page shows each club's past and current leads with dates and who approved each
    change.
•   All of this is written to the audit log.


7. Key User Flows
Flow A: Create to publish
1   Club Lead opens Create Event, optionally uses Smart Slot Finder to pick a free slot.
2   Venue conflict check passes; event is submitted as Pending.
3   Admin approves; the event appears on the calendar.

Flow B: Register to certificate and skills
1   Student sees the event on the calendar and registers (clash warning if any).
2   Reminders arrive before the event.
3   At the event, the Club Lead scans the student's QR code.
4   Attendance is recorded; certificate, skill increment and activity points are created together.

Flow C: Venue or time change
1   Club Lead edits the event; the conflict check re-runs.
2   All registered students receive an alert.

Flow D: New Club Lead account
1   The club representative signs up with college email, club name and proof.
2   The account is Pending; trying to log in shows "Waiting for Admin approval".
3   Admin reviews the request and approves or rejects it with a reason.
4   On approval the Club Lead gets an email and can log in; every later login is recorded with device details.

Flow E: New device for a Club Lead
1   The Club Lead logs in from a new phone or browser.
2   Login is blocked and a Device Request is sent to Admin.
3   Admin checks the device details and approves or rejects.
4   On approval the Club Lead logs in; the device is trusted and recorded.

Flow F: Changing the lead of an existing club
1   The current lead (or new person) submits a Leadership Change Request for the club.
2   Admin reviews and approves or rejects it.
3   On approval the old lead loses access immediately and the new lead goes through account and device
    approval.
4   The leadership history of the club is updated and logged.


8. Data Architecture
Designed for MongoDB (document model); it maps cleanly to a relational schema if needed.

Collection                Key fields

users                     _id, name, email, role, branch, year, roll_no, club_id, skills_earned (map of skill to count), points_total,
                          account_status (active, pending, rejected, suspended), approved_by, approved_at, rejection_reason

clubs                     _id, name, description, logo, lead_id

venues                    _id, name, capacity, active
Collection            Key fields

events                _id, club_id, title, description, category, venue_id, start_time, end_time, seat_limit, registration_deadline,
                      status, rejection_reason, skills_tagged[], activity_points, poster_url, created_by, archived

registrations         _id, event_id, user_id, status (registered, waitlisted, cancelled), qr_token, attended, attended_at,
                      checked_in_by

certificates          _id, registration_id, verification_id, issued_at

points_ledger         _id, user_id, event_id, points, credited_at

team_posts            _id, event_id, owner_id, skills_needed[], description, status; join_requests[] (user_id, status)

trusted_devices       _id, user_id, device_token_hash, device_type, browser, os, ip, status (pending, approved, rejected,
                      revoked), requested_at, decided_by, decided_at

club_leadership       _id, club_id, user_id, role (primary, co-lead), status (pending, active, ended, rejected), requested_by,
                      approved_by, start_date, end_date, reason

login_logs            _id, user_id, role, success, ip, device_type, browser, os, session_id, logged_in_at, logged_out_at

audit_logs            _id, actor_id, role, action, target_type, target_id, details, created_at (append-only, no IP stored)

news_posts            _id, club_id, author_id, title, body, images[], event_id (optional), author_role, status (published, removed),
                      edited_at, comments_enabled, created_at

comments              _id, post_id, user_id, parent_id (optional), text, reported, deleted, created_at

notifications         _id, user_id, type, message, read, created_at

Indexes and constraints: compound index on (venue_id, start_time, end_time); unique index on (event_id,
user_id) in registrations; unique qr_token and verification_id; index on (post_id, created_at) for comments.


9. API Overview
Area                  Endpoints (examples)

Auth                  POST /auth/register, POST /auth/login, GET /auth/me

Account requests      GET /admin/club-leads/pending, POST /admin/club-leads/:id/approve, POST /admin/club-leads/:id/reject,
                      POST /admin/club-leads/:id/suspend

Devices               GET /admin/devices/pending, POST /admin/devices/:id/approve, POST /admin/devices/:id/reject, POST
                      /admin/devices/:id/revoke, GET /me/devices

Leadership            POST /clubs/:id/leadership-requests, GET /admin/leadership-requests, POST
                      /admin/leadership-requests/:id/approve, POST /admin/leadership-requests/:id/reject, DELETE
                      /admin/clubs/:id/leads/:userId, GET /clubs/:id/leadership-history

Events                GET /events, POST /events, PUT /events/:id, DELETE /events/:id, GET /events/heatmap, GET
                      /events/free-slots

Approval              GET /admin/pending, POST /admin/events/:id/approve, POST /admin/events/:id/reject

Registration          POST /events/:id/register, DELETE /events/:id/register, GET /me/registrations

Attendance            POST /attendance/scan (QR token), GET /events/:id/attendance

Certificates          GET /me/certificates, GET /verify/:verificationId

Skills and points     GET /me/skills, GET /me/points, GET /admin/points/export

Team Finder           GET /teams, POST /teams, POST /teams/:id/join, POST /teams/:id/respond

News                  GET /news, POST /news (Club Lead/Admin only), PUT /news/:id, DELETE /news/:id

Security logs         GET /admin/login-logs, GET /admin/audit-logs, GET /me/sessions, DELETE /me/sessions/:id

Comments              GET /news/:id/comments, POST /news/:id/comments, DELETE /comments/:id, POST
                      /comments/:id/report

Reports               GET /clubs/:id/analytics, GET /admin/reports/semester
10. Tech Stack
Layer                         Choice

Frontend                      React + Tailwind CSS, custom calendar component, Recharts

Backend                       Node.js + Express (REST API)

Database                      MongoDB (Mongoose), with transactions for attendance and seat limits

Auth                          JWT + bcrypt, role middleware

QR                            qrcode (generate), html5-qrcode (camera scan)

PDF / Excel                   pdfkit (certificates, reports), exceljs (Excel/CSV)

Images                        Cloudinary (news photos and posters)

Email / jobs                  Nodemailer, node-cron

Hosting                       Vercel or Netlify (frontend), Render or Railway (backend), MongoDB Atlas



11. Non-Functional Requirements
•     Performance: calendar loads within 2 seconds for 500 events.
•     Concurrency: no overbooking under 1000 simultaneous registrations; attendance scans are idempotent.
•     Security: hashed passwords, role-protected routes, signed and unique QR tokens, input validation.
•     Privacy: student data visible only to admins and the relevant club leads; login and device logs (IP, device,
      browser) are visible only to Admin, are told to users in a short policy, and are auto-deleted after 90 days. Audit
      logs store actions without IP and are kept for 12 months.
•     Usability: mobile-first layout.
•     Auditability: log approvals, edits and cancellations.


12. Success Metrics
Metric                                                    Target (first semester)

Club events managed digitally                             90%

Student adoption                                          60% of students registered

Venue double-bookings                                     0

Events using QR attendance                                80% or more

Faculty approval time                                     Within 24 hours

Manual activity point entry                               Near zero



13. 8-Week Roadmap (plus 1 buffer week)
Weeks              Deliverables

1-2                Database models, auth and role middleware, frontend shell, event creation form, venue master list.

3-4                Custom calendar, event CRUD, approval workflow, strict venue conflict checker, Smart Slot Finder.

5-6                Registration with seat limit, QR generation and camera scanning, attendance transaction, certificate generation,
                   points ledger.

7                  Heatmap Calendar, Skill Passport, Activity Points export, analytics dashboard, notifications.

8                  Reports and CSV/Excel export, home page and news wall with comments, concurrency testing, deployment.
Weeks              Deliverables

9 (buffer)         Bug fixes, demo data, viva rehearsal. Phase 2 security: device approval for Club Leads (P1). Add P2 features
                   such as Team Finder only if everything above is stable.



14. Testing Plan
•   Unit tests for the overlap query (exact overlap, partial overlap, back-to-back events, different venue).
•   Concurrency test: many users registering for the last seat.
•   Attendance test: same QR scanned twice must not double-credit points or skills.
•   Role tests: every route checked against each role.
•   Device tests: unknown device is blocked, approved device works, revoked device is logged out immediately,
    device limit enforced.
•   Leadership tests: old lead loses access on handover, history preserved, Club Lead cannot add another lead.
•   Account approval tests: pending, rejected and suspended Club Leads cannot log in; approval enables login;
    students are unaffected.
•   Security log tests: failed and successful logins recorded, new-device alert sent, logs cannot be modified,
    force-logout works.
•   Comment tests: HTML injection, rate limit, delete permissions for author, Club Lead and Admin.
•   Manual mobile test of the calendar and QR scanner on real phones.


15. Risks and Mitigation
Risk                                                Mitigation

Scope too large for 8 weeks                         P0 first; P1 in order of the matrix; P2 only if time remains

QR scanning fails on some phones                    Manual roll-number check-in as a fallback

Proxy attendance                                    Signed tokens plus optional time window

Seat limit race conditions                          Atomic updates or transactions

Emails going to spam                                Verified sender on the college domain

Clubs do not adopt it                               Faculty mandate; pilot with 2-3 active clubs

Privacy concerns about stored IP and device data    Collect only what is needed, show a short notice, restrict access to Admin, set a
                                                    retention period

Club Lead locked out after changing phone           Quick Admin approval flow with notification; clear on-screen message; Admin
                                                    can approve from mobile

Admin is slow to approve Club Lead accounts         Email notification to Admin on each request, a reminder after 24 hours, and a
                                                    backup Admin

Abusive or spam comments                            Login required, rate limit, report button, Admin and owner moderation, option to
                                                    disable comments



16. Viva and Demo Strategy
•   Live conflict demo: try to double-book a hall and show the form blocking with the clashing event details.
•   End-to-end flow: register, scan QR, show the certificate, the skill increment and the points credit appear
    instantly.
•   Faculty value: export the Activity Points sheet to show the end of paper verification.
•   Visual impact: show the Heatmap Calendar and Smart Slot Finder.
•   Accountability demo: show the Login Activity page with device details and the audit log of who posted what.
•   Home page wow: open the public home page with carousel and ticker, post a news item, and show a live
    comment.
•   Prepare demo data: seed realistic clubs, venues, events and students before the viva.


17. BMSCE-Specific Setup
•   Email domain: restrict login to the official BMSCE domain (confirm the exact domain, for example
    @bmsce.ac.in).
•   Venues: seed the real BMSCE halls, auditoriums and labs with capacities.
•   Departments: use the actual BMSCE departments (for example CSE, ISE, ECE, EEE, ME, Civil) in profiles
    and analytics.
•   Clubs: seed the real BMSCE clubs and chapters with their leads.
•   Activity points format: match the sheet used by BMSCE HODs and the office for the export.
•   Replacing the old system: import or migrate past events from the old BMSCE event website if data is
    available.
•   Branding: use the BMSCE logo and colors on certificates and the home page, with permission from the
    college.


18. Open Questions
1   How many trusted devices should each Club Lead be allowed (suggested: 3)?
2   Should Admin accounts also need device approval (suggested: email OTP on a new device)?
3   How will an Admin verify that a person really leads a club (coordinator letter, club ID, faculty confirmation)?
4   List of real BMSCE clubs, venues and departments to seed.
5   Confirm retention with the college: login logs 90 days, audit logs 12 months (proposed).
6   Name is finalized as Cluvent; check Google and domain availability before the viva.
7   Exact activity point format required by BMSCE HODs.
8   One Admin or one per department?
9   Who provides the certificate design and signature?
