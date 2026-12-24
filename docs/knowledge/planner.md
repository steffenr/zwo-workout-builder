# Planner and workouts

**Scope** — Turning wizard answers into an athlete model, periodized plan, weekly layout, key sessions and individual workouts; library selection, composition, ramp tests, single-workout options and rerolls.

**Related knowledge** — [Entry point](../../AGENTS.md) · [Library and data](library.md) · [Files and exports](export.md) · [UI and offline](ui.md) · [Contributing](contributing.md) · [README](../../README.md)

## Rules and decisions

### Engine boundaries and determinism

- `src/core` and `src/engine` are pure ES modules: no DOM, storage, network or Node-only APIs. They run in Node scripts and the browser bundle.
- The same answers must always produce the same plan. Seed with `hash(JSON.stringify(...))` when no seed is supplied; use `makeRng`/`fork` from `rng.js`, never `Math.random()`.
- Per-session generation uses `makeRng(\`${seed}|w${w}|d${s.day}\`)` so one session can be regenerated without changing others. Rerolls use their own key `${plan.seed}|reroll|${weekIdx}|${sessIdx}|${salt}`.
- Training knowledge lives in data tables at the top of `plan.js` (`GOALS`, `STYLES`, `RIDER_TYPES`, `WEAKNESSES`) and `compose.js` (`CATEGORY_INFO`, `HARD`, format generators, `RAMP_TEST`). Prefer changing tables over adding branches.

### Athlete model and periodization

`athleteModel()` in `plan.js` estimates w/kg from FTP/weight, combines w/kg, weekly hours and years into level 1–5, and sets `startTss ≈ hours × 52` (minimum 100). Intensity defaults to 3. `sessionX()` maps level, intensity and plan progress into the easy→hard range; `levelTargets()` caps library level by athlete level.

- Plan length `N` is clamped 2–24 weeks. Event plans taper in the final week; non-event plans use recovery every fourth week. With `includeTest` and no event, the final week becomes a lighter test week when `N >= 6` (provided it is not already recovery), matching the library's lower-load test weeks.
- Phases are 40 % base, 40 % build, 20 % peak (maintenance goals have no periodization and use build throughout). Build weeks ramp load 4–8 % depending on intensity; recovery weeks target ~55 % of recent load; taper targets ~50 % of the last load.
- Under-trained riders (current load < 60 % of schedule capacity at ~50 TSS/hour per available hour) start from their current load, ramp up to 10 %/week, allow one key session in the first block and at most two afterwards. If a week still exceeds target despite minimum session lengths, easy/recovery days are dropped to rest so the plan never starts far above current load.
- Key-session counts depend on total rides, athlete level/intensity, style and under-trained build-up; polarized caps at two. The longest day is the long ride when there are at least three riding days (or the goal requires long rides). Key days avoid adjacent hard days, strongly penalize the day after a long ride (less for level ≥ 4) and avoid the day before/after an FTP test. The adjacency penalty must stay above 4.5, the most a 90-minute slot can score over a 45-minute one; otherwise long neighbouring slots win over spacing. A third hard day (the test counts) that still touches another or follows the long ride is dropped: two rested sessions are worth more than three tired ones. Two hard days are kept, because a week with few riding days may have no better place. Less experienced/low-intensity riders get recovery the day after a key session; otherwise easy or recovery follows the rules in `plan.js`.

### Key session types

- Each goal defines a category list per phase. Style transforms it: polarized swaps tempo/sweet spot for threshold/VO2max (and ensures VO2max), sweet spot replaces anaerobic/sprint/VO2max with threshold and tempo with sweet spot before peak. Climbing, racing and gravel keep VO2max from build onward regardless of style; weaknesses add their category in build/peak.
- Key slots rotate through the list: the first slot of a week takes the phase focus (`L[0]`); further slots pick the least-used category so far in that phase (counted with the focus double when only one slot per week), so every category and weak spot comes round. Taper uses focus then VO2max; recovery weeks use focus.
- Hard categories are `threshold`, `vo2max`, `anaerobic`, `sprint` (`HARD` in `compose.js`).

### Week layout, durations and targets

- Sessions are generated at full slot length to measure what the week can deliver. The week's target is capped by that load plus room for easy rides to grow towards offered time (`cappedByTime` marks the limitation).
- When a load week falls short of target, easy rides grow back towards the rider's offered minutes. When it overshoots, sessions shrink in `easy → long → key` order down to floors (`load`: easy 40, recovery 30, long 60, key 45; lighter weeks: easy 30, recovery 30, long 40, key 30). Test durations are fixed by `rampTestMinutes()` (40 min) and not stretched.
- A generated workout must last its slot length within ±2 min. Slot lengths and generated durations stay in 5-minute steps.
- If a week is still over target after trimming, whole easy/recovery days are dropped. Week and plan totals (`tss`, `hours`, `totals`) are recomputed after trimming and after any reroll.

### Workout construction

`makeWorkout(ctx, req)` (`workout.js`) returns blocks plus metrics, label, structure, duration and source:

1. `test` always uses `rampTest()` in `compose.js`, never the library (library test files are placeholders).
2. Other categories may draw a library main set via `fromLibrary()` unless the source is `composed`; `endurance` and `recovery` are always composed. In `mixed` mode a coin flip decides whether to try the library; library mode always tries with a looser `maxScore`, composed mode never.
3. Otherwise `compose()` builds a workout from a format generator.

