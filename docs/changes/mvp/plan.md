# Accountable MVP — Implementation Plan

This plan translates [intent.md](intent.md), [spec.md](../../spec.md), [TECH_STACK.md](../../TECH_STACK.md), and the approved **Editorial Calm** design ([mockup-4-editorial-funnel.html](../../mockups/mockup-4-editorial-funnel.html)) into an ordered execution roadmap. Both backend and frontend use lean, cohesive feature/domain modules—avoiding premature pass-through layers while leaving a clean path to add Supabase Auth/Postgres and future Business OS / ERP modules alongside CRM. No application code is written until this plan is approved.

---

## Files that change

All paths are relative to the repository root. `README.md` is intentionally left untouched (course guide per [TECH_STACK.md](../../TECH_STACK.md)).

### Root & Cross-Platform Tooling
- `package.json` *(create)* — Root npm workspace (`frontend/`), cross-platform scripts (`npm run dev`, `npm test`, `npm run seed` calling `uv run python -m backend.seed --reset` directly), and root dev tooling (`concurrently`, `@playwright/test`).
- `package-lock.json` *(create)* — Generated npm lockfile covering root and `frontend/`.
- `pyproject.toml` *(create)* — Python 3.12 project config for `uv` (`fastapi`, `uvicorn[standard]`, `sqlalchemy`, `pydantic`, plus dev dependencies `pytest`, `httpx`).
- `uv.lock` *(create)* — Generated Python lockfile at repo root.
- `playwright.config.ts` *(create)* — Playwright Test configuration pointing to `e2e/`, starting backend and frontend automatically against a dedicated temporary SQLite test database.
- `scripts/test.mjs` *(create)* — Cross-platform Node runner invoked by `npm test` (runs `pytest`, `vitest`, and `playwright test` sequentially with isolated test DB config and fails on any error).

