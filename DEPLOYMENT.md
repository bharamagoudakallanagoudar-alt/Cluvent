# Cluvent demo deployment

This blueprint publishes a shareable demo using Render's free web and static services. It deploys the `dev` branch, builds the React/Vite client, and runs the Express API. The client shows sample events when the database has no published events.

## Create the services

1. Sign in to Render and create a **New Blueprint** from the Cluvent GitHub repository. Choose the `dev` branch and the repository-root `render.yaml`.
2. Render creates `cluvent-demo-api-2026` and `cluvent-demo-site-2026`. If either Render subdomain is already taken, update both the service name and the matching URL values in `render.yaml` before deploying.
3. During Blueprint setup, enter `MONGO_URI` for a **separate demo database**. Do not point this public demo at a database containing real student information. Do not commit `.env` or paste secrets into chat.
4. In MongoDB Atlas, create a database user with read/write access only to the demo database. Allow the API service's outbound IP ranges in the Atlas IP access list; do not use `0.0.0.0/0`. Render shows these ranges under the API service's **Connect → Outbound** panel.
5. After Render reports both services live, share `https://cluvent-demo-site-2026.onrender.com`.

## What the demo supports

- The public landing page and sample event cards can be viewed without an account.
- Account creation is limited to `@bmsce.ac.in` addresses. Google sign-in is hidden unless a client ID is configured for the published origin.
- A fresh database has no admin, club, or event records. Seed only the dedicated demo database before demonstrating protected workflows. The seed scripts are intentionally blocked in production; use the documented local seed workflow against the demo database before deploying.
- Email-based password recovery requires SMTP settings. These are not included in the free preview setup.
- Free Render web services sleep after 15 minutes without traffic; the first API request afterward can take about a minute to wake up.

## Security notes

- Render generates a fresh `JWT_SECRET` for the API service.
- `MONGO_URI` is entered as a Render secret and never stored in this repository.
- The API CORS origin is restricted to the demo frontend URL.
- Use fictional student records and demo-only credentials.

Useful provider guides: [Render Blueprints](https://render.com/docs/blueprint-spec), [Render free instance behavior](https://render.com/docs/free), [Render outbound IP ranges](https://render.com/docs/outbound-ip-addresses), and [MongoDB Atlas IP access lists](https://www.mongodb.com/docs/atlas/security/ip-access-list/).
