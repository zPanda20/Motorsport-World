# The team and grid planner

`public/planner/` is a page of its own, published with the alpha at `/Motorsport-World/alpha/planner/`. Luke asked for it
(31 December 2026): the team notebook as an app, with every open place on every grid by era, and a way to fill them.
It changes nothing in the game. What Luke decides in it comes back as an exported file, and then becomes the roster.

- `app.js`, `app.css`, `index.html`: the page, plain JavaScript, no build step.
- `data.json`, `img/`, `files.json`, `sw.js`: written by `build.py`. Don't edit them by hand.
- It works without internet: `sw.js` saves every file in `files.json` on the first visit. The game's own offline copy leaves `planner/` out (`scripts/offline.ts`).
- Changes are records in the browser's IndexedDB (`key -> { v, t, d }`). Two devices exchange them as a file: the newer record of a key wins, notes are joined. The export is Markdown with all records in a `json planner-records` block at the end.

## Building the data again

Needs the other repositories next to this one (`REPOS`, default `/home/user/`).

1. livery-garage: `npm ci && npm run pictures` (draws every car, a few minutes).
2. RallyX-manager: `npm ci && npx tsx scripts/garage.ts /tmp/rx-garage`.
3. livery-garage: copy `dump.ts.txt` from here to its `scripts/_dump.ts`, `mkdir -p /tmp/pb && npx tsx scripts/_dump.ts`.
4. Here: `python3 scripts/planner/build.py` (needs Pillow).

`ideas.txt`, `plans.json` and `extra.txt` are the notebook's words (Claude's suggestions). `luke.txt` is what Luke decided
on the team pages and in the chat: add a line there when Luke decides something. Grid sizes and which era has which class
are in `build.py`; each has `who`: `game` (in the alpha), `you` (Luke decided), `me` (a suggestion).
