# Working on zwoWorkoutBuilder

zwoWorkoutBuilder turns a wizard's answers into Zwift training plans and single workouts, fully offline in one HTML file. It learns plan rules and workout structures from a library of `.zwo` workouts.

Read [README.md](README.md) for what the project does and [DESIGN.md](DESIGN.md) before touching the UI.

## Workflow

1. Inspect the affected code, callers, scripts and tests. Start with the relevant guidance below.
2. Follow cross-links when a change spans domains. Reuse existing patterns and keep the change focused.
3. Add a regression check for every bug fix or engine change. Run the [checks below](#checks) and report any gaps.

## Checks

Run focused checks while editing and this full set at HEAD before pushing. [Contributing](docs/knowledge/contributing.md#checks) covers setup and the manual bundle check.

```bash
npm test                                      # must end with "problems: 0"
node --test scripts/check-knowledge.test.mjs
node scripts/check-knowledge.mjs
npm run build                                 # dist/zwo-workout-builder.html + PWA assets
```

`npm test` expects classifier agreement of about 98 % or better (currently 205/207); inspect the printed weeks as well as the summary line. Report passed checks and any gaps in the PR.

## Core rules

- **No library text in output.** Titles, descriptions, plan names and author texts of library workouts must never appear in generated names, descriptions, file names, the UI or the app bundle. Library workouts supply only power structures and metrics. Series names in `naming.js` must not match any library title.
- **Deterministic.** Same wizard answers give the same plan. Use the seeded RNG from `rng.js` (`makeRng`, `fork`), never `Math.random()` in the engine. Per-session RNGs are keyed by seed, week and day so rerolling one session leaves others unchanged.
- **Two-decimal power, whole-second durations.** Build blocks only through the constructors in `blocks.js`; they round power to 0.01 so metrics survive export. Slot lengths stay in 5-minute steps and a generated workout lasts its slot (±2 min).
- **Pure, dependency-free engine.** No DOM, storage or network in `src/core` or `src/engine`; no runtime dependencies and no packages in `src/`. esbuild is the only dev dependency. The app stays a single offline HTML file.
- **Library inputs are immutable.** Never modify, move or delete library files or `library-snapshot.tar.gz`. Regenerate `data/` only when the library or `src/core` changes.
- **Downloads keep their fallback.** Single workouts save as `.zwo` or `.ictx`; plans and "download all" save as `.zip`. Inside claude.ai only allow-listed extensions can be saved, so keep the `.zip` fallback on `rejected_extension` / `extension_not_enabled`.
- **Plain browser APIs and design tokens.** No `alert/confirm/prompt`; wrap every `localStorage` access in try/catch. Follow [DESIGN.md](DESIGN.md) for tokens, themes, responsive layout and copy.

## Find guidance by task

| Task | Read |
| --- | --- |
| Scan the library, rebuild `data/`, change parsing, metrics, classification or the review page | [Library and data](docs/knowledge/library.md) |
| Change the athlete model, periodization, week layout, key sessions, workout composition, ramp test, single workouts or rerolls | [Planner and workouts](docs/knowledge/planner.md) |
| Change block constructors, names, descriptions, `.zwo`/`.ictx` writers, ZIPs or downloads | [Files and exports](docs/knowledge/export.md) |
| Change the wizard UI, styling, responsive layout, themes, PWA/offline support or install hint | [UI and offline](docs/knowledge/ui.md) · [Design](DESIGN.md) |
| Set up locally, run checks, change CI, cut a release or deploy | [Contributing](docs/knowledge/contributing.md) |
| Prepare commits or a pull request | [Commits](docs/knowledge/contributing.md#commits) |
| Update agent guidance or add a knowledge page | [Knowledge maintenance](docs/knowledge/contributing.md#knowledge-maintenance) |

## Maintain knowledge

Update the relevant code, tests and guidance in the same change. Document user-visible behaviour in [README.md](README.md), visual rules in [DESIGN.md](DESIGN.md), and domain decisions in `docs/knowledge/`. Explain why and link to code or tests. Reserve this file for global rules and navigation.

Keep `CLAUDE.md` as a one-line `@AGENTS.md` import. Every `docs/knowledge/*.md` page must be reachable from this entry point through working links and headings.

Run `node scripts/check-knowledge.mjs` after editing these links.
