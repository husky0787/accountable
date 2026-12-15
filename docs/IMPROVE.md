# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected, what the checks caught, and any gaps surfaced during real-browser walkthroughs.
2. For a mistake that has happened twice, add the correction to `AGENTS.md` or `docs/REVIEW.md`, or suggest a change to `docs/STANDARDS.md` for the person to make. If a tool can catch it reliably, add it to the checks instead.
3. Remove anything out of date across `AGENTS.md`, `docs/STATUS.md`, `docs/TECH_STACK.md`, `docs/REVIEW.md`, checks, hooks, and CI.
4. Re-run `npm run check` if any code or check scripts changed (`npm run check:quick` if only docs changed), and leave git commits to the user unless asked.
5. Improve this file, so that the next round makes a better change. Keep this as the last step.
