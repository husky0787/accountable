# Plan: dark mode

## Files that change

- `frontend/index.html`
  - Add a synchronous pre-paint inline `<script>` inside `<head>` that reads the stored theme (`accountable-theme`) from `localStorage` inside a `try/catch`, applies `data-theme="dark"` (or `"light"` by default) and `style.colorScheme` on `document.documentElement` before first paint, and never inspects `prefers-color-scheme`.
- `frontend/src/theme.ts` *(new)*
  - Centralize `ThemeMode` (`'light' | 'dark'`), `THEME_STORAGE_KEY`, `readStoredTheme()`, `applyTheme()`, and a small `useTheme()` hook that synchronizes React state, `document.documentElement.dataset.theme`, `document.documentElement.style.colorScheme`, and `localStorage`.
- `frontend/src/theme.css`
  - Set `html` background/ink to `var(--bg)` / `var(--ink)` and `color-scheme: light` on `:root` so root overscroll and pre-paint surfaces match the active mode.
  - Extract remaining hardcoded light-mode values (`#e2ecee`, `#e7eef0`, `rgba(255, 255, 255, 0.55)`, `#fff9fa`, `rgba(7, 59, 76, 0.36)`, `#ffffff` on solid buttons/badges/pills, chart grid lines, funnel guides, and tooltip shadows) into central semantic tokens on `:root` while keeping light mode visually unchanged.
  - Add `:root[data-theme="dark"]` with `color-scheme: dark`, `#04232e` page background, `#000000` panels/cards, `#cdd8db` (Sea Mist) primary ink, dark-tinted inner surfaces (`--surface-soft`, `--surface-hover`, `--nav-track`, `--pipeline-col-bg`, `--pipeline-empty-bg`, `--surface-overdue`, `--backdrop`), lightened small-text/tinted-badge accent tokens (`--sea-green-text`, `--marigold-text`, `--coral-text`, `--cerulean-text`, `--raspberry-text`), high-contrast dark-mode solid fills (`--cerulean-solid`, `--raspberry-solid`) and `--ink-on-accent` (`#04232e`), `--pill-active-bg` / `--pill-active-text`, and `--won-bg: #cdd8db` / `--won-text: #04232e` so every normal-text surface meets WCAG AA (`>= 4.5:1`).
  - Add `.topbar-actions` (plus `.theme-toggle` and `.external-link` styles, and `.badge-won` / updated `.badge-midnight`) so the toggle button sits cleanly beside `+ New deal` on the right side of the top bar.
- `frontend/src/components/Layout.tsx`
  - Use `useTheme()` and render the theme toggle button beside the `New deal` button inside `.topbar-actions` on the right side of `.topbar`, showing a `lucide-react` `Moon` icon and `Dark` label in light mode, and a `Sun` icon and `Light` label in dark mode.
- `frontend/src/components/Badges.tsx`
  - Update `StageBadge` for `Won` to use `.badge-won` (backed by `--won-bg` and `--won-text` in `theme.css`) instead of light-only Midnight styling.
- `frontend/src/features/dashboard/SalesFunnel.tsx`
  - Replace hardcoded hex colors in `STAGE_STYLE`, connector guide lines (`#D5E2E6`), and SVG text fills (`#073B4C`, `#6E8C96`) with CSS variables from `theme.css` (`--sea-green`, `--marigold`, `--coral`, `--cerulean-solid`, `--won-bg`, `--won-text`, `--ink-on-accent`, `--funnel-guide`, `--ink`, `--ink-subtle`).
- `frontend/src/features/dashboard/DashboardCharts.tsx`
  - Replace hardcoded chart hex/rgba colors (`#EDF2F4`, `#6E8C96`, `#FFFFFF`, `rgba(7, 59, 76, 0.12)`, `#06D6A0`, `#118AB2`, `#FFC145`, `#F78C6B`) with CSS variables from `theme.css` (`--chart-grid`, `var(--ink-subtle)`, `var(--surface)`, `var(--ink)`, `var(--ink-muted)`, `var(--shadow-tooltip)`, `var(--sea-green)`, `var(--cerulean)`, `var(--marigold)`, `var(--coral)`), and set `itemStyle` and `labelStyle` on Recharts `<Tooltip>` so tooltip text follows the active mode.
