# Motorsport World • working agreement

Read docs/HANDOFF.md and the current task first. Treat the latest user decisions as authoritative. Keep proposals visibly provisional. Only implement the assigned milestone. At completion, present evidence and stop for the owner's review before starting another milestone.

## Ownership

- Work inside this repository. The four linked projects are read-only references. Pin imported revisions, record origin and credits, and check redistribution terms. Never commit credentials, private checkout paths, dependency caches or unrelated source trees.
- The owner leads UI design. Preserve the existing low-poly cars, paint, circuit geometry and scenery. Use minimal HTML controls and plain status text for tests. Keep them in an isolated view module. Preserve owner edits. Discuss user-facing designs before creating menus, branding, component libraries or a permanent HUD.
- Target the browser first. Keep simulation independent of the DOM and rendering. Keep platform-specific persistence and file access behind small interfaces. Defer desktop packaging.
- Use the shared engine contract and fixed ticks. Use seeded randomness. Render speed, camera and UI must never affect race results. A session grid index is temporary. Use stable entry and person IDs.
- One lead owns dependency pins, shared contracts and integration. For substantial independent tasks, use separate worktrees if available. Assign non-overlapping files and evidence requirements. For small changes work directly.

## Evidence and review

- Before changes, inspect the relevant source, list uncertainties and state the test that would falsify your approach. Continue through routine choices. Report a material conflict before committing to a new product direction.
- During M0 establish and document npm scripts for local development, type checks, tests, build and the headless proof. Use the resulting commands in later sessions. Check clean installation with the lockfile.
- Run the browser for visual changes. Check the console, failed requests and short frame sequences. Inspect motion, number orientation, wheel contact, track alignment, flicker and camera clipping where relevant. Report unrun checks explicitly.
- At milestone boundaries use a fresh independent reviewer if available. Provide the original task, diff and evidence. Fix verified major issues and retest for up to three rounds. Report outstanding issues or unavailable review honestly.
- Update docs/HANDOFF.md with actual commands, revision, seed, evidence paths, defects and the next bounded task. Keep docs/GAME_DESIGN.md for decisions and docs/ROADMAP.md for acceptance criteria. Create docs/CONTRACTS.md when a real shared interface exists.