### Backend (`backend/` — domain-oriented, no thin router/service split)
- `backend/__init__.py` *(create)* — Python package marker.
- `backend/db.py` *(create)* — Database connection configuration (`DATABASE_URL` / `ACCOUNTABLE_DB_PATH`, defaulting to local `backend/accountable.db` and ready for Postgres/Supabase later), SQLAlchemy Core `MetaData` table definitions (`organizations`, `contacts`, `deals`, `activities`), engine factory, and `init_db()` (`create_all`). Strictly SQLAlchemy Core, zero raw SQL.
- `backend/seed.py` *(create)* — Realistic sample data (6 organizations across varied industries, 12 contacts across `lead`/`qualified`/`customer`, 16+ deals across all 6 stages including 6 months of Won/Lost history, future open deals, and 2–3 overdue deals, plus 20+ activities with upcoming and overdue follow-ups and stage changes), `seed_if_empty(engine)` for startup, and `--reset` CLI entrypoint.
- `backend/main.py` *(create)* — FastAPI app factory (`create_app`), lifespan hook (creates schema & runs `seed_if_empty`), CORS middleware, `GET /api/health`, and router registration under `/api`.
- `backend/crm/__init__.py` *(create)* — Sales CRM domain package (future ERP domains such as `invoicing/` or `inventory/` and `auth.py` sit cleanly alongside `crm/`).
- `backend/crm/organizations.py` *(create)* — Organization Pydantic schemas, FastAPI `/api/organizations` routes, and SQLAlchemy Core queries (search, sort, linked contact/deal counts, detail payload, transactional delete that unlinks contacts and deals).
- `backend/crm/contacts.py` *(create)* — Contact status constants, Pydantic schemas, FastAPI `/api/contacts` routes, and SQLAlchemy Core queries (search, status filter, sort, detail payload with organization, deals, and newest-first timeline, transactional delete unlinking deals and cleaning up sole-contact activities).
- `backend/crm/deals.py` *(create)* — Deal stage constants & default probabilities (`New: 10`, `Qualified: 25`, `Proposal: 50`, `Negotiation: 75`, `Won: 100`, `Lost: 0`), Pydantic schemas, FastAPI `/api/deals` + `PATCH /api/deals/{id}/move` routes, and SQLAlchemy Core logic (search, stage filter, sort, `is_overdue`, detail payload with timeline, default vs. manual probability handling, automatic `stage_change` logging, atomic intra-/cross-column reordering, transactional delete).
- `backend/crm/activities.py` *(create)* — Activity type constants, Pydantic schemas, FastAPI `/api/activities` routes (create, update including `follow_up_done` toggle, delete), and shared `log_stage_change(conn, ...)` helper used by `deals.py`.
- `backend/crm/dashboard.py` *(create)* — Dashboard response schemas and `GET /api/dashboard` single-source-of-truth aggregations: KPIs (`open_pipeline_value`, `open_expected_revenue`, `won_deals_count`, `won_revenue_total`, current-month won delta, average won value), tapered sales funnel (cumulative value reaching each progression stage + current-in-stage count/value), 6-month revenue trend (won vs. expected), 6-month deal count series (`Won`, `Open`, `Lost`), recent activities, and sorted incomplete follow-ups (`is_overdue`, due-soon classification).
- `backend/tests/conftest.py` *(create)* — Isolated temporary SQLite database and FastAPI `TestClient` fixtures.
- `backend/tests/test_seed_and_health.py` *(create)* — Health check, initial seeding, idempotency, and reset tests.
- `backend/tests/test_organizations.py` *(create)* — Organization CRUD, search/sort, detail links, and delete unlinking tests.
- `backend/tests/test_contacts.py` *(create)* — Contact CRUD, status filtering, search/sort, detail timeline, and delete tests.
- `backend/tests/test_deals_and_pipeline.py` *(create)* — Deal CRUD, overdue flag, probability override/reset rules, stage-change auto-logging, and intra-/cross-column move reordering tests.
- `backend/tests/test_activities.py` *(create)* — Activity logging, editing, deleting, and follow-up done toggling tests.
- `backend/tests/test_dashboard.py` *(create)* — Exact Dashboard KPI, funnel, monthly chart, recent activity, and follow-up aggregation tests.