- `frontend/src/features/pipeline/PipelinePage.tsx`
  - Replace hardcoded `#FFFFFF` and `var(--ink)` text values in `STAGE_PILL_STYLE` with central CSS tokens (`--ink-on-accent`, `--cerulean-solid` / `--on-cerulean-solid`, `--won-bg` / `--won-text`).
- `frontend/src/features/organizations/OrganizationsPage.tsx` and `frontend/src/features/organizations/OrganizationDetailPage.tsx`
  - Replace `style={{ color: 'var(--cerulean)' }}` on external website links with `var(--cerulean-text)` (or `.external-link`) so link text meets WCAG AA contrast on dark panels and rows.
- `frontend/src/format.ts`
  - Remove the unused `STAGE_COLORS` hex map so all colors live exclusively in `frontend/src/theme.css`.
- `frontend/src/test/setup.ts`
  - Reset `localStorage`, `document.documentElement.dataset.theme`, and `document.documentElement.style.colorScheme` in `afterEach` to prevent state leakage between Vitest tests.
- `frontend/src/theme.test.ts` *(new)*, `frontend/src/App.test.tsx`, `frontend/src/components/Badges.test.tsx` *(new)*, `frontend/src/features/dashboard/SalesFunnel.test.tsx`, and `frontend/src/features/pipeline/PipelinePage.test.tsx`
  - Add unit tests for theme persistence/pre-paint defaults, the top-bar toggle across routes, and token-based styling on badges, the sales funnel, and pipeline pills.
- `e2e/theme.spec.ts` *(new)*
  - Add an end-to-end Playwright test covering default light mode, toggling to dark mode across sections and dialogs, persistence across reload without flash, computed dark-mode colors and `Won` contrast, and toggling back to light mode.
- `docs/changes/dark-mode/` screenshots *(new)*
  - Save `dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, and `pipeline-dark.png` captured from the seeded app.
- `docs/STATUS.md`
  - Record completion of the dark mode change and updated verification counts once all checks pass.

## Order of work

### Phase 1: Theme state, pre-paint script, and test isolation

1. Add the pre-paint `<script>` to `frontend/index.html` so `localStorage` (`accountable-theme`) sets `data-theme="dark"` only when explicitly saved as `'dark'` and defaults to `'light'` before first paint.
2. Create `frontend/src/theme.ts` with `readStoredTheme`, `applyTheme`, and `useTheme`.
3. Update `frontend/src/test/setup.ts` to clear `localStorage` and reset `document.documentElement` theme state after each Vitest test.

### Phase 2: Central CSS tokens and dark-mode palette

1. Refactor `frontend/src/theme.css` `:root` to move every remaining hardcoded color (hover states, Pipeline columns, empty dropzone, overdue card tint, modal backdrop, solid pill/badge text, chart grid, funnel guide, tooltip shadow) into semantic tokens without altering light mode.
2. Define `:root[data-theme="dark"]` in `frontend/src/theme.css` with `#04232E` background, `#000000` panels/cards, `#CDD8DB` Sea Mist primary ink, dark-tinted Pipeline columns and inner surfaces, `color-scheme: dark`, Sea Mist `Won` tokens (`#CDD8DB` fill with `#04232E` ink), and lightened accent/solid tokens verified for `>= 4.5:1` WCAG AA contrast.
3. Add `.topbar-actions`, `.external-link`, and `.badge-won` rules in `frontend/src/theme.css`, and delete unused `STAGE_COLORS` from `frontend/src/format.ts`.

### Phase 3: Top-bar toggle and component token wiring

