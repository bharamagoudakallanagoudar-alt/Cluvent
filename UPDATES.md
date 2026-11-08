UPDATES.md - Cluvent (new features from faculty feedback)

These are additions to the PRD. Each section says which task it belongs to. Do not build any of it early. Build a section only when its task comes up in TASKS.md or when I ask. Where this file and a task prompt differ, this file wins.

1. Themes (belongs to T12 dashboard shell, applies to every page)
   Three themes: Light, Dark, Paper (warm and easy on the eyes). Users are students, club leads and faculty, so everyone can switch.
   Use CSS variables on <html data-theme="light|dark|paper">. Tailwind colors map to the variables. No hardcoded hex colors inside components.
   Default follows the OS (prefers-color-scheme dark gives dark, else light). Save the choice in localStorage under "cluvent-theme". Set data-theme with a tiny inline script in index.html before React loads, so there is no flash.
   Theme switcher: three buttons (Light, Dark, Paper) with aria-pressed, in the sidebar and in the header of public pages.
   Text contrast at least 4.5:1 in every theme. Never rely on colour alone (status chips also carry text, CIE days are hatched and labelled).
   QR codes are always dark on white in every theme so scanners work.
   Token names: bg, card, line, ink, mute, side, side-ink, side-on, side-active, accent, accent-ink, soft, soft-ink, ok-bg, ok-ink, warn-bg, warn-ink, warn-line, bad-bg, bad-ink, bad-line, track, btn, btn-ink, c1 to c5 (club identity colours), on-c (text on a c colour).
   Light: bg
   #F3F4F8, card
   #FFFFFF, line
   #E2E5EE, ink
   #111827, mute
   #4B5563, side
   #151B33, side-ink
   #C7CCE0, side-on
   #FFFFFF, accent
   #3347D6, accent-ink
   #FFFFFF, soft
   #EAEDFB, soft-ink
   #26338F, ok-bg
   #DCF3E6, ok-ink
   #0B5132, warn-bg
   #FFF1CC, warn-ink
   #6B4500, warn-line
   #E8C766, bad-bg
   #FBE1DE, bad-ink
   #8A1C14, bad-line
   #EBA39C, track
   #E2E5EE, btn
   #111827, btn-ink
   #FFFFFF, c1-c5
   #3347D6
   #C23B2E
   #0B7A66
   #9A6200
   #A8325C, on-c
   #FFFFFF.
   Dark: bg
   #0E1220, card
   #171C2E, line
   #2A3250, ink
   #EEF0F8, mute
   #A9B1CB, side
   #0A0D18, side-ink
   #B6BDD6, side-on
   #FFFFFF, accent
   #8FA0FF, accent-ink
   #0E1220, soft
   #232B4D, soft-ink
   #C5CEFF, ok-bg
   #12362A, ok-ink
   #8FE3B4, warn-bg
   #3D2F0C, warn-ink
   #FFD27A, warn-line
   #7A5E1C, bad-bg
   #43191A, bad-ink
   #FFABA3, bad-line
   #8A3A3A, track
   #2A3250, btn
   #EEF0F8, btn-ink
   #0E1220, c1-c5
   #8FA0FF
   #FF9A8F
   #5FD8BD
   #F2B94B
   #F58AB4, on-c
   #0E1220.
   Paper: bg
   #F6F1E7, card
   #FFFDF8, line
   #E4DAC6, ink
   #2A241B, mute
   #5E5443, side
   #26332C, side-ink
   #D3DCCF, side-on
   #FFFFFF, accent
   #1F6B5A, accent-ink
   #FFFFFF, soft
   #E2F0EA, soft-ink
   #164A3E, ok-bg
   #DDEFD9, ok-ink
   #1E5A22, warn-bg
   #FBEBC8, warn-ink
   #6B4500, warn-line
   #E3C070, bad-bg
   #F8DFD6, bad-ink
   #8A2A14, bad-line
   #E4A894, track
   #E4DAC6, btn
   #2A241B, btn-ink
   #FFFDF8, c1-c5
   #1F6B5A
   #B3402B
   #2F5F9E
   #8A5A00
   #8E3A6B, on-c
   #FFFFFF.
   1b. Visual style (belongs to T12 and the public home page T19; frontend only)