### Frontend (`frontend/` — feature-oriented, shared primitives only in `components/`)
- `frontend/package.json` *(create)* — Workspace dependencies (`react`, `react-dom`, `react-router-dom`, `@tanstack/react-table`, `recharts`, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `@fontsource/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource/jetbrains-mono`, `lucide-react`) and dev/test dependencies (`vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`).
- `frontend/tsconfig.json`, `frontend/tsconfig.app.json`, `frontend/tsconfig.node.json` *(create)* — Strict TypeScript configs.
- `frontend/vite.config.ts` *(create)* — Vite dev server, `/api` proxy to `http://127.0.0.1:8000`, and Vitest `jsdom` configuration.
- `frontend/index.html` *(create)* — Light-mode HTML shell titled `Accountable`.
- `frontend/src/main.tsx` *(create)* — App bootstrap + offline Fontsource font imports.
- `frontend/src/App.tsx` *(create)* — Client routes (`/`, `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id`, `/pipeline`) inside the persistent navigation shell.
- `frontend/src/theme.css` *(create)* — Brand design tokens and Editorial Calm global styles in one file (`#F0F4F5` background, borderless rounded `#FFFFFF` panels, Midnight `#073B4C`, Sea Green `#06D6A0`, Marigold `#FFC145`, Coral `#F78C6B`, Cerulean `#118AB2`, Raspberry `#EF476F`, darkened text variants, tabular-nums mono helpers).
- `frontend/src/api.ts` *(create)* — Shared TypeScript interfaces matching the `/api` contract co-located with the typed fetch client.
- `frontend/src/format.ts` *(create)* — USD currency formatting (`$`), safe local calendar date parsing/formatting, overdue helpers, and stage/status display metadata.
- `frontend/src/components/Layout.tsx` *(create)* — Editorial Calm top floating white navigation bar (Accountable wordmark, `Instrument Serif` tagline, pill-segmented 5-section navigation, global `+ New deal` button).
- `frontend/src/components/DataTable.tsx` *(create)* — Reusable searchable, header-sortable table built with `@tanstack/react-table`.
- `frontend/src/components/Modal.tsx` *(create)* — Accessible rounded dialog shell and `ConfirmDeleteModal` displaying exact linked-record impact counts.
- `frontend/src/components/Badges.tsx` *(create)* — Stage pills, contact status pills, activity type badges, and Raspberry `Overdue` badge.
- `frontend/src/components/Timeline.tsx` *(create)* — Shared Contact/Deal activity logging form (`note`, `call`, `email`, optional follow-up date) and newest-first timeline with inline edit, follow-up checkbox, delete confirmation, and automatic `stage_change` entries.
- `frontend/src/features/dashboard/DashboardPage.tsx` *(create)* — Hero band (2×2 KPI Ledger + Tapered Sales Funnel), 7:5 Charts row, and 2-column Bottom row (interactive Follow-Ups checklist with one-click mark done + Recent Activity feed).
- `frontend/src/features/dashboard/SalesFunnel.tsx` *(create)* — Tapered trapezoid SVG Sales Funnel (`New` -> `Qualified` -> `Proposal` -> `Negotiation` -> `Won`) matching `mockup-4-editorial-funnel.html`.
- `frontend/src/features/dashboard/DashboardCharts.tsx` *(create)* — Recharts Line Chart (monthly won vs. expected revenue) and Grouped Bar Chart (monthly deal counts: Won, Open, Lost) following brand series order.
- `frontend/src/features/organizations/OrganizationsPage.tsx`, `OrganizationDetailPage.tsx`, `OrganizationModal.tsx` *(create)* — Organizations table, detail view with linked contacts & deals, and create/edit modal.
- `frontend/src/features/contacts/ContactsPage.tsx`, `ContactDetailPage.tsx`, `ContactModal.tsx` *(create)* — Contacts table with status filter pills (`All`, `Lead`, `Qualified`, `Customer`), detail view with organization, linked deals, and timeline, and create/edit modal.
- `frontend/src/features/deals/DealsPage.tsx`, `DealDetailPage.tsx`, `DealModal.tsx` *(create)* — Deals table (overdue highlight), detail view with quick stage/probability/value edit and timeline, and create/edit modal (supports pre-filled stage for Pipeline `+` quick-add and stage-to-probability sync while preserving manual probability overrides).
- `frontend/src/features/pipeline/PipelinePage.tsx` *(create)* — 6-column `@dnd-kit` board (including column & card subcomponents) with live Open Pipeline Value & Expected Revenue totals, per-column totals/expected revenue, per-column `+` add button, overdue highlighting, and persistent cross-/intra-column drag-and-drop.
- `frontend/src/test/setup.ts` & co-located `frontend/src/**/*.test.ts(x)` *(create)* — Vitest setup and unit/component tests (detailed in Proof).

### End-to-End Tests (`e2e/`)
- `e2e/helpers.ts` *(create)* — Shared Playwright helpers (stepped pointer drag-and-drop for `@dnd-kit`, console error assertions, clean test utilities).
- `e2e/dashboard.spec.ts` *(create)* — Dashboard rendering, follow-up completion, and live metric updates.
- `e2e/organizations.spec.ts` *(create)* — Organizations CRUD, search, sort, detail links, delete impact confirmation, persistence.
- `e2e/contacts.spec.ts` *(create)* — Contacts CRUD, status filter, search, sort, detail timeline, delete confirmation, persistence.
- `e2e/deals.spec.ts` *(create)* — Deals CRUD, overdue highlight, probability override vs. stage-move default reset, auto stage-change timeline entry.
- `e2e/pipeline.spec.ts` *(create)* — 6-column board, quick-add into column, cross-column drag + live totals + Deals table sync, intra-column reorder persistence after refresh.
- `e2e/activities-and-persistence.spec.ts` *(create)* — Manual activity logging/edit/delete, follow-up workflow, refresh persistence, and isolated seed reset check.

