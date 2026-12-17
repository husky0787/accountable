# Accountable — Project Status

The **Accountable Sales CRM** (MVP, quality harness, and light/dark themes) is implemented and verified end-to-end across backend unit tests, frontend unit tests, Playwright E2E tests, and real-browser walkthroughs.

## How to Run, Seed, and Test

Run all commands from the repository root (works on Mac, Linux, and Windows):

- **Start the app (backend + frontend together)**:

  ```bash
  npm run dev
  ```

  Opens the frontend at `http://127.0.0.1:5173` and the FastAPI backend at `http://127.0.0.1:8000`. When the local SQLite database (`backend/accountable.db`) is new or empty, sample data is seeded automatically on startup.

- **Reset the database to sample data**:

  ```bash
  npm run seed
  ```

  Clears all tables and restores the initial sample dataset (6 organizations, 12 contacts, 18 deals across all 6 stages, and 22 activities with upcoming and overdue follow-ups).

- **Run all tests (backend `pytest` + frontend `vitest` + Playwright E2E, with >=80% unit coverage)**:

  ```bash
  npm test
  ```

  Uses isolated temporary SQLite databases so your live data in `backend/accountable.db` is never modified, and starts its own backend/frontend servers automatically.

- **Run full harness checks (gitleaks, format, lint & complexity <= 15, typecheck, and `npm test`)**:
  ```bash
  npm run check
  ```
  Use `npm run check:quick` to run all checks except Playwright E2E tests, and `npm run format` to format backend (`ruff format`) and frontend (`prettier`) files.

## Completed Work

- **Specification & Design**: [spec.md](spec.md), the MVP's [intent.md](changes/mvp/intent.md) and [plan.md](changes/mvp/plan.md), and approved **Editorial Calm** mockups in `docs/mockups/` ([mockup-4-editorial-funnel.html](mockups/mockup-4-editorial-funnel.html)).
- **Backend (`backend/`)**: FastAPI + SQLAlchemy Core (zero raw SQL) with local SQLite (`backend/db.py`, `backend/seed.py`, `backend/main.py`) and domain modules under `backend/crm/` (`organizations`, `contacts`, `deals`, `activities`, `dashboard`).
- **Frontend (`frontend/`)**: React + TypeScript + Vite with offline bundled fonts (`Instrument Sans`, `Instrument Serif`, `JetBrains Mono`), Editorial Calm light theme (`frontend/src/theme.css`), shared primitives (`Layout`, `DataTable`, `Modal`, `Badges`, `Timeline`), and feature modules (`dashboard` with tapered SVG Sales Funnel + Recharts line/bar charts, `organizations`, `contacts`, `deals`, and `@dnd-kit` 6-column `pipeline`).
- **Code Review & Hardening (`docs/REVIEW.md`)**:
  - Reviewed `mvp` against `main` / `origin/main` across Bugs, Security, and `SPEC.md`/`plan.md` compliance, and resolved all 10 Important findings and 4 functional Nits:
    - **Test Isolation & Tooling**: Prioritized `ACCOUNTABLE_DB_PATH` over `DATABASE_URL` in `backend/db.py`, cleared `DATABASE_URL` in `scripts/test.mjs` and `playwright.config.ts`, deferred engine creation to FastAPI lifespan in `backend/main.py`, made `reset_and_seed` atomic in a single transaction, and added cross-platform macOS/Linux browser fallback in `playwright.config.ts`.
    - **Security & Validation**: Enforced `http://` / `https://` URL validation on Organization `website` (backend + frontend `isSafeHttpUrl`), restricted `POST`/`PUT /api/activities` to manual types (`note`, `call`, `email`) with required `contact_id` or `deal_id`, blocked editing automatic `stage_change` entries, and normalized timezone-aware `occurred_at` timestamps to UTC.
    - **UX, Metrics & Spec Alignment**: Added inline error handling across all delete/quick-update/timeline actions and a non-destructive Dashboard action error banner; updated `close_date` to today when closing future-dated deals as `Won`/`Lost` and aligned the `Deals won` KPI subtitle (`All won`); wired `refreshKey` to Organizations and detail pages after global `+ New deal`; validated empty Probability in `DealModal`; added inline quick value & probability edit on `DealDetailPage`; displayed exact deleted vs. unlinked activity counts in Contact/Deal delete dialogs; included `notes` in Organizations table search; and supported dropping cards after the last card of full Pipeline columns.
