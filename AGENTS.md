# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: read this first. It describes the whole product as it stands today, and it is the authority on what the product does.
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far
- `docs/REVIEW.md`: the review policy every change is checked against
- `docs/STANDARDS.md`: coding standards to follow for every change

## Changes

- Each change has its own folder, `docs/changes/<branch name>/`, named after its git branch, with its `intent.md` (why and what) and `plan.md` (how).
- Read only the current change's folder, the one named after the branch you're on. Don't read other change folders: they're history, and `docs/spec.md` already describes what they built.
- A change updates `docs/spec.md` so that, once merged, it describes the product with the change in place.
- Follow `docs/IMPROVE.md` at Deploy, after the review fixes and before the merge.

## Testing & Checks

- Run `npm test` from the repository root to execute all backend unit tests (`pytest` with >=80% coverage), frontend unit tests (`vitest` with >=80% coverage), and Playwright end-to-end tests. It exits non-zero if any suite fails.
- Run `npm run check` from the repository root to verify secret scanning (`gitleaks`), formatting (`ruff format`, `prettier`), linting & max complexity 15 (`ruff check`, `eslint`), type checking (`ty`, `tsc`), and `npm test` (with >=80% unit test coverage). Use `npm run check:quick` to run the same checks without Playwright end-to-end tests, and `npm run format` to fix formatting.
- GitHub Actions CI (`.github/workflows/ci.yml`) runs `npm run check:quick` on every push (leaving out Playwright end-to-end tests); run `npm run check` or `npm test` locally to include them.
- In Playwright E2E tests, scope navigation role queries or pass `{ exact: true }` and wait for the destination heading or URL after SPA navigation clicks so tests don't match outgoing links or records created by earlier specs in the shared test database.
- For UI changes, also open the running app (`npm run dev`) in a real browser and walk through the active `intent.md`'s visual and interactive success criteria after `npm run check` passes.

Update `docs/STATUS.md` when you finish a piece of work

Always respond to the user in Traditional Chinese.