### Documentation
- `docs/plan.md` *(create)* — This implementation plan.
- `docs/STATUS.md` *(modify)* — Document commands to run/test/seed the app and record progress after each completed phase.

---

## Order of work

### Phase 1: Project Scaffold, Tooling & Database Foundation
1. Initialize root `package.json` (workspace pointing to `frontend/`, cross-platform `dev`, `test`, `seed` scripts), `pyproject.toml`, and `uv.lock`.
2. Scaffold `frontend/` with Vite, React, TypeScript, and offline Fontsource packages (`Instrument Sans`, `Instrument Serif`, `JetBrains Mono`).
3. Implement `backend/db.py` (SQLAlchemy Core schema for all 4 tables and `DATABASE_URL` / `ACCOUNTABLE_DB_PATH` config, zero raw SQL), `backend/seed.py` (realistic sample data, `seed_if_empty`, `--reset` CLI), and `backend/main.py` (`GET /api/health`).
4. Verify `npm run dev` boots FastAPI and Vite concurrently, auto-seeds a new SQLite file on first run, and `npm run seed` cleanly resets it.

### Phase 2: Backend CRM Modules & Backend Unit Tests
1. Implement `backend/crm/` modules in dependency order, keeping each module self-contained (schemas, SQLAlchemy Core helpers, and FastAPI routes together):
   - `backend/crm/organizations.py` (CRUD, search, sort, linked counts, transactional unlinking on delete).
   - `backend/crm/contacts.py` (CRUD, search, status filter, sort, detail with org/deals/timeline, transactional delete).
   - `backend/crm/activities.py` (CRUD, follow-up toggle, shared `log_stage_change` helper).
   - `backend/crm/deals.py` (CRUD, search, sort, overdue flag, default vs. manual probability rules, automatic `stage_change` logging, and atomic `PATCH /api/deals/{id}/move` column re-indexing).
   - `backend/crm/dashboard.py` (KPIs, cumulative + in-stage sales funnel, 6-month won vs. expected revenue line series, 6-month deal count bar series, recent activity, upcoming/overdue follow-ups).
2. Mount all CRM routers in `backend/main.py`.
3. Write and run the full `pytest` suite (`backend/tests/`) against an isolated temporary SQLite DB until all backend unit tests pass.

### Phase 3: Frontend Theme, App Shell & Shared Primitives
1. Implement `frontend/src/theme.css` matching the Brand Guidelines and `docs/mockups/mockup-4-editorial-funnel.html` (light `#F0F4F5` background, borderless rounded `#FFFFFF` surfaces, Midnight `#073B4C` ink, tabular-nums mono figures, no single-edge borders or gradients).
2. Implement `frontend/src/api.ts` (CRM types + typed fetch client) and `frontend/src/format.ts` (USD `$` formatter, safe local date parsing, overdue helpers).
3. Build shared primitives in `frontend/src/components/`: `Layout.tsx` (top floating nav bar + global `+ New deal`), `DataTable.tsx` (`@tanstack/react-table`), `Badges.tsx`, `Modal.tsx` (including `ConfirmDeleteModal`), and `Timeline.tsx`.

### Phase 4: Organizations, Contacts & Deals Features
1. Build `frontend/src/features/organizations/` (`OrganizationsPage`, `OrganizationDetailPage`, `OrganizationModal`) with search, sort, add/edit, delete confirmation showing affected contacts & deals count, and linked tables on the detail page.
2. Build `frontend/src/features/contacts/` (`ContactsPage`, `ContactDetailPage`, `ContactModal`) with search, status filter pills (`All`/`Lead`/`Qualified`/`Customer`), sort, add/edit, delete confirmation showing affected deals & activities count, and org/deals/timeline on the detail page.
3. Build `frontend/src/features/deals/` (`DealsPage`, `DealDetailPage`, `DealModal`) with search, sort, Raspberry `Overdue` badge on late open deals, stage-probability sync with manual override preservation, quick stage/probability edit, and newest-first timeline with auto `stage_change` entries.