Style: bento grid, minimalism, a little glassmorphism, and a liquid glass hero. It is built on the theme tokens of section 1, so it works in Light, Dark and Paper.

Bento grid: dashboards and the home page use a CSS grid (12 columns on desktop, 6 on tablet, 1 on phone) of tiles with different spans (for example 4x2, 4x1, 8x2). One tile, one purpose. Same radius (24px) and gap (16px) everywhere. Tiles stack in a sensible reading order on small screens.
Minimalism: few colours (theme tokens only, one accent), two fonts at most, generous whitespace, no decorative clutter, no heavy gradients or shadows on normal tiles.
Glassmorphism, only a little: use glass for the hero card, the sticky top bar, modals and popovers, and at most one or two highlight tiles per page. All other tiles are solid card tiles.
Liquid glass hero: a translucent panel over a colourful but controlled background (gradient blobs or the hall timetable visual). Use backdrop-filter blur plus saturate, a 1px light border, a soft inner highlight and a gentle shadow. An SVG displacement filter for refraction is allowed only as progressive enhancement (it works in Chromium). Everything must still look good without it.
Glass tokens per theme: --glass-bg, --glass-border, --glass-shadow. Light: rgba(255,255,255,0.55) and rgba(255,255,255,0.7). Dark: rgba(23,28,46,0.55) and rgba(255,255,255,0.12). Paper: rgba(255,253,248,0.6) and rgba(255,255,255,0.7). Blur 16 to 24px.
Rules: text on glass must still reach 4.5:1 contrast, so keep the background behind the glass fixed and known, and test it in all three themes. Provide a solid fallback with @supports not (backdrop-filter) and for users who prefer reduced transparency. Respect prefers-reduced-motion (no animated refraction or floating blobs then). Limit blur layers per page for performance, especially on phones. Never put long text or forms directly on a busy background.
The screenshots in design/ show layout and colours. Where they differ from this style, this section wins once I add new screenshots. 2. Dashboard layout (belongs to T12 and the role pages)
Admin dashboard, top to bottom: stats strip; Events to approve; Events waiting for arrival (approved events that have not happened yet); Recent activity; Club leads to approve and Venue use this month side by side; Club page access; at the bottom: Reports (Semester report PDF, Export points sheet) and CIE schedule and rule. Reports sit at the bottom because they are only needed at the end of the semester.
Student dashboard: warnings first (time clash, CIE clash), stats, upcoming events (with an "Overlaps CIE" chip), My calendar (CIE days hatched and labelled), Registration check preview, Skill Passport, Certificates.
Club Lead dashboard: no layout change, only themes.
Design reference screenshots will be in the design/ folder. Follow them for layout and colours. 3. CIE awareness (task T24, after T9)

Goal: students must not sign up for events during CIE exams without knowing. Data:

cie_windows: name (e.g. "CIE-2"), startDate, endDate (inclusive, IST dates), dailyStart and dailyEnd ("HH:mm", optional; if missing the whole day counts), createdBy. Index on startDate and endDate.
settings (single document): cieRule "off" | "warn" | "block", default "warn". Overlap rule: an event overlaps a window if [startTime, endTime] intersects the window on any day in its date range, limited to dailyStart-dailyEnd when given (compare in IST). Touching at the boundary (event ends exactly when the exam starts) is NOT an overlap. Server behaviour:
Event reads include a computed field cie: { overlaps: boolean, windows: [{ name, startDate, endDate, dailyStart, dailyEnd }] }. It is computed, never stored.
POST register: rule off ignores CIE. Rule warn: if the event overlaps and body.acknowledgeCie is not true, return 409 { code: "CIE_WARNING", windows } and do not register; if acknowledged, register normally. Rule block: if the event overlaps, return 409 { code: "CIE_BLOCKED" } always, even with acknowledgeCie. This also applies when joining the waitlist.
Existing registrations and existing waitlist entries are never cancelled when a window or the rule changes later. Waitlist promotion works as before.
The server is the gate. The UI only displays.
Admin approval queue (T8) shows a CIE flag beside the venue conflict result. CIE never blocks approval of the event itself.
Admin-only endpoints (audit logged): CRUD cie_windows; get and set the CIE rule. Validate: endDate >= startDate, times in HH:mm, dailyEnd after dailyStart, valid ObjectIds, string inputs only.
Before coding T24, show me the proposed API.md additions in your plan and wait for my approval. Tests first (T24): no overlap registers; warn without acknowledge returns CIE_WARNING; warn with acknowledge registers; block returns CIE_BLOCKED even with acknowledge; rule off ignores windows; event outside the daily exam hours does not overlap; back-to-back at the boundary does not overlap; multi-day event spanning a window overlaps; non-admin cannot change rule or windows; existing registrations are unaffected after a window is added; T9 parallel last-seat tests still pass. Not in v1: per-branch or per-year CIE schedules. 4. Order of work

