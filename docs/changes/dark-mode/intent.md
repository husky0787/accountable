# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section:

- The toggle sits on the right side of the top bar next to `+ New deal` as a button with an icon and a short label (`Dark` / `Light`).

## Constraints

- Light mode stays the default, and the app remembers the choice in browser `localStorage` only (applied before first paint to avoid flashing light mode, and unaffected by `npm run seed`).
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Dark mode follows the brand guidelines: `#04232E` page background, `#000000` panels and cards, `#CDD8DB` (Sea Mist) primary ink, and dark-tinted Pipeline columns.
- Text in dark mode meets WCAG AA contrast (`>= 4.5:1` for normal text) alongside the `spec.md` fill-text rules (with lightened accents for small text on dark surfaces), and `Won` (Midnight `#073B4C` in light mode) uses a distinct high-contrast fill so funnel bands, badges, and column headers stay clearly readable.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
