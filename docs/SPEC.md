# Accountable MVP — Requirements & Design Specification

## 1. Overview & Scope

Accountable is a single-user, local-first Sales CRM MVP designed for a small business salesperson running the app on their own laptop or desktop computer. It replaces spreadsheets and scattered notes with a structured, fast, and visually sharp workspace.

### In Scope (MVP)
- Five core sections: **Dashboard**, **Organizations**, **Contacts**, **Deals**, and **Pipeline**.
- Four core record types: **Organization**, **Contact**, **Deal**, and **Activity**.
- Full CRUD (Create, Read, Update, Delete) with search, column sorting, and relationship linking.
- Drag-and-drop Kanban **Pipeline** with persistent intra-column ordering and live total/expected revenue calculations.
- Automatic timeline & activity logging on deal stage transitions.
- Follow-up task tracking (upcoming and overdue) surfaced on the Dashboard.
- Realistic sample seed data and a single-command reset.
- Local persistence in SQLite with zero internet required at runtime.

### Out of Scope (Non-Goals for MVP)
- Authentication, user accounts, or multi-user permissions.
- Dark mode or mobile/phone responsive layouts (MVP is light mode, desktop/laptop).
- AI features, email/calendar/phone integrations, or external webhooks.
- Currencies other than US Dollars (`$`).
- Custom fields, tags, configurable pipeline stages, CSV import/export, or custom reports beyond the Dashboard.

---

## 2. Architecture & Technical Stack

Per [TECH_STACK.md](TECH_STACK.md):

- **Frontend (`frontend/`)**: Node.js 24+ (LTS 26), TypeScript, React, Vite.
  - Uses mature, well-supported libraries for data tables (e.g., `@tanstack/react-table`), charts (e.g., `recharts`), and drag-and-drop (e.g., `@dnd-kit/core` & `@dnd-kit/sortable`).
- **Backend (`backend/`)**: Python 3.12 managed with `uv` (`pyproject.toml` and `uv.lock` at repo root), FastAPI, SQLAlchemy Core (no raw SQL), SQLite database file.
- **Root Orchestration (`package.json`)**: Cross-platform npm scripts (Mac, Linux, Windows) with `frontend/` as an npm workspace:
  - `npm run dev` — starts backend and frontend concurrently.
  - `npm test` — runs backend (`pytest`), frontend (`vitest`), and E2E (`playwright test`) suites; fails if any test fails.
  - `npm run seed` — resets the SQLite database to the initial sample data.
- **Testing**:
  - `backend/tests/` — `pytest` using an isolated temporary/test SQLite database.
  - `frontend/` — `vitest` + React Testing Library.
  - `e2e/` — `@playwright/test` using installed Google Chrome against an isolated test database so user data is never modified.

---

## 3. Data Model & Database Schema

All tables are defined using SQLAlchemy Core in `backend/`. Timestamps are stored in UTC ISO-8601 format. Money values are stored as numeric/integer cents or `Numeric(12, 2)` USD (displayed with `$` and `JetBrains Mono`).

### 3.1 `organizations`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | Integer | PK, Auto-increment | |
| `name` | String(200) | Not Null | Company name |
| `website` | String(500) | Nullable | URL |
| `industry` | String(120) | Nullable | e.g., SaaS, Manufacturing, Logistics |
| `notes` | Text | Nullable | Freeform notes |
| `created_at` | DateTime | Not Null | |
| `updated_at` | DateTime | Not Null | |

### 3.2 `contacts`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | Integer | PK, Auto-increment | |
| `name` | String(200) | Not Null | Full name |
| `email` | String(255) | Nullable | |
| `phone` | String(50) | Nullable | |
| `job_title` | String(150) | Nullable | |
| `organization_id` | Integer | FK -> `organizations.id`, Nullable (`ON DELETE SET NULL` or explicit cascade handling) | Company they belong to |
| `status` | String(20) | Not Null, Default `'lead'` | Enum: `lead`, `qualified`, `customer` |
| `created_at` | DateTime | Not Null | |
| `updated_at` | DateTime | Not Null | |

### 3.3 `deals`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | Integer | PK, Auto-increment | |
| `name` | String(250) | Not Null | Deal title |
| `organization_id` | Integer | FK -> `organizations.id`, Nullable | Associated company |
| `contact_id` | Integer | FK -> `contacts.id`, Nullable | Main contact |
| `stage` | String(30) | Not Null, Default `'New'` | Enum: `New`, `Qualified`, `Proposal`, `Negotiation`, `Won`, `Lost` |
| `value` | Float / Numeric(12,2) | Not Null, Default `0` | Value in USD |
| `probability` | Integer | Not Null | `0`–`100` percentage |
| `close_date` | Date | Nullable | Expected close date (or actual close date when Won/Lost) |
| `position` | Integer | Not Null, Default `0` | Zero-based sort order within the stage column |
| `created_at` | DateTime | Not Null | |
| `updated_at` | DateTime | Not Null | |