1. Update `frontend/src/components/Layout.tsx` to display the `Dark` / `Light` toggle button (`Moon` / `Sun` icon + label) beside `New deal` on the right side of the top bar while keeping `New deal`'s accessible name unchanged.
2. Update `frontend/src/components/Badges.tsx`, `frontend/src/features/dashboard/SalesFunnel.tsx`, `frontend/src/features/dashboard/DashboardCharts.tsx`, `frontend/src/features/pipeline/PipelinePage.tsx`, `frontend/src/features/organizations/OrganizationsPage.tsx`, and `frontend/src/features/organizations/OrganizationDetailPage.tsx` so all badges, SVG shapes/labels, Recharts lines/bars/axes/tooltips, Pipeline stage pills, and external links consume central tokens from `theme.css`.

### Phase 4: Tests, full check, screenshots, and status

1. Write and update Vitest unit tests (`theme.test.ts`, `App.test.tsx`, `Badges.test.tsx`, `SalesFunnel.test.tsx`, `PipelinePage.test.tsx`) and verify coverage stays `>= 80%`.
2. Write `e2e/theme.spec.ts` to test toggling, cross-page/modal rendering, `localStorage` persistence across reload, and computed theme colors.
3. Run `npm run format` and `npm run check` (gitleaks, ruff, ty, prettier, eslint, tsc, pytest, vitest, Playwright E2E) and confirm all pass cleanly.
4. Capture seeded screenshots (`dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png`) into `docs/changes/dark-mode/`, inspect both modes visually, and update `docs/STATUS.md`.

## Risks

- **Flash of light mode (FOUC) on load/reload**: If theme initialization ran only inside React, dark-mode users would briefly see `#F0F4F5`/`#FFFFFF` before React hydrated. Putting the synchronous reader in `frontend/index.html`'s `<head>` and setting `background: var(--bg)` on `html` prevents the flash.
- **WCAG AA contrast regressions in dark mode**: Reusing light-mode `--ink` (which flips from `#073B4C` to Sea Mist `#CDD8DB`) for text on bright `#06D6A0`/`#FFC145`/`#F78C6B` fills or `#FFFFFF` on `--ink` (`Won` badges, active filter pills) would produce unreadable low-contrast text, and Cerulean `#118AB2` / Raspberry `#EF476F` on dark surfaces or with white text can drop below `4.5:1`. Separating `--ink-on-accent`, `--won-bg`/`--won-text`, `--pill-active-bg`/`--pill-active-text`, lightened `--*-text` tokens, and high-contrast dark solid fills avoids these traps; every foreground/background pair will be verified against `>= 4.5:1`.
- **Recharts SVG / tooltip compatibility with CSS variables**: Recharts `<Tooltip>` styles and SVG `<Line>` / `<Bar>` attributes (`stroke`, `fill`, `tick.fill`) must resolve `var(--...)` cleanly without breaking tooltip text contrast or stroke/fill rendering during chart animations. Verify chart and tooltip appearance in real Chrome during E2E and visual inspection; if any Recharts prop does not accept `var(--...)`, resolve via a tiny CSS-variable reader from `getComputedStyle(document.documentElement)` rather than duplicating color hexes.
- **Native browser controls staying light**: Unstyled `<select>`, `<input type="date">`, checkboxes, and scrollbars render light browser UI unless `color-scheme: dark` is applied on `:root[data-theme="dark"]` and synced in `applyTheme()`.
- **`localStorage` edge cases and test leakage**: Restricted storage or invalid values in `localStorage` could throw or misbehave, and shared `localStorage` / `document.documentElement.dataset.theme` can bleed across Vitest tests. Wrap storage calls in `try/catch`, treat anything other than `'dark'` as `'light'`, and reset theme state in `frontend/src/test/setup.ts`.
- **Breaking existing selectors or light-mode appearance**: Changing the `New deal` button's accessible name (`'New deal'`) or altering `:root` light tokens would break existing tests (`App.test.tsx`, `e2e/`) and violate the constraint that light mode looks identical apart from the toggle.

