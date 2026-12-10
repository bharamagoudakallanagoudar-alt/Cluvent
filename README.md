# Cluvent

College event management platform for BMSCE.

## Setup
1. Install Node.js LTS and Git. Create a MongoDB Atlas cluster and a Cloudinary account.
2. Copy `server/.env.example` to `server/.env` and fill values (never commit `.env`).
3. `cd server && npm install && npm run seed && npm run sync-indexes && npm run dev`
4. `cd client && npm install && npm run dev`

See `AGENTS.md` for rules, `API.md` for the shared API contract, `TASKS.md` for the build order and `TEAM_PLAN.md` for who builds what.

For a concise overview of the system, database, architecture and workflows, see [`docs/PROJECT-SUMMARY.md`](docs/PROJECT-SUMMARY.md).

Refresh only the dates of admin-created `[Demo] ` events with `cd server && npm run seed-demo-events -- --refresh-dates`; add `--apply` to write the date changes after reviewing the dry-run output.