### 3.4 `activities`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | Integer | PK, Auto-increment | |
| `type` | String(30) | Not Null | Enum: `note`, `call`, `email`, `stage_change` |
| `description` | Text | Not Null | Details of the activity (or `"Moved from X to Y"`) |
| `occurred_at` | DateTime | Not Null | When it happened |
| `contact_id` | Integer | FK -> `contacts.id`, Nullable | Linked contact |
| `deal_id` | Integer | FK -> `deals.id`, Nullable | Linked deal |
| `follow_up_date` | Date | Nullable | Optional follow-up due date |
| `follow_up_done` | Boolean | Not Null, Default `False` | Whether follow-up is completed |
| `created_at` | DateTime | Not Null | |
| `updated_at` | DateTime | Not Null | |

---

## 4. Business Rules & Domain Logic

1. **Stage Default Probabilities & Manual Override**:
   - Default probability mapping per stage:
     - `New`: `10%`
     - `Qualified`: `25%`
     - `Proposal`: `50%`
     - `Negotiation`: `75%`
     - `Won`: `100%`
     - `Lost`: `0%`
   - When a deal is created without an explicit probability, it receives its stage's default probability.
   - When a deal's stage changes (via table edit, detail view, or pipeline drag-and-drop), its probability automatically updates to the new stage's default probability.
   - If the user manually edits the probability without changing the stage, that custom probability is preserved until the stage changes again.
2. **Automatic Stage Change Activity**:
   - Whenever an existing deal moves from `stage_a` to `stage_b` (`stage_a != stage_b`), the backend automatically inserts an `activities` record:
     - `type`: `'stage_change'`
     - `deal_id`: the deal's `id`
     - `contact_id`: the deal's `contact_id` (if set)
     - `description`: `"Moved from {stage_a} to {stage_b}"`
     - `occurred_at`: current timestamp
   - This entry appears in the deal's timeline, the linked contact's timeline (if any), and the Dashboard's Recent Activity feed.
3. **Expected Revenue & Open Pipeline**:
   - **Open Deals**: deals whose `stage` is in `['New', 'Qualified', 'Proposal', 'Negotiation']` (i.e., not `Won` and not `Lost`).
   - **Expected Revenue** of an open deal: `value * (probability / 100)`.
   - Board totals and column totals on the Pipeline view reflect `SUM(value)` and `SUM(value * probability / 100)` and update immediately when a card moves or is added/edited/deleted.
4. **Overdue / Late Deals**:
   - A deal is considered **overdue** if it is still open (`stage` not `Won`/`Lost`) and `close_date < today`.
   - Overdue deals are visually highlighted (Raspberry `#EF476F` badge/indicator) in both the **Deals** table and **Pipeline** cards.
5. **Follow-Up Tasks**:
   - Any activity with a non-null `follow_up_date` and `follow_up_done == False` appears in the Dashboard's Follow-Ups section.
   - Classified as **Overdue** (`follow_up_date < today`) or **Upcoming** (`follow_up_date >= today`).
   - Users can mark a follow-up as done directly from the Dashboard or from the record's timeline.
6. **Deletion Confirmation & Linked Records**:
   - Every delete action opens a confirmation dialog stating what will happen to linked records:
     - Deleting an **Organization**: linked contacts and deals remain but are unlinked (`organization_id` set to `null`), or warns of the exact count of linked contacts and deals.
     - Deleting a **Contact**: linked deals have `contact_id` set to `null`; activities solely on that contact are deleted (or unlinked if also linked to a deal). Dialog displays the exact counts.
     - Deleting a **Deal**: linked activities are deleted (or unlinked if also linked to a contact). Dialog displays the exact counts.
     - Deleting an **Activity**: permanently removes that activity entry.
7. **Sample Seed Data**:
   - Automatically seeded if the database is new/empty on startup, and forcibly reset via `npm run seed`.
   - Includes:
     - 5–8 Organizations across varied industries.
     - 10–15 Contacts distributed across `lead`, `qualified`, and `customer`.
     - 12–18 Deals across all 6 stages, including historical `Won` and `Lost` deals across the past 6 months (to populate monthly trend charts), open deals expected to close in upcoming months, and 2–3 overdue open deals.
     - 15–25 Activities (`note`, `call`, `email`, `stage_change`) including both upcoming and overdue follow-ups.

---

## 5. API Contract (`/api`)

All endpoints return JSON. Validation errors return HTTP `422`; missing resources return `404`.

