# Concurrency & Seat Counter Reconciliation (T24a)

## Club name index migration

Club names are normalized with Unicode NFKC, surrounding trim, collapsed whitespace, and lowercase. Before applying the normalized-name unique index, run the dry-run backfill from `server`: `npm run backfill-club-normalized-name`. Resolve any reported collisions manually, then run `npm run backfill-club-normalized-name -- --apply`, followed by `npm run sync-indexes -- --apply`. The Club index is partial (`normalizedName` must be a string), so legacy clubs without the field do not prevent server startup from building the index. The migration script is dry-run by default and refuses apply while collisions exist.

This document explains how event registration capacity is enforced atomically, why the stored counter (`Event.registeredCount`) can drift from document counts, and how to safely run the reconciliation script.

---

## 1. How Registration Capacity Claim Works

Event capacity is enforced using a **single atomic operation** on MongoDB, preventing race conditions or overselling even under heavy parallel load:

```javascript
// server/src/controllers/registration.controller.js
const claimFilter = {
  _id: id,
  status: "approved",
  archived: { $ne: true },
  startTime: { $gt: now },
  $and: [
    {
      $or: [
        { seatLimit: null },
        { $expr: { $lt: ["$registeredCount", "$seatLimit"] } },
      ],
    },
    // ...deadline & opening window checks
  ],
};

const claimedEvent = await Event.findOneAndUpdate(
  claimFilter,
  { $inc: { registeredCount: 1 } },
  { new: true }
);
```

- If `claimedEvent` is null, the event is full or closed; HTTP `409 Conflict` is returned immediately.
- Once the seat is atomically claimed, the application creates a `Registration` document with a unique QR token.
- A partial unique index on `{ eventId: 1, userId: 1 }` prevents double registrations for the same user. If an index collision occurs, the catch block rolls back the seat via:
  `Event.findOneAndUpdate({ _id: id, registeredCount: { $gt: 0 } }, { $inc: { registeredCount: -1 } })`.

---

## 2. Why `registeredCount` Can Drift

Because multi-document transactions are not used, seat claim and document insertion execute as two separate database calls. Drift can occur in edge cases:

1. **Server Process Termination / Crash**: If the Node.js runtime crashes (e.g. hosting restart, OOM kill, network disconnect) immediately after `Event.findOneAndUpdate` succeeds but before `Registration.create` completes, `registeredCount` remains incremented without a corresponding `Registration` record.
2. **Failed Rollback**: If an insertion fails and the compensating `$inc: -1` query fails to reach the database (e.g. transient timeout), the counter remains higher than actual active documents.
3. **Legacy or Non-Atomic Updates**: Direct manual database alterations or historical migrations.

---

## 3. Seat-Holding Status Decision

Per `UPDATES.md` Section 5, `Event.registeredCount` represents **seats actively taken or reserved**:

| Status | Holds Seat? | Description |
|---|---|---|
| `registered` | **YES** | Confirmed registered attendee holding an event seat. |
| `offered` | **YES** | Waitlist promotional offer currently held for a student until accepted, declined, or expired. |
| `waitlisted` | **NO** | Queued in waitlist. Does not hold a seat. |
| `offer_expired` | **NO** | Promotional offer expired. Seat is released for the next candidate. |
| `withdrawn` | **NO** | Student withdrew from queue or event. Seat released. |
| `cancelled` | **NO** | Student cancelled registration. Seat released. |

**Reconciliation Rule**:
```javascript
const actualCount = await Registration.countDocuments({
  eventId: event._id,
  status: { $in: ["registered", "offered"] },
});
```

---

## 4. Reconciliation Script Runbook

The reconciliation script scans all active (non-archived) events, calculates the ground truth active registrations, and reports or fixes discrepancies.

### A. Dry-Run Mode (Default)
Safe preview mode. Queries the database and logs discrepancies without performing any writes.
Never prints passwords, connection strings, or hosts.

```bash
cd server
npm run reconcile-registered-count
```

Output format for discrepancies:
```
Found 1 event(s) with registeredCount discrepancies:
  - [64f1a2b3c4d5e6f7a8b9c0d1] "Full-Stack Bootcamp": stored=12 | actual=10
```

### B. Live Apply Mode (`--apply`)
Applies safe, guarded updates to fix mismatched counters.

**Safety Requirements for `--apply`:**
1. Must pass `--apply`.
2. Must pass `--db=<DATABASE_NAME>` matching the currently connected database name (e.g. `cluvent` or `cluvent_test`). If omitted or mismatched, the script exits immediately with code 1.
3. Uses a **guarded atomic update**:
   `Event.findOneAndUpdate({ _id: event._id, registeredCount: stored }, { $set: { registeredCount: actual } })`
   If `registeredCount` changed concurrently while the script was running, the update is safely skipped and reported as `"changed during run, re-run"`.

```bash
cd server
npm run reconcile-registered-count -- --apply --db=cluvent
```

---

## 5. Per-Student Active Registration Cap (SEC-2)

`POST /api/events/:id/register` reserves one of a student's active-registration slots before claiming an event seat. `MAX_ACTIVE_REGISTRATIONS` defaults to 10. Reservations represent `registered`, `waitlisted`, and `offered` registrations for events that have not ended.

The cap uses a conditional atomic update on one private User document array, rather than a count-then-insert sequence. Parallel requests therefore serialize on the user document and cannot both take the last slot. Pre-feature registrations are imported once with an idempotent conditional update. All quota fields and the Registration quota token are `select: false` and are stripped from JSON responses.

If the cap is reached, the server reconciles reservations against real Registration and Event documents, then retries once. Missing, terminal, cancelled, archived, deleted, and ended-event registrations are removed. Fresh in-flight reservations are retained for up to 60 seconds so reconciliation cannot reopen a slot during a concurrent registration; older orphaned pending reservations are treated as leaks and removed.

Reservations are released on:

- Failed event-seat claims and every failed Registration creation path, including duplicate-index losses.
- Successful student cancellation before event start.
- Lead/admin event cancellation, including events that have already started.
- Event hard-delete rollback during concurrent event creation.

The existing atomic event-seat claim and `uniq_active_registration` index are unchanged. Student self-cancellation returns `409 EVENT_ALREADY_STARTED` at or after event start; lead/admin event cancellation is not subject to that cutoff. Registration and cancellation writes also share a per-authenticated-user limit of 30 requests per 15 minutes by default (`REGISTRATION_RATE_LIMIT`), returning `429 REGISTRATION_RATE_LIMITED`.