- **Verification**:
  - `backend/tests/`: 6 `pytest` suites (12 tests passing).
  - `frontend/src/`: 8 `vitest` test files (14 tests passing).
  - `e2e/`: 6 Playwright E2E specs (6 tests passing, zero console/page errors).
  - Real-browser walkthrough and Playwright visual comparison against [mockup-4-editorial-funnel.html](mockups/mockup-4-editorial-funnel.html) completed; Dashboard (KPI swatches, tapered funnel guide lines, top-right chart legends, compact horizontal Recent Activity) and Pipeline (`#E7EEF0` columns, solid colored stage pills, white cards, inline summary chips, concise overdue card dates) aligned to match the chosen mockup.
- **Docs reorganized for future changes (branch `harness`)**: docs only, no code changed.
  - Moved the MVP's `intent.md` and `plan.md` into [docs/changes/mvp/](changes/mvp/) (relative links in the plan fixed).
  - Renamed `docs/SPEC.md` to [docs/spec.md](spec.md) and rewrote it to describe the whole product as it stands today, with the problem statement brought in from the intent and nothing pointing to the intent as the authority. It now records current behavior such as closing dates set on Won/Lost, activity validation, follow-up due-soon status, delete counts and exact sample data.
  - [AGENTS.md](../AGENTS.md): `docs/spec.md` is read first; each change has a folder `docs/changes/<branch name>/` with its `intent.md` and `plan.md`, and only the current change's folder is read.
  - [REVIEW.md](REVIEW.md): added a line to flag code that `spec.md` doesn't describe.
- **Enforced checks & quality harness (`harness` branch)**:
  - Added `npm run check`, `npm run check:quick`, and `npm run format` (`scripts/check.mjs`, `scripts/format.mjs`, `scripts/runner.mjs`), enforcing:
    - Secret scanning across git history and working tree via `gitleaks` (`.gitleaks.toml`, allowing git-ignored `.env` while failing if `.env` is tracked or committed).
    - Backend `ruff format`, `ruff check` (including `C901` max complexity 15), and `ty check`.
    - Frontend `prettier`, `eslint` (recommended JS, TypeScript, React Hooks, `jsx-a11y`, and `complexity` max 15), and `tsc -b`.
    - `pytest --cov` (12 tests, ~90% coverage) and `vitest run --coverage` (14 suites / 30 tests, >= 80% coverage across statements, branches, functions, and lines), plus Playwright E2E tests (`npm test`).
- **Feedback hooks (`harness` branch)**:
  - Added `lefthook` pre-commit hook ([lefthook.yml](../lefthook.yml), installed automatically via `npm install` / `prepare`) to format staged frontend/backend files and run `eslint`, `ruff check`, `tsc`, `ty check`, and staged `gitleaks` without running tests.
  - Added Antigravity coding agent hooks in [.agents/hooks.json](../.agents/hooks.json) backed by [scripts/agent-hooks.mjs](../scripts/agent-hooks.mjs): `PreToolUse` (`scripts/agent-guard-env.mjs`) blocks edits and shell commands targeting `.env`, and `Stop` (`scripts/agent-check-on-stop.mjs`) runs `npm run check:quick` on turn completion and blocks at most once per turn on failure.
- **CI workflow (`harness` branch)**:
  - Added [.github/workflows/ci.yml](../.github/workflows/ci.yml) with a single `check` job running on every push to any branch (`ubuntu-latest`): runs `gitleaks` first across git history and working tree before installing Node 24 (`actions/setup-node@v7.2.0`) and latest `uv` (`astral-sh/setup-uv@v10.4.2`), then runs checks (originally `npm run check` with Playwright report upload; updated on `subagents` to `npm run check:quick`).
  - Updated [backend/tests/conftest.py](../backend/tests/conftest.py) (`pytest_configure`) so the parent directory of `--basetemp=.pytest_cache/tmp` is created before test setup on fresh checkouts.
  - Updated [e2e/activities-and-persistence.spec.ts](../e2e/activities-and-persistence.spec.ts) to wait for the `Deals` heading and Deal detail heading after SPA navigation clicks so Playwright doesn't match outgoing links mid-transition.
- **Harness improvement loop (`harness` branch)**:
  - Added [docs/IMPROVE.md](IMPROVE.md) and linked it from [AGENTS.md](../AGENTS.md) so the harness is reviewed and updated at Deploy after review fixes and before merging.
