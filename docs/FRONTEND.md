# FRONTEND.md - Cluvent Frontend Architecture

This document outlines the architecture, design system, route map, and implementation standards established in **Task T12 (Frontend Foundation)**.

---

## 1. Tech Stack & Scaffolding

- **Core**: React 18 with Vite
- **Styling**: Tailwind CSS + Custom CSS Variables (`index.css`) + Aperture Brand CSS (`brand.css`)
- **Routing**: React Router v7 (`react-router-dom`)
- **Icons**: Lucide React (`lucide-react`) + Aperture Brand SVGs & PNGs
- **Typography**: Sora self-hosted via `@fontsource/sora` (weights 400, 500, 600, 700)
- **Tooling**: ESLint flat config (`eslint.config.js`), Vite dev proxy (`/api` -> `http://localhost:5000`)

---

## 2. Aperture Brand Identity

- **Brand Assets**: Located in `client/public/icons/`, `client/public/logo/`, and `client/src/components/brand/`.
- **Favicons & Manifest**: Configured in `client/index.html` with:
  - `favicon.ico`, `icons/favicon-32.png`
  - `icons/apple-touch-icon.png`
  - `icons/app-icon-192.png`, `icons/app-icon-512.png`, `icons/app-icon-maskable-512.png`
  - `site.webmanifest`
- **Brand Logo Component**: `CluventLogo.jsx` renders responsive vector lockup with aperture mark and Sora logotype following brand spacing rules.
- **Intro Animation**: `IntroOverlay.jsx` renders Aperture shutter entrance once per session (`sessionStorage.getItem("cluvent_intro_seen")`), skippable via button or Escape key, and automatically bypassed if `prefers-reduced-motion` is active.
- **Loading Screen**: `LoadingScreen.jsx` renders Aperture loader for route transitions and async checks, respecting user theme settings.

---

## 3. Theme System & Glassmorphism

The application supports **Light** and **Dark** themes via `data-theme` attribute on the root element. Pre-paint inline script in `index.html` prevents theme flash.

### 3.1 Color Tokens
| Token | Light Theme | Dark Theme | Purpose |
|---|---|---|---|
| `--bg` | `#F4F6F8` | `#0A0E15` | Application background |
| `--ink` | `#0F1B2D` | `#EEF1F6` | Primary high-contrast typography |
| `--accent` | `#2D5BFF` | `#6C8CFF` | Electric aperture blue |
| `--muted` | `#5B6778` | `#93A0B3` | Secondary text, borders, icons |
| `--line` | `#DCE1E8` | `#232C3B` | Borders and dividers |

### 3.2 Glass Specification
- **Glass Background**: `rgba(255, 255, 255, 0.45)` (Light), `rgba(15, 27, 45, 0.40)` (Dark)
- **Refraction / Blur**: `backdrop-filter: blur(18px) saturate(160%)`
- **Border**: `1px solid rgba(255, 255, 255, 0.20)` (Light), `1px solid rgba(255, 255, 255, 0.10)` (Dark)
- **Inner Sheen**: `box-shadow: inset 0 1px 0 0 rgba(255, 255, 255, 0.15)`
- **Ambient Accent Blooms**: Soft blurred accent gradient circles (`.accent-blob`) placed behind main layouts to give depth to translucent surfaces.
- **Fallback**: `@supports not (backdrop-filter: blur(1px))` provides solid fallback backgrounds (`#FFFFFF` in light, `#121824` in dark).

---

## 4. Route Map & Dedicated Auth Doors

To prevent credential confusion and enhance security, Cluvent provides three isolated authentication portals:

```mermaid
graph TD
    A[Visitor] -->|Public /| B(Home Page)
    A -->|Student Auth| C(/login & /signup)
    A -->|Club Lead Auth| D(/club/login & /club/signup)
    A -->|Direct URL only| E(/admin/login)

    C -->|Student Token| B
    B -->|Navbar Profile Button| F(/student - Student Dashboard)
    F -->|Home Link| B

    D -->|Club Token| G(/club - Club Dashboard)
    G -->|Home Link| B

    E -->|Admin Token| H(/admin - Admin Dashboard)
    H -->|Home Link| B
```

### 4.1 Route Table
| Path | Component | Guard / Access | Behavior |
|---|---|---|---|
| `/` | `Home.jsx` | Public | Sections in exact order: Events, Clubs, News, Verify certificate, Why Cluvent |
| `/login` | `StudentLogin.jsx` | Public | Student sign in door with BMSCE email check |
| `/signup` | `StudentSignup.jsx` | Public | Student registration door (`branch`, `year`, `rollNo`) |
| `/club/login` | `ClubLogin.jsx` | Public | Club Lead sign in door |
| `/club/signup` | `ClubSignup.jsx` | Public | Club Lead signup; directs to pending admin approval state |
| `/admin/login` | `AdminLogin.jsx` | Hidden / Unlinked | Discreet faculty console login; shows generic error on mismatch |
| `/student` | `StudentDashboard.jsx` | `ProtectedRoute` (`student`) | Bento grid placeholder with prominent "Back to Home" button |
| `/club` | `ClubDashboard.jsx` | `ProtectedRoute` (`club_lead`) | Club lead management placeholder with "Back to Home" button |
| `/admin` | `AdminDashboard.jsx` | `ProtectedRoute` (`admin`) | Admin console placeholder with "Back to Home" button |
| `*` | `Navigate to="/"` | Public | Wildcard catch-all redirects to Home |