- **Health**: `GET /api/health`
- **Dashboard**: `GET /api/dashboard`
  - Returns KPIs (`open_pipeline_value`, `open_expected_revenue`, `won_deals_count`, `won_revenue_total`), `monthly_won` (last 6–12 months of deals won count & revenue won), `funnel` (stage-by-stage deal count & total value), `recent_activities` (latest 10–15 entries with linked deal/contact names), `follow_ups` (incomplete follow-ups sorted by `follow_up_date` asc, flagged `is_overdue`).
- **Organizations**:
  - `GET /api/organizations` (supports `?search=` & `?sort_by=&sort_dir=`)
  - `POST /api/organizations`
  - `GET /api/organizations/{id}` (includes linked `contacts`, `deals`, and counts)
  - `PUT /api/organizations/{id}`
  - `DELETE /api/organizations/{id}`
- **Contacts**:
  - `GET /api/contacts` (supports `?search=&status=&sort_by=&sort_dir=`)
  - `POST /api/contacts`
  - `GET /api/contacts/{id}` (includes `organization`, linked `deals`, and chronological `activities` newest-first)
  - `PUT /api/contacts/{id}`
  - `DELETE /api/contacts/{id}`
- **Deals**:
  - `GET /api/deals` (supports `?search=&stage=&sort_by=&sort_dir=`)
  - `POST /api/deals` (assigns `position` at end of target stage; applies default probability if omitted)
  - `GET /api/deals/{id}` (includes `organization`, `contact`, and chronological `activities` newest-first)
  - `PUT /api/deals/{id}` (updates fields; if `stage` changed, updates `probability` to stage default unless explicitly overridden in same payload, and logs `stage_change` activity)
  - `PATCH /api/deals/{id}/move` (payload: `{ stage, position }`; reorders cards within/across columns, updates stage default probability & logs `stage_change` activity if stage changed)
  - `DELETE /api/deals/{id}`
- **Activities**:
  - `POST /api/activities`
  - `PUT /api/activities/{id}` (also used to toggle `follow_up_done`)
  - `DELETE /api/activities/{id}`

---

## 6. Brand & UI Design Specification