### Phase 5: Interactive Kanban Pipeline
1. Build `frontend/src/features/pipeline/PipelinePage.tsx` using `@dnd-kit/core` and `@dnd-kit/sortable` across all 6 stages (`New`, `Qualified`, `Proposal`, `Negotiation`, `Won`, `Lost`).
2. Wire live board-level Open Pipeline Value & Expected Revenue chips plus per-column totals/expected revenue that update immediately as cards move or change.
3. Wire per-column `+` button to open `DealModal` pre-set to that stage, highlight overdue cards in Raspberry, and persist both cross-column stage changes (with probability reset and `stage_change` activity) and intra-column position drops (including into empty columns) via `PATCH /api/deals/{id}/move`.

### Phase 6: Editorial Calm Dashboard & Visualizations
1. Build `frontend/src/features/dashboard/` (`DashboardPage.tsx`, `SalesFunnel.tsx`, `DashboardCharts.tsx`) matching `docs/mockups/mockup-4-editorial-funnel.html`:
   - Hero band: 2×2 KPI Ledger + Tapered Trapezoid `SalesFunnel` SVG diagram.
   - Charts row (7:5 split): Recharts Line Chart (monthly won vs. expected revenue) and Grouped Bar Chart (monthly Won, Open, Lost deal counts in brand series order).
   - Bottom row: Interactive Follow-Ups checklist (overdue/due soon/upcoming badges + one-click checkbox to mark done and immediately refresh dashboard state) and Recent Activity feed (notes, calls, emails, and automatic stage transitions with clickable record links).

### Phase 7: Frontend Unit Tests, Playwright E2E Suite & Manual Verification
1. Write and pass all co-located `vitest` unit/component tests in `frontend/src/`.
2. Configure `playwright.config.ts` and `scripts/test.mjs`, write all specs in `e2e/`, and verify `npm test` runs `pytest` + `vitest` + `playwright test` cleanly against an isolated test DB without altering user data.
3. Execute a full manual walkthrough in a real browser via `npm run dev`: exercise every section and salesperson workflow, check every screen visually against Brand Guidelines and `mockup-4-editorial-funnel.png`, verify persistence across refresh and full server restart, verify `npm run seed`, and confirm zero browser console errors.
4. Update `docs/STATUS.md` with clear run/test/seed instructions and completed status.

---

## Risks

1. **Offline Operation vs. Google Fonts Loading**
   - *Risk*: `docs/intent.md` requires zero internet connection at runtime, whereas Brand Guidelines specify Google Fonts (`Instrument Sans`, `Instrument Serif`, `JetBrains Mono`). Linking to `fonts.googleapis.com` fails offline and falls back to system fonts.
   - *Mitigation*: Bundle all three font families locally via `@fontsource/*` npm packages in `frontend/` so typography renders identically offline.
2. **Installed Browser Differences for Playwright E2E (Chrome vs. Edge)**
   - *Risk*: `docs/TECH_STACK.md` specifies Playwright with installed Google Chrome, but some machines (including this Windows workstation) have Microsoft Edge installed rather than Chrome, causing `channel: 'chrome'` to fail out of the box.
   - *Mitigation*: Detect installed Chrome first (or honor a `PLAYWRIGHT_CHANNEL` override) and fall back cleanly to `msedge` or Playwright Chromium in `playwright.config.ts` so `npm test` succeeds reliably on Mac, Linux, and Windows.
