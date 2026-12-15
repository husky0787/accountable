# Accountable — Product Specification

This document describes Accountable as it stands today: what it does, how it behaves and how it looks. It is the single description of the whole product. Every change updates it so that, once the change is merged, it still describes the product exactly. Code that this document doesn't describe shouldn't exist.

## 1. Problem & Product

### 1.1 Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### 1.2 Product

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM for one person, running on their own computer — a private Salesforce that does the everyday CRM essentials really well, and feels sharp, modern, professional and a pleasure to use.

- **Users**: one salesperson, using Accountable on their own laptop or desktop every day. No other systems are involved.
- **Five sections**: **Dashboard**, **Organizations**, **Contacts**, **Deals** and **Pipeline**.
- **Four kinds of record**: **Organization**, **Contact**, **Deal** and **Activity**.
- Every change is kept in a local SQLite database: it survives a browser refresh and an app restart. The app needs no internet connection to use.
- Realistic sample data fills every screen the first time it starts, and one command resets the data to that sample data.
- Light mode by default, with a dark mode toggle across every section that remembers the choice in the browser.

### 1.3 Not in the product yet

- Sign-in, user accounts, several users sharing data, or a record of who did what.
- Access from anywhere other than the computer it runs on.
- Following the device's own dark mode setting or a layout for phones (the product is for laptop and desktop screens).
- AI features; email, calendar or phone integrations; webhooks.
- Currencies other than US dollars (`$`).
- Reports beyond the Dashboard, tags, custom fields, changing the pipeline stages, and importing or exporting data.

---

## 2. Architecture & Commands

Per [TECH_STACK.md](TECH_STACK.md):

- **Frontend (`frontend/`)**: TypeScript, React 19 and Vite, as an npm workspace. Libraries: `react-router-dom` (routing), `@tanstack/react-table` (tables), `recharts` (charts), `@dnd-kit/core` & `@dnd-kit/sortable` (drag and drop), `lucide-react` (icons), and `@fontsource/*` (fonts bundled with the app, so nothing loads from the internet).
- **Backend (`backend/`)**: Python 3.12 managed with `uv` (`pyproject.toml` and `uv.lock` at the repo root), FastAPI, and SQLAlchemy Core with no raw SQL.
  - `backend/main.py` builds the app (`create_app`), registers the routers and allows the local frontend origins (`127.0.0.1`/`localhost` on ports `5173` and `4173`).
  - `backend/db.py` defines the tables and the engine. The database is chosen in this order: `ACCOUNTABLE_DB_PATH` (a file path), then `DATABASE_URL`, then `backend/accountable.db`.
  - `backend/seed.py` holds the sample data.
  - `backend/crm/` holds one module per domain: `organizations`, `contacts`, `deals`, `activities` and `dashboard`. Each owns its validation, queries and `/api` router.
- **Startup**: when the backend starts it creates any missing tables and, if the database is empty, fills it with the sample data.
- **Commands** (npm scripts at the repo root; they work the same on Mac, Linux and Windows):
  - `npm run dev` — starts the backend (`http://127.0.0.1:8000`) and the frontend (`http://127.0.0.1:5173`) together.
  - `npm run seed` — clears the database and restores the sample data, in a single transaction.
  - `npm test` — runs the backend unit tests (`pytest`), the frontend unit tests (`vitest`) and the end-to-end tests (Playwright), and exits non-zero if any suite fails.