Do nothing from this file until its task comes up. T3 and T4 are not affected.

5. Seats, "Seats Filling Fast" and waiting list with timed offers (extends T9, replaces the waitlist half of T21; build after T9 and T24)
   Event: add waitlistEnabled (bool), offerWindowHours (1-48, default 6), registrationOpensAt, waitlistCounter (atomic per-event counter). seatLimit becomes optional: no seatLimit means unlimited, no alert, no waitlist.
   Registration: add statuses offered, offer_expired, withdrawn (keep registered, waitlisted, cancelled). Add waitlistJoinedAt, waitlistSeq, offerExpiresAt. Queue order is waitlistSeq, never array position. A student's position is computed, not stored.
   Replace the unique index {eventId, userId} with a partial unique index on active statuses (registered, waitlisted, offered), so a student can register again after cancelling or withdrawing. Mongoose does not drop old indexes: write an explicit migration that drops the old one and tell me what it did.
   Seat accounting: an offered seat counts as taken. Claim the seat atomically when the offer is made (the same conditional $inc on Event used for normal registration) and release it (decrement) on decline or expiry. Never compute free seats in two steps (seatLimit - registeredCount - offers): two parallel promotions would offer the same seat. In the plan, state what registeredCount means (seats held = registered + offered). Analytics must count Registration documents, not this counter.
   Flow: register claims a seat atomically; if full and waitlistEnabled the student may join the waitlist, otherwise "Event Full". Cancel releases the seat and runs promote(eventId). promote offers to the lowest waitlistSeq through atomic conditional updates, one per free seat, with offerExpiresAt = now + offerWindowHours. Accept is atomic (status offered and offerExpiresAt in the future); double accept returns 409. Decline and expiry release the seat and promote again. No offers after registrationDeadline or for cancelled or archived events.
   Expiry: expireOffers() runs lazily on relevant requests and on a 60 second interval (disabled in tests). Rely on the lazy path, because free hosting can sleep.
   availabilityState is "available" | "filling_fast" | "full" | null. filling_fast when remaining > 0 and remaining \* 3 <= seatLimit (integer maths, one constant in one place). Example: 300 seats gives the alert from 100 remaining. Test the exact boundary.
   A club lead sees the waitlist of their OWN club's events only. Manual remove or promote needs a reason and writes an AuditLog entry (no IP).
   Notifications: create a minimal Notification model (userId, type, title, body, read, createdAt) if none exists; T18 extends it later. Also console.log. Never log tokens.
   CIE (section 3): joining the waitlist follows the CIE rule; existing waitlist entries are promoted as normal.
   UI: badges and buttons on the existing event card and detail page, using theme tokens (section 1), with loading and error states.
   Tests first (waitlist.test.js): seat count decreases; no overbooking with 20 parallel registers on 5 seats; FIFO order; cancel promotes the first; accept confirms; decline or expiry moves to the next; double accept 409; two freed seats give two offers; passed deadline and cancelled event give no offers; no alert without seatLimit; another club's lead gets 403; duplicate active registration blocked; re-register after cancel works.