3. **Kanban Drag-and-Drop Position Drift & Empty-Column Drops**
   - *Risk*: Dropping a deal anywhere inside its own column (top, middle, bottom) or into an empty column can leave duplicate/gapped `position` values, snap back after refresh, or fail in headless Playwright tests if naive `dragTo` is used with `@dnd-kit`.
   - *Mitigation*: Normalize `position` sequentially (`0..n-1`) for both source and target columns inside one atomic SQLAlchemy Core transaction in `PATCH /api/deals/{id}/move`; register every column body as a droppable zone for empty columns; implement stepped pointer mouse movements in `e2e/helpers.ts`.
4. **Stage Default Probability vs. Manual Override Edge Cases**
   - *Risk*: Changing a deal's stage must update its probability to the new stage's default, while editing a deal without changing its stage must keep a manually entered probability. Form state or backend `PUT` logic could accidentally overwrite a custom probability or forget to reset it on stage change.
   - *Mitigation*: Explicitly diff incoming `stage` vs. persisted `stage` in `backend/crm/deals.py`, update `DealModal`'s probability field only when the user changes the stage selector, and cover every permutation in backend and frontend unit tests.
5. **SQLite Referential Integrity Without Raw SQL**
   - *Risk*: SQLite disables foreign-key cascades by default unless `PRAGMA foreign_keys = ON` is run via raw SQL, which conflicts with the no-raw-SQL rule in `docs/TECH_STACK.md` and complicates future Postgres/Supabase migration.
   - *Mitigation*: Handle all unlinking (`organization_id = None`, `contact_id = None`) and activity cleanup explicitly with SQLAlchemy Core `update()` and `delete()` inside atomic `engine.begin()` transactions, ensuring exact delete-warning counts and database portability.
6. **Calendar Date Timezone Off-by-One Bugs (Overdue Classification)**
   - *Risk*: Parsing ISO date strings (`YYYY-MM-DD`) with `new Date(str)` in JavaScript treats them as UTC midnight, displaying the previous day in western timezones and causing overdue mismatches between backend and frontend.
   - *Mitigation*: Keep `close_date` and `follow_up_date` as pure `YYYY-MM-DD` dates, compute `is_overdue` on the backend against local calendar `date.today()`, and parse dates in `frontend/src/format.ts` strictly as local calendar dates without UTC conversion.
7. **Cross-Platform Commands & Test Database Contamination**
   - *Risk*: POSIX shell syntax (`&&`, `VAR=1 cmd`) breaks on Windows PowerShell/CMD, and running tests against the default SQLite file would corrupt or reset a salesperson's live data.
   - *Mitigation*: Use `concurrently` for `npm run dev`, direct `uv run python -m backend.seed --reset` for `npm run seed`, and a single Node `scripts/test.mjs` runner for `npm test` that always passes a fresh temporary `ACCOUNTABLE_DB_PATH` (cleaned up after exit) to both `pytest` and Playwright's managed server process.
8. **Dashboard Metric & Funnel Alignment**
   - *Risk*: Open Pipeline Value, Expected Revenue, Tapered Funnel cumulative values, and Monthly Won charts can disagree if calculated separately in the UI or if `Lost` deals leak into open totals or the progression funnel.
   - *Mitigation*: Compute all Dashboard figures in `backend/crm/dashboard.py` with explicit rules (`Open` = `New`, `Qualified`, `Proposal`, `Negotiation`; funnel progression = `New` -> `Qualified` -> `Proposal` -> `Negotiation` -> `Won`; `Lost` excluded from open totals and funnel progression and reported in the grouped bar chart and Pipeline column), verified by exact-math unit tests and E2E checks.

---

## Proof

The MVP is verified when `npm test` exits `0` (running all three automated layers below against isolated databases without touching user data) **and** the real-browser manual walkthrough passes with zero console errors.