`fromLibrary()` (`library.js`) selects a library workout with matching primary type, level ≤ maxLevel, `structureFits()` acceptance, main duration fitting the slot budget (`mainSec + warm/cool reserve` and at least 45 % of target) and a score based on work-dose distance, level fit, a small RNG tie-break, desired flags bonus and `maxScore`. It reuses the library warm-up/cool-down only within sensible bounds (warm-up 4–20 min, or ≥ 8 min for hard sessions; cool-down 3–15 min); otherwise it uses a 10 min warm-up ramp and 6 min cool-down (shrinking to 8/5 min and 4 min when the budget is tight). Extra time becomes steady filler before/after the main set, with the remainder merged into cool-down. `compose()` has its own category-specific warm-up/cool-down with short openers before hard sets. The library label comes from `structureLabel()` built from detected efforts — never from the library title.

`structureFits()` only permits library main sets that train what their type promises:

- Sweet spot / threshold: at least 60 % of qualifying effort time in efforts ≥ 4 min / ≥ 3 min at ≥ 86 % / ≥ 90 % FTP.
- Anaerobic: median recovery after efforts ≥ 15 s is at least 1.5× effort duration.
- Sprint: near-maximal efforts (≥ 170 % FTP) lasting ≤ 30 s with median recovery ≥ 2 min.
- Library selection never reuses an id already in `used`; labels and descriptions must contain no library text.

### Composition and work dose

- `workDose(rules, category, durMin, x)` interpolates `rules.workDoseMin` anchors between median (`p50`) and upper range (`p75 × 1.25`) depending on `x`. Never hard-code target work minutes; update `derive-rules.mjs` or the library instead.
- New interval format: add a generator in `compose.js` returning `{ format, label, blocks, workSec }` candidates. The selector filters candidates that fit the budget, scores by closeness to target dose plus RNG noise (and `avoidFormat`/`preferFormat`), then picks the best. Keep labels short and user-facing, e.g. `Threshold 4x8min`, `Over-Unders 3x9min`, `VO2 5x4min`.
- Composition adds category-appropriate warm-up/cool-down, optional aerobic fill before/after the main set, and respects flags: `cadence` drills, `torque` low-cadence work, `tempoInserts` in long endurance rides, `sprintsInLong` for racing. Sprints are `<MaxEffort>` blocks, not high ERG targets.
- Recovery uses easy spinning with short cadence efforts; endurance composes steady aerobic blocks (or special long-ride variants with tempo inserts/sprints/low cadence).

### FTP ramp test

`rampTest()` builds a fixed protocol in `compose.js`, not from the library: 8 min warm-up ramp + 2 min easy, 18 × 1 min steps starting at 50 % FTP and rising 6 %/min up to 152 % FTP, then 12 min cool-down (40 min total). Riders normally stop after 12–16 steps. TSS/IF/NP are estimated for a typical finish (last full step ≈ 134 % FTP) using `typicalBlocks`, not for riding every step. The description (`describeTest` in `naming.js`) explains the protocol and that new FTP ≈ 75 % of best 1-minute power ~ last completed step.

If `includeTest` is set, the test occupies a key slot in week 1 and, without an event, the final week (when `N >= 6` and useful). `chooseTestDay()` places it on an indoor day long enough for the protocol, not the long ride, preferably after rest/easy; no key session on the day before or after it.

### Single workouts and rerolls

- `buildSingle()` produces up to three options. With `category: 'auto'`, it takes categories from `keyList()` (build phase) and dedupes identical names; otherwise all options use the requested type. It uses source fallbacks `library`/`composed` per option, varies endurance options (plain, cadence, tempo inserts), avoids repeating the previous format, and builds names via `workoutName` without a series number.
- `rerollSession(plan, weekIdx, sessIdx, ctx, input, salt)` replaces one indoor session with a fresh variant of the same type, length and dose (cycling source composed/library/original and avoiding the previous format). It preserves the series number, updates the session, week and plan totals, and mutates the plan in place.

## Pitfalls

- Do not change durations, key counts or phase targets without checking the week-target and slot-duration constraints; `npm test` warns on violations.
- Do not use `Math.random()` or global state in the engine. Fork/seed explicitly.
- Do not bypass `blocks.js` constructors or write blocks by hand: two-decimal power and whole-second durations are required for export round-trips.
- Do not add library title text as a fallback label or series name. See [Files and exports](export.md#names-and-descriptions) for the clash check.
- Rerolls must not disturb other sessions or reuse an already-used library structure accidentally.

## Verification

- Run `npm test` after any engine change; it must end `problems: 0` and classifier agreement around 205/207. Inspect the printed weeks, not only the summary: week load vs target, slot duration ±2 min, key-category coverage by phase, FTP-test spacing, hard-day spacing, round-trip TSS, `.ictx` checks and file-name uniqueness.
- `checkIctx` in `scripts/test-engine.mjs` validates `.ictx` output whenever export or mapping changes.
- Use `npm run review` when classification or structure selection changes, and `npm run check-labels` for label quality.
- For the final bundle check, use the decode command in [Contributing](contributing.md#checks); generated names/descriptions must not mention the library.