- **Tests**:
  - `backend/tests/` — `pytest` against an isolated temporary SQLite database.
  - `frontend/src/**/*.test.ts(x)` — `vitest` with React Testing Library.
  - `e2e/` — `@playwright/test` in the installed Google Chrome (Microsoft Edge where Chrome isn't installed). It starts its own backend and frontend against a database of its own, so running the tests never changes the user's data.

---

## 3. Data Model

All tables are defined with SQLAlchemy Core in `backend/db.py`. Timestamps are stored as UTC. Money is stored as a floating-point number of US dollars and shown with `$` in `JetBrains Mono`.

### 3.1 `organizations`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | Integer | PK, auto-increment | |
| `name` | String(200) | Not null | Company name |
| `website` | String(500) | Nullable | Must be an `http://` or `https://` URL with a host |
| `industry` | String(120) | Nullable | e.g. Logistics, Healthcare, Retail |
| `notes` | Text | Nullable | Free-form notes |
| `created_at` | DateTime | Not null | |
| `updated_at` | DateTime | Not null | |

An organization has many contacts and many deals.

### 3.2 `contacts`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | Integer | PK, auto-increment | |
| `name` | String(200) | Not null | Full name |
| `email` | String(255) | Nullable | |
| `phone` | String(50) | Nullable | |
| `job_title` | String(150) | Nullable | |
| `organization_id` | Integer | FK → `organizations.id`, nullable, `ON DELETE SET NULL` | The organization they belong to |
| `status` | String(20) | Not null, default `lead` | `lead`, `qualified` or `customer` |
| `created_at` | DateTime | Not null | |
| `updated_at` | DateTime | Not null | |

A lead is a contact with the `lead` status; there's no separate list of leads.

### 3.3 `deals`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | Integer | PK, auto-increment | |
| `name` | String(250) | Not null | Deal title |
| `organization_id` | Integer | FK → `organizations.id`, nullable, `ON DELETE SET NULL` | |
| `contact_id` | Integer | FK → `contacts.id`, nullable, `ON DELETE SET NULL` | Main contact |
| `stage` | String(30) | Not null, default `New` | `New`, `Qualified`, `Proposal`, `Negotiation`, `Won` or `Lost` |
| `value` | Float | Not null, default `0`, `≥ 0` | Value in US dollars |
| `probability` | Integer | Not null, `0`–`100` | Probability of close, in percent |
| `close_date` | Date | Nullable | Expected close date, or the actual close date once `Won`/`Lost` |
| `position` | Integer | Not null, default `0` | Zero-based order within its stage column |
| `created_at` | DateTime | Not null | |
| `updated_at` | DateTime | Not null | |

### 3.4 `activities`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | Integer | PK, auto-increment | |
| `type` | String(30) | Not null | `note`, `call`, `email` (logged by the user) or `stage_change` (automatic) |
| `description` | Text | Not null | Details, or `Moved from X to Y` |
| `occurred_at` | DateTime | Not null | When it happened (UTC); defaults to now |
| `contact_id` | Integer | FK → `contacts.id`, nullable | Linked contact |
| `deal_id` | Integer | FK → `deals.id`, nullable | Linked deal |
| `follow_up_date` | Date | Nullable | Optional follow-up due date |
| `follow_up_done` | Boolean | Not null, default `false` | Whether the follow-up is done |
| `created_at` | DateTime | Not null | |
| `updated_at` | DateTime | Not null | |

Every activity is linked to a contact, a deal, or both.

---

## 4. Business Rules

1. **Stage probabilities**
   - Each stage has a usual probability of close: `New` 10%, `Qualified` 25%, `Proposal` 50%, `Negotiation` 75%, `Won` 100%, `Lost` 0%.
   - A new deal without a probability takes its stage's probability.
   - When a deal changes stage — from its edit form, its detail page or the pipeline — it takes the new stage's probability. The edit form fills in the new stage's probability as soon as the stage is picked, and a probability given in the same save as the stage change is kept.
   - A probability set by hand without changing the stage is kept until the stage changes.
2. **Closing a deal**: when a deal moves to `Won` or `Lost` and its close date is empty or in the future, the close date becomes today. A close date in the past is kept, and so is a close date given in the same save. The edit form does the same when `Won` or `Lost` is picked.
3. **Automatic stage-change entries**
   - Whenever a deal moves from one stage to another, the backend adds an activity in the same transaction: type `stage_change`, linked to the deal and to the deal's main contact (if any), with the description `Moved from {old stage} to {new stage}` and the current time.
   - The entry appears in the deal's timeline, the contact's timeline and the Dashboard's Recent activity.
   - Stage-change entries can't be edited (the API returns `400`), but they can be deleted.
4. **Logged activities**: the user can log, edit and delete notes, calls and emails, each linked to a contact or deal, with an optional follow-up date. An activity can't be created or edited as `stage_change`, and can't be left linked to neither a contact nor a deal (`422`). Times sent with a time zone are converted to UTC.
5. **Open pipeline and expected revenue**
   - **Open deals** are deals in `New`, `Qualified`, `Proposal` or `Negotiation`.
   - A deal's **expected revenue** is `value × probability / 100`.
   - The **open pipeline** is the total value of open deals; the **expected revenue** is the total expected revenue of open deals.
6. **Late deals**: a deal is **overdue** when it is still open and its close date is before today. Overdue deals carry a Raspberry `Overdue` badge in the Deals table, on detail pages and on pipeline cards.
7. **Follow-ups**
   - An activity with a follow-up date that isn't done is a follow-up task on the Dashboard until it's marked done.
   - Each follow-up is **overdue** (before today), **due soon** (today to two days from today) or **upcoming** (later).
   - A follow-up can be marked done from the Dashboard or from its record's timeline, where it can also be marked not done again.
8. **Pipeline order**: a new deal goes to the end of its stage's column. Dragging a card to a position — in its own column or another — saves that exact position and renumbers both columns. Changing a deal's stage from a form puts it at the end of the new column. Deleting a deal closes the gap in its column.
9. **Deleting asks first** and says what will happen to linked records:
   - **Organization**: its contacts and deals are kept but no longer linked to it. The dialog gives the counts.
   - **Contact**: its deals are kept without a main contact; activities linked only to the contact are deleted, and activities also linked to a deal are kept on the deal. The dialog gives both counts.
   - **Deal**: activities linked only to the deal are deleted, and activities also linked to a contact are kept on the contact. The dialog gives both counts.
   - **Activity**: the activity is removed.
10. **Validation**: names can't be blank; organization websites must be `http://` or `https://` URLs (the frontend also only renders such URLs as links); deal values can't be negative; probabilities are whole numbers from 0 to 100 and can't be left empty in the form; links to a missing organization, contact or deal return `404`.
11. **Sample data** (seeded into an empty database at startup, and restored by `npm run seed`):
    - 6 organizations across Logistics, Manufacturing, Healthcare, Retail, Clean Energy and Field Services.
    - 12 contacts: 4 leads, 4 qualified and 4 customers.
    - 18 deals across every stage (3 New, 3 Qualified, 3 Proposal, 2 Negotiation, 5 Won, 2 Lost), including deals won and lost over the past months, deals expected to close in the months ahead, and a few running late.
    - 22 activities (notes, calls, emails and stage changes), with follow-ups both overdue and due soon.
    - Dates are relative to the day the data is seeded, so the screens always look current.

---

## 5. API (`/api`)

All endpoints take and return JSON. Validation errors return `422`; missing records return `404`. List endpoints accept `search`, `sort_by` and `sort_dir` (`asc`/`desc`).

- **Health**: `GET /api/health` → `{ "status": "ok" }`
- **Dashboard**: `GET /api/dashboard` returns:
  - `kpis`: `open_pipeline_value`, `open_expected_revenue`, `open_deals_count`, `won_deals_count`, `won_revenue_total`, `won_this_month_revenue`, `won_this_month_count`, `average_won_value`, `overdue_deals_count`.
  - `funnel`: one entry per stage from `New` to `Won` (Lost is left out) with `default_probability`, `current_count`/`current_value` (deals in that stage), `cumulative_count`/`cumulative_value` (deals in that stage or further along) and `conversion_pct` (cumulative value as a share of the value of all deals from `New` to `Won`).
  - `monthly_series`: the last six calendar months, including this one. Each deal counts in the month of its close date (or of its creation, if it has none): `won_revenue` and `won_count` for won deals, `lost_count` for lost deals, `open_count` for open deals, and `expected_revenue` = won value plus the expected revenue of open deals.
  - `recent_activities`: the 12 latest activities, newest first, with contact and deal names.
  - `follow_ups`: follow-ups not done, earliest first, each with `due_status` (`overdue`, `due_soon` or `upcoming`).
- **Organizations**:
  - `GET /api/organizations` — with contact and deal counts; search covers name, industry, website and notes.
  - `POST /api/organizations`
  - `GET /api/organizations/{id}` — with its contacts and deals.
  - `PUT /api/organizations/{id}`
  - `DELETE /api/organizations/{id}` — returns `unlinked_contacts` and `unlinked_deals`.
- **Contacts**:
  - `GET /api/contacts` — also accepts `status`; search covers name, email, phone, job title and organization name. Each contact carries `activities_count` and `sole_activities_count` (activities linked only to it).
  - `POST /api/contacts`
  - `GET /api/contacts/{id}` — with its organization, deals and timeline (newest first).
  - `PUT /api/contacts/{id}`
  - `DELETE /api/contacts/{id}` — returns `unlinked_deals`, `deleted_activities` and `unlinked_activities`.
- **Deals**:
  - `GET /api/deals` — also accepts `stage`; search covers deal name, organization name, contact name and stage. Each deal carries `organization_name`, `contact_name`, `expected_revenue`, `is_overdue`, `position`, `activities_count` and `sole_activities_count`. Default order is by position.
  - `POST /api/deals` — places the deal at the end of its stage and applies the stage's probability if none is given.
  - `GET /api/deals/{id}` — with its organization, main contact and timeline (newest first).
  - `PUT /api/deals/{id}` — updates the fields sent, applying the stage-change, closing and probability rules above.
  - `PATCH /api/deals/{id}/move` — body `{ stage, position }`; reorders within or across columns, applying the stage-change, closing and probability rules when the stage changes.
  - `DELETE /api/deals/{id}` — returns `deleted_activities` and `unlinked_activities`.
- **Activities**:
  - `POST /api/activities`
  - `PUT /api/activities/{id}` — also used to mark a follow-up done.
  - `DELETE /api/activities/{id}`

---

## 6. Screens

The frontend talks only to the backend's JSON API. Every table has a search box that filters the rows in the browser, column headings that sort when clicked, a button to add a record, and Edit and Delete on each row. Adding and editing happen in a dialog. Every failed action shows an error message on the page without losing what's on screen. All screens, charts, tooltips, dialogs, messages and empty states follow the active color mode.

- **App shell**: a rounded surface top bar (`#FFFFFF` in light mode, `#000000` in dark mode) floating on the page background, with:
  - Left: the **Accountable** wordmark (Instrument Sans bold with a Sea Green mark) and the Instrument Serif italic tagline *Calm daily sales ledger*.
  - Center: pill navigation on the mode's track surface (`#F0F4F5` in light mode, a dark track in dark mode) with a surface pill for the active section: `Dashboard`, `Organizations`, `Contacts`, `Deals`, `Pipeline`.
  - Right: a theme toggle button (icon and short label: `Dark` in light mode, `Light` in dark mode) beside the Sea Green `+ New deal` button. Light mode is the default; toggling switches immediately between light and dark modes across every page and saves the choice in browser `localStorage`, applied before first paint on load or reload without flashing light mode and unaffected by `npm run seed`. `+ New deal` opens the new deal dialog from any page, and the page in view refreshes after it saves.
  - Unknown addresses go to the Dashboard.
- **Dashboard (`/`)**, the landing page:
  - Header with the title and today's date.
  - **Hero band** (two columns):
    - Left: four KPI cards, each with a color swatch and a `JetBrains Mono` figure — `Open pipeline` (with the number of open deals and how many are overdue), `Expected revenue` (weighted by close probability), `Won revenue` (with the amount closed this month) and `Deals won` (all won, with the average won value).
    - Right: the **Sales funnel**, a tapered diagram of flat-colored trapezoids from `New` to `Won` (Sea Green, Marigold, Coral, Cerulean, and Midnight in light mode or Sea Mist in dark mode). Each band shows the cumulative value and percentage; the left label gives the stage, deal count and usual probability; the right label gives the value currently in the stage. A footer sums up the open pipeline and won revenue.
  - **Charts row** (7:5):
    - Line chart **Revenue won by month**: won revenue (Sea Green, solid) against expected revenue (Cerulean, dashed) over the last six months.
    - Grouped bar chart **Deals won by month**: won (Sea Green), open (Marigold) and lost (Coral) deal counts per month.
  - **Bottom row** (two columns):
    - **Follow-ups**: a checklist of open follow-ups with counts of overdue and upcoming. Each shows its description, links to its contact and deal, and a due badge (Raspberry for overdue, Marigold tint for due soon, Cerulean tint for upcoming). Ticking the box marks it done. With none open it reads *All caught up*.
    - **Recent activity**: the 7 latest notes, calls, emails and stage changes, each with a type badge, links to its deal and contact, and the time.
- **Organizations (`/organizations`)**:
  - Table: Name (links to the detail page), Industry, Website (a link only when it's a safe `http(s)` URL), Contacts count, Deals count, row actions. Search covers name, industry, website and notes.
  - Detail (`/organizations/:id`): account details, its contacts and its deals (with stage and overdue badges), and Edit and Delete.
- **Contacts (`/contacts`)**:
  - Status filter pills (`All`, `Lead`, `Qualified`, `Customer`) beside the search box.
  - Table: Name (links to the detail page), Status badge, Job title, Organization (links to it), Email, Phone, row actions.
  - Detail (`/contacts/:id`): contact details with their organization, their deals, the activity log form and the timeline, and Edit and Delete.
- **Deals (`/deals`)**:
  - Table: Deal (links to the detail page), Organization, Main contact, Stage badge, Value (`$`), Probability (`%`), Close date (with the `Overdue` badge when late), row actions.
  - Dialog fields: Deal name, Organization, Main contact, Stage, Value (`$` USD), Probability (%), Expected close date.
  - Detail (`/deals/:id`): the title with stage and overdue badges, Edit and Delete, a **Deal summary** with a quick stage select and a quick value and probability form, the deal's details, the activity log form and the timeline (including the automatic `Moved from X to Y` entries).
- **Timeline** (on contact and deal pages):
  - The log form: Type (Note, Call, Email), Follow-up date and Activity details, with `+ Log activity`.
  - Entries newest first, each with its type badge, time, links to the other linked record, its follow-up date and an `Overdue` badge when late. A follow-up has a checkbox to mark it done or not done, and shows `Done` once done. Logged entries can be edited (description and follow-up date) and deleted; stage-change entries can only be deleted.
- **Pipeline (`/pipeline`)**:
  - Header with summary chips for the board's **Open pipeline** and **Expected revenue**.
  - Six columns (`#E7EEF0` in light mode, dark-tinted columns in dark mode): `New`, `Qualified`, `Proposal`, `Negotiation`, `Won`, `Lost`. Each header has a solid stage pill, the deal count, the column's total value and expected revenue, and a `+` button that opens the new deal dialog at that stage. An empty column reads *Drop a deal here*.
  - Surface cards (`#FFFFFF` in light mode, `#000000` in dark mode) show the deal name (links to the detail page), organization, value, probability (or `Won`) and close date, with the `Overdue` badge when late.
  - Dragging a card to another column, or higher or lower in its own, moves it to where it was dropped — including after the last card — and the board and column figures update at once, before the save finishes. A failed move puts the cards back where they were and shows an error.

---

## 7. Brand & Visual Design

Follows the [brand guidelines](../.agents/skills/brand/SKILL.md), which take priority over general design guidance. The approved direction is **Editorial Calm with Tapered Funnel Diagram** — see [mockup-4-editorial-funnel.html](mockups/mockup-4-editorial-funnel.html) and [mockup-4-editorial-funnel.png](mockups/mockup-4-editorial-funnel.png).

### 7.1 Typography (bundled with the app)
- **Headings & body**: `Instrument Sans` (400, 500, 600, 700).
- **Accent (tagline, empty-state lines)**: `Instrument Serif` italic.
- **Numbers, money and identifiers**: `JetBrains Mono` with tabular figures, so tables, KPIs and pipeline totals line up.

### 7.2 Colors & Modes

All colors are defined once as central tokens in `frontend/src/theme.css` and reused across CSS, SVG diagrams, charts, badges, dialogs and messages, with no scattered color overrides.

#### Light mode (default)
Matches the approved light-mode appearance, apart from the theme toggle in the top bar:
- **Page background**: `#F0F4F5`.
- **Panels and cards**: `#FFFFFF`, rounded (12–20px), with **no outlines or borders**; separation comes from the background and whitespace (with `#F7FAFB` soft inner surfaces).
- **Pipeline columns**: `#E7EEF0`.
- **Ink**: Midnight `#073B4C`, with muted variants for secondary labels.
- **Accents**:
  - **Sea Green** `#06D6A0` — primary actions (Midnight text on fills; a darker green for small text on white).
  - **Marigold** `#FFC145` — secondary (Midnight text on fills; a darker gold for small text on white).
  - **Coral** `#F78C6B` — tertiary (Midnight text on fills; a darker coral for small text on white).
  - **Cerulean** `#118AB2` — information (white text on fills).
  - **Raspberry** `#EF476F` — overdue deals, overdue follow-ups and delete confirmations (white text on fills).
- **Won stage**: Midnight `#073B4C` fill with white text.

#### Dark mode
Follows the [brand guidelines](../.agents/skills/brand/SKILL.md) dark-mode tokens:
- **Page background**: `#04232E`.
- **Panels and cards**: `#000000`, rounded (12–20px), with **no outlines or borders**; separation comes from the `#04232E` background, whitespace, and distinct dark inner surfaces for nested rows, inputs, dialogs and chart tooltips.
- **Pipeline columns**: dark-tinted columns distinct from both `#04232E` and `#000000` deal cards.
- **Ink**: Sea Mist `#CDD8DB`, with dark-mode muted and subtle variants.
- **Contrast**: normal text in dark mode meets WCAG AA (`>= 4.5:1`) on its background, with lightened small-text and tinted-badge accent tokens on dark surfaces alongside the fill-text rules (Sea Green, Marigold and Coral use dark ink on fills; Cerulean and Raspberry use white text on fills, or high-contrast dark-mode fills if needed for readability).
- **Won stage**: Sea Mist `#CDD8DB` fill with dark ink (`#04232E`) across the Sales funnel band, `Won` badges and the Pipeline `Won` column header pill so it stays clearly readable against `#000000` and dark columns.
- **Charts, dialogs and messages**: charts (grid lines, axis ticks, dot strokes, legends and tooltips), modals, error banners, form errors, empty states and native controls (`color-scheme`) follow the active mode tokens.
- **Chart series order** (both modes): Sea Green, Marigold, Coral, Cerulean, Raspberry.

### 7.3 Rules
- No single-edge borders on panels and no line across the top of the page.
- No gradient fills.
- Plain business English: short labels, no jargon, no exclamation marks.
- Every amount is US dollars with `$`, e.g. `$24,500`.
- Light mode is the default; the chosen mode persists in browser `localStorage` only (never auto-detected from the OS/device setting).
