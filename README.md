# InteractUp — Premium Full-Stack Platform

A complete redesign of [interactup.in](https://interactup.in/) in a refined platinum-silver / champagne-gold / warm-ivory identity, with a genuine server-side backend, persistent SQL database, secure authentication, member & admin dashboards, and working business logic for every feature.

## Quick start

Requires Node.js ≥ 22 (uses the built-in `node:sqlite` — no native compilation, no external database server needed to run).

```bash
npm install
npm start        # http://localhost:3000  (seeds automatically on first run)
npm test         # 32 integration checks over real HTTP on a temp database
```

Default seeded accounts (override via environment variables — see `.env.example`):

| Role | Email | Password |
|------|-------|----------|
| Administrator | `admin@interactup.in` | `Admin@123456` |
| Demo member | `member@interactup.in` | `Member@123456` |

Change these before any production deployment.

## Stack & why

- **Node.js + Express + EJS** — server-rendered pages (fast first paint, SEO-friendly, no hydration needed), organised as routes → (auth/middleware) → database.
- **SQLite via built-in `node:sqlite`** — a real relational database with foreign keys, unique constraints and transactions, zero native-build risk. The schema is deliberately portable: to move to PostgreSQL, recreate the same tables/columns (see `src/db.js`) — all queries are parameterised and use no SQLite-specific SQL beyond `datetime('now')`.
- **Security built on Node crypto** — scrypt password hashing (salted, timing-safe compare), server-side DB-backed sessions (httpOnly cookies, 7-day expiry), double-submit CSRF tokens on every POST, rate limiting on auth endpoints, security headers + CSP, server-side validation everywhere, role checks enforced in middleware (not just hidden UI).
- **Custom CSS design system** (`public/css/app.css`) — colour/type/spacing/shadow tokens, Fraunces + Inter pairing, responsive + reduced-motion support. No framework bloat.

## Pages & features (feature-parity checklist vs. interactup.in audit)

Reference audit found: Home Lounge, Immersion, Speaker Booth, Event Gallery, Streak Arena (with certificate verification, points, challenges), Circle Matches, Announcements, National Core Committee, Startup Launchpad, Mind Nutrients, Impact & Brand, plus Firebase-backed member/admin portals (leaderboard, appreciation points, demerits, tasks & claims, peer reviews, offer-letter requests, competitions).

| Area | Status | Notes |
|------|--------|-------|
| Home (editorial hero, live DB stats, featured initiatives/projects, announcements, committee, leaderboard) | ✅ Implemented | Stats computed from DB rows |
| About + National Core Committee | ✅ Implemented | Committee records in DB |
| Initiatives index + detail + join | ✅ Implemented | Join persists; duplicate joins rejected (UNIQUE constraint) + 5 pts server-awarded |
| Projects index + detail + search | ✅ Implemented | Mystery/fixed-asset/stock audits, research, campus activation, corporate collabs seeded |
| Experiences index + detail | ✅ Implemented | Immersion, meetups, fluency batches seeded |
| Speaker Booth | ✅ Implemented | Real 30 s timer (start/pause/resume/reset), spontaneous topics, Web Speech transcription where supported, manual transcript fallback; sessions persist with server-computed fluency score |
| Streak Arena | ✅ Implemented | Daily check-in (unique per user/day in DB), +10 pts server-side, leaderboard computed live from ledger + streaks, personal points history |
| Certificate verification | ✅ Implemented | Lookup by exact code (`IU-CERT-2026-0001` seeded) |
| Community + member profiles | ✅ Implemented | Ranked by real points; emails never exposed |
| Contact / enquiries | ✅ Implemented | Server validation, stored, admin reviews & changes status |
| Registration / login / logout | ✅ Implemented | scrypt hashing, sessions, rate limiting, CSRF |
| User dashboard | ✅ Implemented | Profile edit, password change, participation, points ledger, booth history, task claims, achievements |
| Admin dashboard | ✅ Implemented | Stats, user/role management, points award/adjust (auditable ledger), task approval, enquiries, audit log, CRUD+delete for initiatives/projects/experiences/announcements with confirm dialogs |
| Tasks & claims | ✅ Implemented | Admin publishes → member claims → admin awards points server-side |
| Announcements | ✅ Implemented | Seeded + admin-managed |
| Immersion page | ✅ Via Experiences | New Delhi immersion is the featured experience record |
| Circle Matches quiz / LinkedIn post builder / Streak simulator games | ⚠️ Not carried over | Client-side novelty widgets on the old site; replaced by real participation matching (initiatives) — documented here per delivery rules rather than silently dropped |
| 1v1 block-conquest map (10,000-block canvas) | ⚠️ Simplified | Core streak/points/certificate logic is real (above); the visual landmass game is a separate game-mode, listed under Known limitations |
| WhatsApp / Google Forms / Firebase | ⚠️ Replaced | All state now lives in the platform DB; external form links replaced by the native enquiry system. WhatsApp/LinkedIn community links retained in footer |

## Database schema (`src/db.js`)

`users` (roles: member/admin), `sessions`, `initiatives`, `participations` (unique user+initiative), `projects`, `experiences`, `enquiries`, `points_ledger` (auditable, every award has reason+timestamp+actor), `achievements`, `streaks` (unique user+day), `booth_sessions`, `tasks`, `task_claims` (unique user+task), `certificates`, `announcements`, `committee`, `audit_log`. Foreign keys + WAL mode enabled.

## Project structure

```
server.js            entrypoint (seed-on-boot, static assets, error handling)
src/db.js            schema & audit helper
src/seed.js          admin/demo users + all reference content
src/auth.js          scrypt hashing, sessions, CSRF check
src/middleware.js    cookies, security headers, flash, CSRF, role guards, rate limit
src/routes/public.js home, initiatives, projects, experiences, community, booth, streak, certs, contact
src/routes/auth.js   register/login/logout, dashboard, profile/password, booth API, streak check-in
src/routes/admin.js  admin dashboard, CRUD, points, tasks, enquiries, roles
views/               EJS templates (partials, admin/)
public/css/app.css   design system
public/js/           main.js (nav/toast/counters), booth.js (timer + speech)
tests/run-tests.js   32-check HTTP integration suite
data/interactup.db   created automatically
```

## Testing — actually run

`npm test` boots the real server on a throwaway database and verifies over HTTP: registration, login (incl. wrong-password 401), logout, hashed passwords (inspected in DB), CSRF rejection, protected-route redirects, member-vs-admin 403, initiative join + duplicate prevention, streak check-in + duplicate prevention, booth-session persistence into the dashboard, enquiry validation + storage + admin review visibility, certificate verify (valid/invalid), admin login, admin initiative creation appearing publicly. **Result: 32/32 passed.**

## Security & production notes

- Set `NODE_ENV=production`, a strong `SESSION_SECRET`/`ADMIN_PASSWORD`, and serve over HTTPS (cookies gain `Secure`).
- Rate limiting is in-memory (single-process assumption); move to Redis if scaling horizontally.
- Migrations: schema is created with `CREATE TABLE IF NOT EXISTS` on boot — evolving it means adding migration SQL in `src/db.js` before the queries that depend on it.
- PostgreSQL path: swap `node:sqlite` for Prisma/pg with the identical table definitions; routes and validation are unchanged.

## Known limitations

- Discussion/peer-review and demerit workflows from the legacy Firebase portal are represented by the points ledger + tasks system; a full moderation queue is a natural next iteration.
- The 3D block-conquest map and matchmaker quiz from the old single-page site are documented above as not carried over (their underlying streak/certificate/points logic *is* implemented for real).
- Speaker Booth transcription depends on browser Web Speech support; typing remains available everywhere.