### 4.2 Security & Wrong-Door Checks
1. **Wrong-Door Enforcement**:
   - If a student logs in through `/club/login`, or a club lead logs in through `/login`, the client invalidates the token, clears state, and displays a generic portal mismatch error.
   - On `/admin/login`, non-admin logins or errors strictly return `"Invalid credentials."` without revealing existence of accounts or expected roles.
2. **Admin Signup Prohibition**:
   - Registration forms strictly omit any admin role capability. Admin accounts can only be provisioned via database seed scripts.
3. **Session Persistence**:
   - JWT token stored in memory and `localStorage` (`cluvent_token`).
   - Every API request injects `Authorization: Bearer <token>`.
   - On `401 Unauthorized`, the token is purged and user logged out automatically.

---

## 5. Home Page Sections & Features

1. **Events Section (`#events`)**:
   - Displays featured banner and upcoming event cards with capacity progress indicator and registration countdowns.
   - Shows live backend events when authenticated via `/api/events`, falling back gracefully to clearly labelled sample data.
2. **Event Details Modal**:
   - Accessible dialog with `role="dialog"`, `aria-modal="true"`, focus trap, and Escape key dismissal.
   - Shows event description, schedule, venue, capacity breakdown, and activity points.
   - Action buttons: `"Register as participant"` and `"Register as volunteer"` (clearly labelled disabled for upcoming tasks; redirects guests to `/login`).
   - Sample Queries discussion module preview.
3. **Clubs Section (`#clubs`)**:
   - Categorized directory of BMSCE technical, cultural, and sports clubs.
4. **News Section (`#news`)**:
   - Live updates and announcements wall from clubs and faculty.
5. **Verify Certificate Section (`#verify`)**:
   - Direct integration with backend `GET /api/verify/:id`.
   - Normalizes input certificate IDs to 32 lowercase hexadecimal characters.
   - Validates format on client before requesting verification payload.
6. **Why Cluvent Section (`#why-cluvent`)**:
   - Highlights 4 pillars: Conflict-free venues, faculty approvals, QR check-ins, and verified activity point passports.

---

## 6. Backend API Integration Map

| Endpoint | Method | Auth Required | Purpose in T12 |
|---|---|---|---|
| `/api/auth/login` | POST | None | Sign in across all 3 portals |
| `/api/auth/register` | POST | None | Student & Club Lead account registration |
| `/api/auth/me` | GET | Bearer Token | Active session revalidation & user profile sync |
| `/api/events` | GET | Bearer Token | Live published events list |
| `/api/verify/:verificationId` | GET | None | Real-time certificate verification |

---

## 7. Accessibility & Mobile Standards

- **Minimum Viewport**: Full responsiveness down to 360px mobile viewports (collapsible drawer navigation).
- **Focus Indicators**: Visible focus rings with `focus-visible:outline-2 focus-visible:outline-accent`.
- **Motion Preferences**: Respects `prefers-reduced-motion: reduce` by disabling intro canvas animations and smooth scroll transitions.

---

## 8. Development & Demo Data: Public Events

To test the live public events feed on the Home page (`GET /api/public/events`) without manual data entry, a dedicated demo events seeder script is provided under `server/src/scripts/seedDemoEvents.js`.

### 8.1 Key Characteristics
- **Safe & Non-Destructive**: Dry-run by default. It will never write or delete database records without the explicit `--apply` flag.
- **Uses Existing Foundation**: Requires existing clubs, active venues, and an admin user (from `npm run seed`). It never generates orphan clubs or venues.
- **Identifiable & Scoped**: Every demo event title starts with the exact prefix `"[Demo] "`. Removal targets only events created by this script matching that prefix.
- **Realistic Data**: Generates 9 approved, future events spread over the next 3 weeks across 7 categories (`Technical`, `Workshop`, `Hackathon`, `Cultural`, `Sports`, `Social`, `General`). One event is configured to cross midnight (IST). All demo events have `activityPoints: 0` and empty `posterUrl` (gradient cards fallback).
- **Conflict-Free**: Events are scheduled across distinct venues or non-overlapping time slots, complying with venue conflict rules.

### 8.2 Seeder CLI Commands

From the `server` directory (or workspace root via `npm --prefix server run`):

| Action | Command | Description |
|---|---|---|
| **Preview Insertion (Dry-Run)** | `npm run seed-demo-events` | Inspects database, prints plan for 9 events without modifying DB |
| **Apply Insertion** | `npm run seed-demo-events -- --apply` | Inserts the 9 demo events into the database |
| **Preview Removal (Dry-Run)** | `npm run seed-demo-events -- --remove` | Finds existing `[Demo] ` events and reports what would be removed |
| **Apply Removal** | `npm run seed-demo-events -- --remove --apply` | Safely removes all demo events created by the script |


