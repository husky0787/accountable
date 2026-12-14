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

## Testing

- Run `npm test` from the repository root to execute all backend unit tests (`pytest`), frontend unit tests (`vitest`), and Playwright end-to-end tests. It exits non-zero if any suite fails.

Update `docs/STATUS.md` when you finish a piece of work