- **Dark mode (`dark-mode` branch)**:
  - Added synchronous pre-paint initialization in [frontend/index.html](../frontend/index.html) and centralized theme state/persistence (`accountable-theme` in `localStorage`, ignoring `prefers-color-scheme`) in [frontend/src/theme.ts](../frontend/src/theme.ts), with Vitest isolation in [frontend/src/test/setup.ts](../frontend/src/test/setup.ts).
  - Extracted remaining hardcoded light-mode colors into `:root` tokens and defined `:root[data-theme="dark"]` in [frontend/src/theme.css](../frontend/src/theme.css) (`#04232E` background, `#000000` panels/cards, `#CDD8DB` Sea Mist primary ink, dark-tinted Pipeline columns, Sea Mist `Won` tokens, lightened text accents, high-contrast solid fills, `color-scheme: dark`, and WCAG AA `>= 4.5:1` text contrast), removing unused `STAGE_COLORS` from [frontend/src/format.ts](../frontend/src/format.ts).
  - Added the `Dark` / `Light` toggle button beside `+ New deal` in [Layout.tsx](../frontend/src/components/Layout.tsx) and wired central CSS tokens across [Badges.tsx](../frontend/src/components/Badges.tsx), [SalesFunnel.tsx](../frontend/src/features/dashboard/SalesFunnel.tsx), [DashboardCharts.tsx](../frontend/src/features/dashboard/DashboardCharts.tsx), [PipelinePage.tsx](../frontend/src/features/pipeline/PipelinePage.tsx), [OrganizationsPage.tsx](../frontend/src/features/organizations/OrganizationsPage.tsx), and [OrganizationDetailPage.tsx](../frontend/src/features/organizations/OrganizationDetailPage.tsx).
  - Added and updated tests across [theme.test.ts](../frontend/src/theme.test.ts), [App.test.tsx](../frontend/src/App.test.tsx), [Badges.test.tsx](../frontend/src/components/Badges.test.tsx), [SalesFunnel.test.tsx](../frontend/src/features/dashboard/SalesFunnel.test.tsx), [PipelinePage.test.tsx](../frontend/src/features/pipeline/PipelinePage.test.tsx), and [e2e/theme.spec.ts](../e2e/theme.spec.ts), and captured seeded screenshots (`dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png`) in [docs/changes/dark-mode/](changes/dark-mode/).
  - **Verification**: 6 `pytest` suites (12 tests passing, ~90% coverage), 16 `vitest` test files (42 tests passing, ~93.5% coverage), and 7 Playwright E2E specs (7 tests passing, zero console/page errors) pass under `npm run check`.
- **Project subagents & quicker CI (branch `subagents`)**:
  - Added [.agents/agents/reviewer.md](../.agents/agents/reviewer.md) (`model: flash`, `subagent: true`, `mainAgent: false`, `commandExecutionPolicy: sandbox`): strictly read-only code and spec reviewer checking branch/commit changes against [REVIEW.md](REVIEW.md), [STANDARDS.md](STANDARDS.md), and [spec.md](spec.md), reporting findings by severity (`Important` and at most five `Nits`).
  - Enforced read-only command execution on `reviewer` with [.agents/reviewer-hooks.json](../.agents/reviewer-hooks.json) and [scripts/agent-guard-readonly.mjs](../scripts/agent-guard-readonly.mjs) (`readonlyCommandGuardReply` in [scripts/agent-hooks.mjs](../scripts/agent-hooks.mjs), covered by [scripts/agent-hooks.test.mjs](../scripts/agent-hooks.test.mjs)), permitting inspection commands such as `git diff`, `git log`, `git show`, `git grep`, `grep`, `rg`, and read-only PowerShell queries while blocking mutating commands, redirections, and subshells.
  - Added [.agents/agents/ui-check.md](../.agents/agents/ui-check.md) (`model: flash`, `subagent: true`, `mainAgent: false`): read-only UI and brand checker using the Playwright MCP server (`playwright` in [.agents/mcp_config.json](../.agents/mcp_config.json)) to inspect pages in light and dark modes against the `brand` skill and [spec.md](spec.md), saving screenshots strictly under `.playwright-mcp/`.
  - Updated [.github/workflows/ci.yml](../.github/workflows/ci.yml) to run `npm run check:quick` instead of `npm run check` and removed the `Upload Playwright report` step so CI leaves out Playwright end-to-end tests (run locally via `npm test` or `npm run check`).