## Proof

- **Frontend unit tests (`npm --workspace frontend test`, Vitest with `>= 80%` coverage thresholds)**:
  - `frontend/src/theme.test.ts` *(new)*: verifies default `'light'` when storage is empty/invalid or `matchMedia` prefers dark, `'dark'` restoration from `localStorage`, safe handling when `localStorage` throws, and DOM attribute/`colorScheme` updates on toggle.
  - `frontend/src/App.test.tsx`: verifies the `Dark` / `Light` toggle renders beside `New deal`, toggles `data-theme` and label on click, stays present across sections, and preserves the existing `New deal` modal creation test.
  - `frontend/src/components/Badges.test.tsx` *(new)*: verifies `StageBadge` renders `.badge-won` for `Won` and expected classes for all stages, alongside `ContactStatusBadge`, `ActivityTypeBadge`, `OverdueBadge`, and `DueBadge`.
  - `frontend/src/features/dashboard/SalesFunnel.test.tsx`: verifies funnel stage bands (including `Won`) and guide lines use CSS custom properties rather than hardcoded hex values, alongside existing progression rendering tests.
  - `frontend/src/features/pipeline/PipelinePage.test.tsx`: verifies column header pills (including `Won` and `Negotiation`) use central CSS variables (`var(--won-bg)`, `var(--won-text)`, `var(--cerulean-solid)`), alongside existing column totals, drag calculation, and quick-add tests.
  - Existing frontend suites (`api.test.ts`, `format.test.ts`, `DataTable.test.tsx`, `Modal.test.tsx`, `Timeline.test.tsx`, `DashboardPage.test.tsx`, `ContactsPage.test.tsx`, `ContactDetailPage.test.tsx`, `DealModal.test.tsx`, `DealsPage.test.tsx`, `OrganizationsPage.test.tsx`) continue to pass with `>= 80%` coverage.
- **Backend unit tests (`uv run pytest`)**:
  - All existing suites in `backend/tests/` (`test_organizations.py`, `test_contacts.py`, `test_deals_and_pipeline.py`, `test_activities.py`, `test_dashboard.py`, `test_seed_and_health.py`) pass unchanged.
- **End-to-end tests (`npm test` / Playwright in Chrome or Edge)**:
  - `e2e/theme.spec.ts` *(new)*:
    1. Loads `/` on a fresh context and asserts default light mode (`data-theme="light"`, `#f0f4f5` body background, toggle labeled `Dark`).
    2. Clicks `Dark` and asserts immediate switch (`data-theme="dark"`, `#04232e` page background, `#000000` panel background, `#cdd8db` text, toggle labeled `Light`) and `Won` funnel band readability.
    3. Reloads the page and asserts dark mode persists from `localStorage` (`data-theme="dark"`, dark computed styles, toggle labeled `Light`) without flashing light mode.
    4. Navigates across `/pipeline`, `/deals`, `/contacts`, and `/organizations`, opens the `+ New deal` dialog, and verifies dark-tinted Pipeline columns, `#000000` cards/modals, Sea Mist `Won` pill, and zero console/page errors.
    5. Clicks `Light`, reloads, and asserts light mode is restored and persisted.
  - Existing E2E specs (`e2e/dashboard.spec.ts`, `e2e/pipeline.spec.ts`, `e2e/deals.spec.ts`, `e2e/contacts.spec.ts`, `e2e/organizations.spec.ts`, `e2e/activities-and-persistence.spec.ts`) continue to pass.
- **Full verification gate & visual artifacts**:
  - `npm run check` passes (`gitleaks`, `ruff format`, `ruff check`, `ty check`, `prettier --check`, `eslint`, `tsc -b`, `pytest`, `vitest`, Playwright E2E).
  - Seeded screenshots saved in `docs/changes/dark-mode/`: `dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, and `pipeline-dark.png`.