### 1. Backend Unit Tests (`pytest`, `backend/tests/`)
All tests run against a per-test temporary SQLite database via `conftest.py`:
- **`test_seed_and_health.py`**
  - `GET /api/health` returns `200 OK`.
  - Startup on an empty DB creates all tables and seeds realistic sample data covering all industries, contact statuses, deal stages (including past Won/Lost and overdue open deals), and upcoming/overdue follow-ups.
  - Restarting against a non-empty DB preserves existing user edits without duplicating seed rows.
  - Running the reset seed function restores the exact initial sample dataset.
- **`test_organizations.py`**
  - Create, read, update, and delete organizations; `422` on missing name; `404` on unknown ID.
  - `?search=` matches name/industry/notes; `?sort_by=&sort_dir=` sorts ascending and descending.
  - `GET /api/organizations/{id}` returns linked `contacts`, `deals`, and accurate linked counts.
  - Deleting an organization unlinks its contacts and deals (`organization_id = None`) rather than deleting them or leaving broken foreign keys.
- **`test_contacts.py`**
  - Create, read, update, and delete contacts across `lead`, `qualified`, and `customer`; invalid status returns `422`.
  - `?status=lead|qualified|customer` filters cleanly; combined search + status + sort work together.
  - `GET /api/contacts/{id}` returns parent organization, linked deals, and chronological `activities` ordered newest-first.
  - Deleting a contact unlinks linked deals (`contact_id = None`), deletes activities linked solely to that contact, and unlinks activities also tied to a deal.
- **`test_deals_and_pipeline.py`**
  - Creating a deal without `probability` assigns the stage default (`New: 10`, `Qualified: 25`, `Proposal: 50`, `Negotiation: 75`, `Won: 100`, `Lost: 0`) and appends `position` to the end of that stage column.
  - `is_overdue` is `True` only when stage is open and `close_date < today` (past-date `Won`/`Lost` deals are never overdue).
  - Editing a deal's probability without changing stage preserves the custom probability.
  - Changing a deal's stage via `PUT /api/deals/{id}` or `PATCH /api/deals/{id}/move` updates probability to the new stage default and inserts an automatic `stage_change` activity (`"Moved from X to Y"`) linked to both the deal and its contact.
  - Moving a card within the same column (up, down, to index `0`, to last index) and across columns (including into an empty column) produces contiguous `0..n-1` positions with zero duplicates.
  - Deleting a deal removes sole-deal activities and unlinks contact-shared activities.
- **`test_activities.py`**
  - Create `note`, `call`, and `email` activities on a contact, a deal, or both, with optional `follow_up_date`.
  - Update activity description, date, and toggle `follow_up_done` (`False` <-> `True`).
  - Delete activity removes it cleanly from timelines and dashboard follow-ups.
- **`test_dashboard.py`**
  - Exact arithmetic checks for `open_pipeline_value`, `open_expected_revenue` (`SUM(value * probability / 100)`), `won_deals_count`, and `won_revenue_total` (confirming `Lost` deals are excluded from open totals).
  - Tapered funnel returns exact cumulative value reaching each progression stage (`New` through `Won`) and exact current-in-stage value/count.
  - Monthly won revenue & deal count series cover the last 6 months including months with `$0` / `0` deals.
  - Moving a deal to `Won` immediately updates KPIs, funnel, monthly won chart, and appends a `stage_change` entry to `recent_activities`.
  - Follow-ups exclude completed items (`follow_up_done = True`), sort by `follow_up_date` ascending, and flag overdue items accurately.

