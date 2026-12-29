# Orbit CRM — freemium prototype

A runnable CRM prototype built with **Node.js + Express**, **SQLite**, vanilla **HTML/CSS/JavaScript**, and **Bootstrap 5**. It includes session authentication, owner/admin/member roles, configurable CRM modules, server-enforced module and record limits, generic CRUD, and a subscription data model.

## Architecture

- `public/`: Bootstrap-based single-page frontend served by Express.
- `src/server.js`: REST API, sessions, authorization, module gates, CRUD, billing integration point.
- `src/config.js`: module catalog and freemium constants. Add/remove modules here.
- `src/entitlements.js`: pure entitlement rules, isolated for unit testing.
- `src/db.js`: SQLite schema and database connection.
- `src/auth.js`: registration, password hashing and login.
- `tests/`: Node's built-in test runner for entitlement rules.

The app uses one generic `records` table with a `module_key` and JSON payload. This keeps the prototype compact while retaining module-level isolation. A mature product can migrate high-value entities into normalized tables as workflows and reporting needs become clear.

## Data model

- `users`: identity, password hash and role (`owner`, `admin`, `member`).
- `subscriptions`: one row per user; `plan_type` (`free`/`paid`), `billing_status`, and `renewal_date`.
- `module_entitlements`: explicit module activation per user. Paid users are entitled to all catalog modules; free users are limited to five enabled rows.
- `records`: owner-scoped CRM records, identified by module key, with JSON data and timestamps.
- `sessions`: managed by `connect-sqlite3` in `data/sessions.sqlite`.

A new free account starts with the first five modules enabled: Contacts, Companies, Deals & Pipeline, Tasks, and Notes. The remaining modules are visible but locked.

## Entitlement rules

- Free: up to 5 active modules and 25 records per active module.
- Pro: $12 USD/month, all configured modules, no per-module record cap.
- The API checks module access and record count on the server before create operations. The UI is informational, not a security boundary.
- Disabling a free module sets its entitlement to disabled. Its records are retained, and re-enabling the module makes them available again.
- Owners/admins can manage module activation and billing. Members can use CRUD endpoints but cannot change plan settings.

## Setup

Requirements: Node.js 20+ and npm. From this directory:

```bash
npm install
npm test
npm start
```

Open <http://localhost:3000>. Create an account to get a free workspace. SQLite files are created automatically in `data/`.

For local development, use `npm run dev`. Set `SESSION_SECRET` to a long random value before deployment. Set `NODE_ENV=production` behind HTTPS so session cookies are marked secure.

## API summary

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/modules`, `POST /api/modules/:key/enable`, `POST /api/modules/:key/disable`
- `GET /api/records/:moduleKey`, `POST /api/records/:moduleKey`, `PUT /api/records/:moduleKey/:id`, `DELETE /api/records/:moduleKey/:id`
- `GET /api/billing/subscription`, `POST /api/billing/checkout`
- `GET /api/team`, `POST /api/team`

## Tests

`npm test` runs unit tests for: free activation below the cap, blocking a sixth module, idempotent activation, paid module access, the 25-record boundary, and paid record access.

## Stubbed vs implemented

**Implemented:** registration and login; bcrypt password hashing; SQLite-backed sessions; role checks; module catalog; server-side module gating; server-side free record caps; module activation/deactivation; generic CRUD for all catalog modules; subscription persistence; team member creation; responsive Bootstrap UI; entitlement unit tests.

**Stubbed:** Stripe Checkout and payment processing. `POST /api/billing/checkout` intentionally returns HTTP 501. The integration point is commented in `src/server.js`. Add Stripe session creation there, then update subscription state only from a signature-verified Stripe webhook. No payment is taken and no client-side action can promote an account to paid.

**Prototype assumptions / limitations:**
- The account model is user-scoped rather than organization/workspace-scoped. A team member created by the owner currently gets a separate free subscription and record namespace; shared multi-user workspaces are a follow-on change.
- The first five catalog entries are enabled for new free accounts. Change this in `src/auth.js` if a different default set is preferred.
- Records use flexible JSON fields and are not relationally linked to one another. File uploads, email delivery, external integrations, audit logs, password reset, invitation emails, CSRF protection, rate limiting, and production deployment hardening are out of scope.
- Renewal dates remain nullable until a real billing provider is connected.
