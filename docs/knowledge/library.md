# Library and data

**Scope** — The committed `.zwo` library snapshot, generated `data/*.json` knowledge base, parsing/metrics/classification and the library review page.

**Related knowledge** — [Entry point](../../AGENTS.md) · [Planner and workouts](planner.md) · [Files and exports](export.md) · [Contributing](contributing.md) · [README](../../README.md)

## Rules and decisions

### Library snapshot and regeneration

The `.zwo` library is not part of the source tree. `library-snapshot.tar.gz` (one sub-folder per plan or collection, files named `WeekNN_DayNN_<Name>.zwo`) and `data/*.json` generated from it are committed. Never modify, move or delete library files or the snapshot.

- `npm run index` reads the parent folder (`..`), so it only works when the repo sits inside the library folder. Otherwise extract the snapshot first:

  ```sh
  mkdir -p /tmp/zwo-library && tar xzf library-snapshot.tar.gz -C /tmp/zwo-library
  node scripts/build-index.mjs /tmp/zwo-library data && node scripts/derive-rules.mjs data
  ```

- Folders starting with `_` or `.` are skipped by `scripts/build-index.mjs`.
- Regenerate `data/` only when the library or `src/core` (parsing, metrics, classification) changes, and commit the result. Engine-only changes in `src/engine` do not change `data/`.
- Do not hand-edit generated JSON. If a generator changes, rerun it and commit the regenerated files.

### Generated files

| File | Content |
| --- | --- |
| `data/catalog.json` | One entry per library workout: duration, TSS, IF, NP, level 1–5, primary/secondary type, flags, zone/work minutes, structure, profile |
| `data/library.json` | Engine input: type, level, flags, work minutes and compact power blocks (plus library metadata) |
| `data/plans.json` | Per folder: plan or collection (`kind`), weekly hours/TSS/hard sessions, recovery weeks, intensity distribution |
| `data/patterns.json` | Repeated interval motifs across the library |
| `data/rules.json` | Learned rules: work dose per type/duration, weekly load increase, recovery-week load, block length, TSS per hour, long-ride share, hard sessions per week |
| `data/summary.json` | Counts by type, level, duration and type × duration |

Library titles, descriptions and plan names stay in `data/` and the review page, but must never enter generated output or the app bundle. `scripts/build-app.mjs` keeps only `id, primary, secondary, level, flags, workMin, durMin, blocks` per workout and drops `rules.typeTransitions`; the bundle is checked in [Contributing](contributing.md#checks).

### Parsing, metrics and classification

`src/core/zwo.js` parses `.zwo` XML and computes duration, TSS, IF, NP, zone seconds, power timeline and effort detection. `src/core/classify.js` labels each workout as one of `CATEGORIES` (`recovery` … `sprint`, `test`), assigns level 1–5 from IF, flags and a structure description. Both are shared by Node scripts and the browser app, so keep them dependency-free and pure.

- `ZONES` uses seven Coggan zones (upper bounds as fractions of FTP): Z1 < 0.56, Z2 < 0.76, Z3 < 0.91, Z4 < 1.06, Z5 < 1.21, Z6 < 1.51, Z7 beyond. Free rides count as 60 % FTP and max efforts at 200 % (sprints) or 150 % (efforts over 30 s).
- Work blocks exclude warm-up, cool-down and free ride, and need at least 80 % FTP average. Work time is weighted by cost (tempo 0.6, sweet spot 1, threshold 1.4, VO2max 2.2, anaerobic 3.5, sprint 6); primary is the top score and secondary needs ≥ 35 % of it.
- Work share below 6 % means endurance or recovery. Low-IF workouts (below 0.65, or below 0.70 with little work) are never labelled hard. Title hints only break ties between types the metrics already found (and only when the hinted score is at least 25 % of the top score); the label source is recorded as `metrics` or `title`.
- Effort categories use average power, duration and micro-rest: sprint/anaerobic at ≥ 150 % (≤ 30 s = sprint), VO2max/anaerobic at 121–150 % (> 3 min or short micro-intervals = VO2max), threshold below 106 % with > 10 min = threshold, plus 106–120 % = VO2max, 95.5–106 % = threshold, 87.5–95.5 % = sweet spot, 80–87.5 % = tempo.
- Flags include `mixed`, `over-under`, `unstructured`, `cadence-drills`, `torque`, `climbing`, `race-specific`, `triathlon`, `time-trial`. Preserve these names: `rules`, `library.js` and the UI filters rely on them.

`build-index.mjs` derives file metadata (`Week`, `Day`, title cleanup) and `library.json` filtering from the catalog: unstructured workouts are excluded from the engine library, and test entries are kept only from a folder ending in `ftp-tests` (the engine builds its ramp test from scratch; library test files are placeholders).

### Learned rules

`scripts/derive-rules.mjs` learns only from multi-week plans (`kind === 'plan'`), not collections:

- It skips week 0 (intro/test week), tracks build and recovery-week load ratios, weeks between recoveries, TSS per hour, hard-session share, longest-ride share, hard sessions by weekly workout count and file-order type transitions.
- `workDoseMin` is sampled from catalog work minutes per type in four duration bands (`30`, `60`, `90`, `150` min anchors); bands with fewer than 3 workouts are dropped.
- The engine reads work doses from `rules.workDoseMin`; do not hard-code workout work minutes in `compose.js`.

### Library review page

`npm run review` runs `scripts/build-browser.mjs` and writes `dist/library-index.html` from `data/`. It keeps catalog titles/descriptions and strips `motifs`/`blocks` from catalog, `ids`/`mix` from plan weeks, and examples/items from the top 60 patterns. This page is a development tool for judging classifications; it is never deployed to GitHub Pages.

## Pitfalls

- Do not include library titles, descriptions, plan names or coaches' names in generated output, series names, UI copy or the app bundle — only power structures and metrics may be reused.
- Do not modify the snapshot or commit temporary extracted libraries. Keep generated output in `data/` only when a generator change justifies it.
- Changing `src/core` can change every label and rule; regenerate `data/` and inspect both the review page and `npm test`, not just the summary line.

## Verification

- Run `npm test` and expect `problems: 0` with classifier agreement around 205/207. Look at the printed weeks for load, duration and hard-day problems.
- `npm run check-labels` compares catalog labels with title hints (quality signal, not ground truth) after classification changes.
- Regenerate `data/` with the documented commands and commit the diff; inspect `npm run review` when labels, flags, structures or motifs change.
- Verify the built bundle contains no library text after indexing or export changes, using the command in [Contributing](contributing.md#checks).