### 2. Frontend Unit Tests (`vitest` + React Testing Library, co-located in `frontend/src/`)
- **`format.test.ts`** — Formats USD amounts with `$` and commas, parses `YYYY-MM-DD` dates without timezone shift, and classifies overdue open deals and follow-ups accurately.
- **`components/Modal.test.tsx`** — `ConfirmDeleteModal` displays exact linked-record consequences (e.g., linked contacts/deals/activities counts) and only calls `onConfirm` when explicitly confirmed.
- **`components/DataTable.test.tsx`** — Filters rows via search input, toggles ascending/descending sort on column header click, and renders accessible empty state.
- **`components/Timeline.test.tsx`** — Displays activities newest-first, distinguishes automatic `stage_change` entries, logs new activity with optional follow-up date, toggles follow-up done, edits inline, and triggers delete confirmation.
- **`features/dashboard/SalesFunnel.test.tsx`** — Renders all 5 tapered progression trapezoids with formatted `$` cumulative and current-in-stage amounts and handles zero-deal datasets cleanly.
- **`features/contacts/ContactsPage.test.tsx`** — Clicking status filter pills (`All`, `Lead`, `Qualified`, `Customer`) filters displayed contacts accurately.
- **`features/deals/DealModal.test.tsx`** — Pre-populates stage when opened from a column `+`, updates probability to stage default when stage changes, preserves manual probability when stage is unchanged, and blocks empty-name submissions.
- **`features/pipeline/PipelinePage.test.tsx`** — Renders all 6 columns with accurate board Open Pipeline Value / Expected Revenue and per-column totals/expected revenue, flags overdue cards, and recalculates totals immediately upon card move.

### 3. End-to-End Tests (`@playwright/test`, `e2e/`)
Launched automatically by `npm test` against a dedicated temporary SQLite database, asserting zero browser console errors and zero uncaught page errors across every spec:
- **`e2e/dashboard.spec.ts`** — Opens `/` and verifies seeded Dashboard (4 KPIs, tapered Sales Funnel SVG, Recharts line chart and grouped bar chart, upcoming & overdue follow-ups, recent activity); marks a follow-up done and confirms persistence after reload; marks an open deal `Won` and verifies Dashboard KPIs and funnel values update accurately.
- **`e2e/organizations.spec.ts`** — Adds a new organization, searches for it, sorts by column header, edits it, opens its detail page to verify linked contacts and deals, checks the delete confirmation warning message, deletes it, and verifies persistence after reload.
- **`e2e/contacts.spec.ts`** — Adds contacts across `lead`, `qualified`, and `customer`, tests status filter pills, searches and sorts the table, edits a contact, opens its detail page to inspect organization and timeline, deletes with confirmation, and verifies persistence after reload.
- **`e2e/deals.spec.ts`** — Adds a deal and checks default stage probability, verifies Raspberry `Overdue` badge on a past-due open deal, sets a custom probability without changing stage and confirms it persists across reload, changes stage and verifies probability resets to new stage default while `"Moved from X to Y"` appears in the deal's timeline, then deletes with confirmation.
- **`e2e/pipeline.spec.ts`** — Verifies all 6 columns plus board and column Open Value / Expected Revenue figures; creates a deal directly inside a column via `+` and confirms it appears in that stage; drags a deal card to another column and verifies immediate total/expected revenue updates, updated stage & probability in `/deals`, and automatic stage-change entry in the deal timeline and Dashboard recent activity; drags a card to a new slot within the same column and reloads to confirm its exact position persists; verifies overdue cards stand out visually.
- **`e2e/activities-and-persistence.spec.ts`** — Logs a note, call, and email (including one with an upcoming follow-up and one overdue) on a contact and a deal, verifies newest-first ordering on timelines and appearance on Dashboard follow-ups, edits and deletes an activity, and confirms all changes survive page refresh while leaving the user's primary DB untouched.

### 4. Final Human-Eye Browser Walkthrough
Per Success Criterion 8 of [intent.md](intent.md):
- Start the real app via `npm run dev` and use every section (`Dashboard`, `Organizations`, `Contacts`, `Deals`, `Pipeline`, and all detail views) end-to-end in a real browser.
- Inspect visual polish against [Brand Guidelines](../../../.agents/skills/brand/SKILL.md) and [mockup-4-editorial-funnel.png](../../mockups/mockup-4-editorial-funnel.png) (light mode surfaces, zero panel borders, typography, color contrast, money `$` formatting, plain tone).
- Restart the app to verify persistence across server restarts, test `npm run seed` to confirm clean reset to sample data, and confirm zero browser console errors.