Strictly follows [Brand Guidelines](file:///d:/learn/projects/accountable/accountable/.agents/skills/brand/SKILL.md).

### 6.1 Typography (Google Fonts)
- **Headings & Body**: `Instrument Sans` (weights 400, 500, 600, 700).
- **Accent (tagline / empty-state quote)**: `Instrument Serif` (italic/regular).
- **Numbers, Currency, Identifiers & Code**: `JetBrains Mono` (tabular-nums enabled for aligned tables, KPIs, and pipeline totals).

### 6.2 Color System (Light Mode)
- **Page Background**: `#F0F4F5`
- **Panel / Card Surface**: `#FFFFFF` (rounded corners, e.g., `12px`–`16px`, **no outlines/borders**; use subtle elevation/whitespace on `#F0F4F5` instead of borders).
- **Primary Ink**: Midnight `#073B4C` (with muted slate variants of `#073B4C` at 65%–75% opacity for secondary labels).
- **Brand & Semantic Accents**:
  - **Primary (Sea Green)**: `#06D6A0` (Midnight `#073B4C` text on fills; darkened variant e.g. `#048A67` when used as small text on white).
  - **Secondary (Marigold)**: `#FFC145` (Midnight `#073B4C` text on fills; darkened variant e.g. `#9E6B00` when used as small text on white).
  - **Tertiary (Coral)**: `#F78C6B` (Midnight `#073B4C` text on fills).
  - **Information (Cerulean)**: `#118AB2` (white text on fills).
  - **Highlight / Alert (Raspberry)**: `#EF476F` (white text on fills; used for overdue deals, overdue follow-ups, and destructive delete confirmations).
- **Chart & Pipeline Series Order**:
  1. Sea Green `#06D6A0`
  2. Marigold `#FFC145`
  3. Coral `#F78C6B`
  4. Cerulean `#118AB2`
  5. Raspberry `#EF476F`
- **Visual Rules**:
  - No single-edge borders on panels or single-line top-of-page borders.
  - Avoid gradient fills.
  - Plain business English: short labels, no jargon, no exclamation marks, all monetary amounts prefixed with `$` (e.g., `$24,500`).

### 6.3 Approved Visual Direction & Five Sections
**Approved Mockup**: **Editorial Calm with Tapered Funnel Diagram** — see [mockup-4-editorial-funnel.html](mockups/mockup-4-editorial-funnel.html) and [mockup-4-editorial-funnel.png](mockups/mockup-4-editorial-funnel.png) (refined from [mockup-1-editorial.html](mockups/mockup-1-editorial.html)).

- **App Shell (Top Floating Navigation Bar)**: Rounded white top bar (`#FFFFFF`, `20px` radius, no outline or top border) floating on `#F0F4F5` with:
  - Left: **Accountable** wordmark (`Instrument Sans` bold + Sea Green mark) paired with an `Instrument Serif` italic tagline (`Calm daily sales ledger`).
  - Center: Pill-segmented navigation container on `#F0F4F5` with white active pill for the 5 sections: `Dashboard`, `Organizations`, `Contacts`, `Deals`, `Pipeline`.
  - Right: Primary Sea Green `+ New deal` pill button (Midnight `#073B4C` text).
- **1. Dashboard**:
  - **Hero Band** (asymmetric 2-column grid):
    - Left: 2×2 KPI Ledger (`Open pipeline`, `Expected revenue`, `Won revenue`, `Deals won`) in rounded white cards with `JetBrains Mono` figures and brand color swatches.
    - Right: **Tapered Trapezoid Sales Funnel Diagram** showing the 5 progression stages (`New` -> `Qualified` -> `Proposal` -> `Negotiation` -> `Won`) as narrowing flat-colored trapezoids (Sea Green, Marigold, Coral, Cerulean, Midnight), with cumulative value & percentage inside each band, stage count & probability on the left, current-in-stage USD value on the right, and a compact open/won footer summary.
  - **Charts Row** (7:5 asymmetric split):
    - **Line Chart**: Monthly Won Revenue (`#06D6A0` solid) vs. Expected Revenue (`#118AB2` dashed) across the past 6 months.
    - **Grouped Bar Chart**: Monthly Deal Count (`Won` Sea Green, `Open` Marigold, `Lost` Coral).
  - **Bottom Row** (2-column split):
    - **Follow-Ups**: Interactive checklist of upcoming and overdue follow-ups (overdue tagged in Raspberry `#EF476F`, due soon in Marigold tint, upcoming in Cerulean tint) with one-click checkbox to mark done and links to the contact/deal.
    - **Recent Activity**: Chronological feed of notes, calls, emails, and automatic stage transitions (`Moved from X to Y`).
- **2. Organizations**:
  - Header with title, search input, and `+ New Organization` button (Primary Sea Green `#06D6A0` with Midnight `#073B4C` text).
  - Sortable data table: Name (links to detail page), Industry, Website, Contacts count, Deals count, Row actions (Edit, Delete).
  - Detail page (`/organizations/:id`): Organization summary card + linked Contacts table + linked Deals table.
- **3. Contacts**:
  - Header with title, search input, Status filter pills (`All`, `Lead`, `Qualified`, `Customer`), and `+ New Contact` button.
  - Sortable data table: Name (links to detail page), Status badge, Job Title, Organization (links to org), Email, Phone, Row actions (Edit, Delete).
  - Detail page (`/contacts/:id`): Contact info card + linked Organization & Deals + `+ Log Activity` form + chronological Timeline (newest first, editable & deletable).
- **4. Deals**:
  - Header with title, search input, and `+ New Deal` button.
  - Sortable data table: Name (links to detail page), Organization, Main Contact, Stage badge, Value (`$`), Probability (`%`), Close Date (with `Overdue` Raspberry badge if open and past due), Row actions (Edit, Delete).
  - Detail page (`/deals/:id`): Deal summary card (with quick stage/probability/value edit) + `+ Log Activity` form + chronological Timeline (newest first, including automatic `"Moved from X to Y"` entries).
- **5. Pipeline**:
  - Board header showing overall **Open Pipeline Value** and **Open Expected Revenue**.
  - 6 columns: `New`, `Qualified`, `Proposal`, `Negotiation`, `Won`, `Lost`.
  - Each column header shows stage name, deal count, column total value (`$`), column expected revenue (`$`), and a `+` button to add a deal directly into that stage.
  - Cards display Deal Name (clickable to detail), Organization Name, Value (`$`), Probability (`%`), Close Date (with Raspberry `Overdue` indicator when late).
  - Drag-and-drop moves cards across columns (updating stage, probability, totals, and logging activity) or within a column (persisting exact position across page refreshes).

---

## 7. Verification & Acceptance Criteria

Before the MVP is considered complete (per [intent.md](intent.md)):
1. `npm run dev` starts both backend and frontend with one command; landing on `/` shows the Dashboard populated with realistic sample data.
2. `npm run seed` resets the database cleanly back to sample data.
3. All CRUD, search, sort, status filter, deletion confirmation, drag-and-drop reordering, stage-change auto-logging, and follow-up completion flows persist across browser refresh and server restart.
4. `npm test` passes 100% of `pytest`, `vitest`, and `e2e/` Playwright tests without modifying user data.
5. Full manual end-to-end walkthrough in a real browser across all 5 sections with visual inspection against Brand Guidelines and zero browser console errors.