6. Activity points tracker (replaces T14; uses the T10 attendance flow)
   Points are credited only after attendance is confirmed by the club lead (a valid QR scan counts). Registering never gives points. Participants get activityPoints; Event may have an optional volunteerPoints; the lead may adjust within a cap that comes from config.
   PointsLedger: add sourceType ("event" | "manual"), sourceId, role ("participant" | "volunteer"), awardedBy. eventId becomes optional. Replace the unique index {userId, eventId} with unique {userId, sourceType, sourceId}. Existing records default to sourceType "event". Drop the old index in an explicit migration and tell me what you migrated.
   Credit atomically: insert the ledger entry first (the unique index blocks duplicates), then $inc User.pointsTotal. On a duplicate key error return 409 and change nothing.
   Previous (manual) points: model PreviousPointsSubmission (userId, eventName, eventDate not in the future, organisation, participationType, points 1 to 100 configurable, proofFileId, status pending | approved | rejected, reviewedBy, reviewedAt, rejectionReason). Proof is mandatory. Admin approves or rejects (reason required) with an atomic pending-to-approved update; approving twice returns 409; approval creates a ledger entry (sourceType "manual") and increments pointsTotal. A student cannot edit after submitting and may resubmit after a rejection. Pending and rejected never count.
   Proof files: PDF, JPG or PNG only, max 5 MB, check magic bytes, random names, no SVG or HTML. Store them in MongoDB GridFS (not local disk, because free hosting loses local files on restart, and never a public folder). Serve them only through an authenticated route to the owner and admins.
   Student API and UI: total verified, platform points, previous points, pending amount shown separately, event-wise breakdown, full history, progress toward the target. The target, caps and limits are config values. Confirm the real numbers and the BMSCE HOD export columns with the college before hardcoding.
   Export (old T14): CSV or Excel in the HOD format uses verified points only.
   AuditLog for approve, reject and manual adjustments.
   Where "Previous points to review" sits in the Admin dashboard: ask me before changing the layout in section 2.
   Tests first (pointsTracker.test.js): registering gives nothing; attendance confirm credits once; double confirm 409; volunteer vs participant points; pending and rejected do not change the total; approve updates the total once; double approve 409; upload rejects wrong type, oversize and fake extension; a student cannot read another student's proof; a non-admin cannot review; a student cannot approve their own submission.
7. Volunteer recruitment (new task T25, after T7 and T10; volunteer points only if section 6 is merged)
   Event: volunteerRecruitment { enabled (default false), required (number), roles [String] max 10, deadline }. Existing events stay disabled. When disabled, the public event API must not include volunteer fields at all.
   New model VolunteerApplication (separate from Registration): eventId, userId, status pending | accepted | rejected | withdrawn, preferredRole, message (max 500), decidedBy, decidedAt. Unique (eventId, userId). It never touches registeredCount or seats.
   A student cannot be an active participant and an active volunteer for the same event (409, clear message). These are two collections without transactions, so after inserting the second record re-check the other collection and roll back if both are active; describe this in the plan. Applying is rejected if recruitment is disabled, the event is not approved, the deadline passed, or the event is archived or cancelled.
   Club lead (own club only, check clubId): toggle recruitment, set required count and roles, list applications (name, branch, year), accept or reject with an atomic conditional update from pending. Accepting stops at the required count unless the lead explicitly overrides. Students can withdraw and see their status. Applicant data is visible only to that event's club lead and admins. AuditLog for accept and reject.
   UI: "Apply as Volunteer" only when enabled; a toggle on the event form; a Volunteers tab in the lead dashboard; theme tokens (section 1).
   Tests first (volunteer.test.js): disabled hides the option and rejects apply; enabled works; separate from participant registration and seat count; dual role blocked; another club's lead gets 403; accept or reject once, double decision 409; required count limit; a student cannot read others' applications.
8. Model changes these sections cause (the T1 models were built before them)
   Event: seatLimit optional; add waitlistEnabled, offerWindowHours, registrationOpensAt, waitlistCounter, volunteerPoints, volunteerRecruitment.
   Registration: new statuses and waitlist fields; the partial unique index replaces the old one.
   PointsLedger: sourceType, sourceId, role, awardedBy; eventId optional; new unique index.
   New models: Notification, PreviousPointsSubmission, VolunteerApplication, plus cie_windows and settings (section 3).
   Each model or index change happens inside the task that needs it, with an explicit migration step. Do not change models early.
