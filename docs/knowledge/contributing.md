# Contributing

**Scope** — Local setup, build pipeline and bundle privacy, checks, CI, releases/Pages deployment, commits and maintaining agent knowledge.

**Related knowledge** — [Entry point](../../AGENTS.md) · [Library and data](library.md) · [Planner and workouts](planner.md) · [Files and exports](export.md) · [UI and offline](ui.md) · [README](../../README.md)

## Rules and decisions

### Setup and commands

- Node 18+ locally; CI and the release pipeline use Node 24 with a clean `npm ci`.
- ES modules everywhere (`"type": "module"`).
- No runtime dependencies. Do not add packages to `src/`; the app must stay a single offline HTML file. esbuild is the only dev dependency.
- esbuild has a native binary: run `npm install` on the machine that builds. A `node_modules` from macOS will not work in a Linux shell and vice versa.

```sh
npm install          # once; esbuild only
npm run index        # rebuild data/ from the library in the parent folder
npm test             # sample plans + checks; must end with "problems: 0"
npm run build        # dist/zwo-workout-builder.html + PWA assets
npm run review       # dist/library-index.html (review page for classification)
npm run check-labels # compare labels with title hints (quality signal)
npm run all          # index + test + review + build
```

`npm test` and `npm run build` work from the committed `data/`; `npm run index` is only needed when the library or `src/core` classification changes (see [Library and data](library.md#library-snapshot-and-regeneration)).

### Architecture and build pipeline

`src/core` parses `.zwo` and computes metrics/classification; `src/engine` builds plans and workouts from wizard input plus `library.json`/`rules.json`; `src/app/main.js` is the wizard UI. `scripts/build-index.mjs` and `scripts/derive-rules.mjs` generate `data/`; `scripts/build-browser.mjs` builds the review page; `scripts/build-app.mjs` builds the app.

`scripts/build-app.mjs` bundles `src/app/main.js` with esbuild into `dist/zwo-workout-builder.html` (IIFE, minified, target ES2020) and emits PWA assets next to it:

- Engine data goes in as gzip + base64 and the browser decompresses it with `DecompressionStream`; this keeps the offline file small.
- The library payload includes only `id, primary, secondary, level, flags, workMin, durMin, blocks` per workout (and drops `rules.typeTransitions`). Library titles, descriptions, plan names and author texts must never enter the bundle.
- `src/app/icon.svg` is stripped of XML metadata and inlined in the top bar and as an SVG favicon data URI.
- `manifest.webmanifest`, `sw.js` and PNG icons from `src/app/icons.json` are emitted; the service worker's cache shell is generated from those shipped files. Details and PWA rules are in [UI and offline](ui.md#pwa-service-worker-and-install-hint).

### Checks

Run focused checks while editing and the full set at HEAD before pushing. Report passed checks and any gaps in the PR.

```bash
npm test
node --test scripts/check-knowledge.test.mjs
node scripts/check-knowledge.mjs
npm run build
```

- `npm test` runs `scripts/test-engine.mjs`: six sample plans (beginner, FTP, polarized racer, gran fondo with outdoor day, comeback with far more time than current fitness, time-crunched sweet spot on two days) plus single workouts. It checks week load vs target, week-1 cap, slot durations ±2 min, key category coverage by phase, back-to-back hard days, FTP-test spacing and fresh-leg placement, round-trip TSS, `.ictx` structure and classifier agreement. Expect `problems: 0` and agreement around 205/207 (about 98 % or better). Look at the printed weeks, not only the summary line. It exits non-zero on problems.
- `node scripts/check-knowledge.mjs` verifies links, headings/anchors and reachability from `AGENTS.md` through `docs/knowledge/*.md`; `node --test scripts/check-knowledge.test.mjs` tests the checker itself.
- `npm run build` must succeed and the app open without console errors. For UI changes check light/dark at 1280 and 390 px (and 320/768 per `DESIGN.md`), no body horizontal scroll, controls inside tiles.
- After navigation/export changes, confirm no library text in the compressed bundle. It is gzip+base64 inside HTML, so grepping the HTML proves nothing — decode it:

  ```sh
  node -e 'const h=require("fs").readFileSync("dist/zwo-workout-builder.html","utf8");const j=require("zlib").gunzipSync(Buffer.from(h.match(/id="engine-data">([^<]*)</)[1],"base64")).toString();const k=new Set(JSON.parse(j).library.flatMap(Object.keys));const ok="id primary secondary level flags workMin durMin blocks".split(" ");console.log("extra keys:",[...k].filter(x=>!ok.includes(x)).join(",")||"none",/"(title|planTag)"/.test(j))'
  ```

  Expect `extra keys: none false`.
- After editing `SERIES` in `naming.js`, run the [series-name clash check](export.md#names-and-descriptions). For engine/export `.ictx` changes, `checkIctx` in `scripts/test-engine.mjs` covers the output.
- Regenerate `data/` only for library or `src/core` changes; inspect `npm run review` and `npm run check-labels` when classification changes.

### CI and deployment

Workflows live in `.github/workflows/`:

| Workflow | Trigger | What it does |
| --- | --- | --- |
| `build.yml` | reusable (called by the others) | `npm ci`, knowledge tests/links check, `npm test`, `npm run build`; optionally uploads the app folder (`dist/zwo-workout-builder.html` + PWA assets) as an artifact |
| `ci.yml` | push to `develop`, pull requests into `develop` | runs `build.yml`; runs on docs-only changes too so knowledge links are checked |
| `prepare-release.yml` | manual: Actions → "Prepare release" on `develop` → patch / minor / major | CI gate, bumps `package.json` / `package-lock.json`, commits `chore(release): X.Y.Z` as `github-actions[bot]`, tags `vX.Y.Z`, builds the tagged app, pushes branch + tag atomically, then calls `release.yml` |
| `release.yml` | called by `prepare-release.yml`, a release published in the GitHub UI, or manual on a tag via "Use workflow from" | build → GitHub Release → GitHub Pages; verifies tag/version, attaches app + PWA assets to the release, deploys the same artifact to Pages |
| `deploy-pages.yml` | called by `release.yml`, or manual (any branch) | publishes the app as `index.html` plus PWA assets; manual runs build the chosen branch first |

- Releases are cut only through Actions → "Prepare release" on `develop`. Do not bump versions or push tags by hand. Pull `develop` after a release before pushing new commits.
- GitHub Pages is deployed only by the release pipeline (or a manual `deploy-pages.yml` run), so it always shows the latest release, not the tip of `develop`. Only the built app goes to Pages (HTML as `index.html` plus PWA assets), never `data/`, the snapshot or the library review page.
- `ci.yml` runs `npm test` and `npm run build` on pushes and pull requests to `develop` (now including Markdown-only changes so knowledge checks run); both must pass on Linux with a clean `npm ci`. A newer push cancels the running check for the same ref.
- One-time Pages setup and UI release details are documented in [README.md](../../README.md#releases-and-deployment); no secrets are needed beyond the default `GITHUB_TOKEN`.

### Commits

- Base work on `develop` (`ci.yml` runs on pushes and PRs to `develop`). Use Conventional Commit subjects (`feat(ui): …`, `fix(plan): …`, `test(engine): …`, `ci: …`, `docs: …`), with a body explaining why.
- Author commits as `SteffenR <github@port11.de>`; no AI co-author or session trailers.
- Stage explicit paths and keep generated output, temporary files and unrelated changes out of commits.

### Knowledge maintenance

- Update the relevant source, tests and guidance in the same change. Document user-visible behaviour in `README.md`, visual rules in `DESIGN.md`, and domain decisions in `docs/knowledge/`. Reserve `AGENTS.md` for global rules and navigation.
- Explain why and link to code or tests. New `docs/knowledge/*.md` pages must be linked from `AGENTS.md` or another page reachable from it; a backlink alone leaves the page unreachable.
- Keep `CLAUDE.md` as the one-line `@AGENTS.md` import for Claude Code.
- Run `node scripts/check-knowledge.mjs` after editing agent/knowledge links and `node --test scripts/check-knowledge.test.mjs` if the checker changes.

## Pitfalls

- Do not add runtime packages to `src/` or add a bundler/framework; esbuild is the only dev dependency and no `node_modules` ships.
- Broad staging can include `dist/`, extracted `/tmp` library copies or unrelated local changes. Check `git status` and diff before committing.
- Do not push hand-made tags or bump versions manually; the release workflow owns versioning and Pages always follows the latest release.
- Do not assume Markdown-only changes are skipped by CI anymore: docs links and headings are checked on every PR.
- `npm test` exit status matters: `problems: 0` is required, not just the printed classifier number. UI copy and generated text must stay free of library names.

## Verification

Run the [checks](#checks) at HEAD before committing/pushing and record the results (and any unable-to-run gaps) in the PR. The checklist:

- [ ] `npm test` → `problems: 0`
- [ ] `node --test scripts/check-knowledge.test.mjs` and `node scripts/check-knowledge.mjs` pass
- [ ] `npm run build` succeeds; app opens without console errors (UI widths/themes checked when UI changes)
- [ ] No library text in the bundle (`extra keys: none false` decode output)
- [ ] `README.md` / `DESIGN.md` updated if behaviour or design changed
