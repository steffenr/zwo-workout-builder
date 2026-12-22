# UI and offline support

**Scope** — Wizard UI, design tokens and responsive rules, top bar, copy, browser APIs, PWA offline caching and the install hint.

**Related knowledge** — [Entry point](../../AGENTS.md) · [Design system](../../DESIGN.md) · [Files and exports](export.md) · [Planner and workouts](planner.md) · [Contributing](contributing.md) · [README](../../README.md)

## Rules and decisions

### Design system and layout

Follow [DESIGN.md](../../DESIGN.md). The app uses zwoTrainer's design system (`../zwoTrainer/DESIGN.md`, `ui/css/styles.css`): same tokens, fonts, five zone colours and component classes. When zwoTrainer changes a token or shared component, mirror it here and document new builder-specific patterns in `DESIGN.md`.

- Use tokens only (`var(--…)`), no literal colours in components; both light and dark themes are first-class. Zone colours are reserved for training intensity; the accent is only for actions, selection and progress. Inline app-icon SVG is the only place with its own literal colours.
- Mobile-first CSS in `src/app/template.html`: base rules target phones, wider layouts use `min-width` queries, compact desktop sizes only under `(hover: hover) and (pointer: fine)`. Touch targets stay at least 44 px, inputs use 16 px text on touch, and safe-area insets are respected.
- The body must never scroll horizontally; controls stay inside their tiles/cards at 390 px (check 320, 390, 768 and 1280 px per `DESIGN.md`). Step tabs scroll inside their own row if needed.
- Top bar: brand with app icon on the left; on the right the zwoTrainer text link (hidden below 760 px), GitHub, Buy Me a Coffee and the theme switch last. Do not add controls to the top bar; new options belong in the wizard/dialog flow, and keep the existing order. The app icon is `src/app/icon.svg`; change it there only and update `src/app/icons.json` PWA icons accordingly.
- Animation uses zwoTrainer's `mo-*` vocabulary through `motionOK()`/`restartAnim()` in `main.js`; only animate real changes, never loops (except the Build spinner), and turn everything off under `prefers-reduced-motion`.

### Copy and accessibility

- Copy is short, plain English, active voice, sentence case. Never mention the workout library, its coaches or plan names in the UI or generated names/descriptions.
- Units have a space (`250 W`, `90 %`); durations use `m:ss`/`h:mm:ss` (`fmtTime`) or `1h 05m`/`45 min` (`fmtDur`). Day tiles use short `1h30`.
- One primary action per view or dialog, placed last; validation disables the primary button and shows the reason on the left of the action row. Toasts confirm downloads/swaps and return to the hidden state.
- Icon-only buttons need `title` + `aria-label`; external links get `target="_blank" rel="noopener noreferrer"` and say "(opens in a new tab)". Selection is not colour-only (check/ring/filled number/`aria-pressed`), `aria-current="step"` marks the current step, rows/cards open with Enter/Space, Esc closes the dialog, and contrast stays ≥ 4.5:1.
- Every interpolated value rendered as HTML must be escaped with `esc()`; stored answers are sanitized to known keys/types in `sanitizeState()`. Never render raw input text into templates.

### Browser APIs and storage

- The app is plain vanilla JS with no runtime dependencies. No `alert`, `confirm` or `prompt`.
- Wrap every `localStorage` access in try/catch (storage can be unavailable). Known keys: `zwo-builder-answers` (sanitized wizard answers), `zwo-builder-theme` (explicit light/dark choice; unset follows system), `zwo-builder-install-dismissed` (install hint dismissal). Use plain browser APIs and keep the app usable if storage throws.
- The theme switch follows the system until clicked, stores the choice, swaps sun/moon with a short cross-fade, and updates `theme-color` meta tags.
- Preserve the UI's `#home` logo behaviour (back to mode selection, answers/result kept) and the wizard/result render flow in `src/app/main.js` (string templates, `render()`).

### PWA, service worker and install hint

`scripts/build-app.mjs` bundles the app into one HTML file and emits PWA assets next to it: `manifest.webmanifest`, `sw.js` and PNG icons from `src/app/icons.json` (`192/512/1024.png` for `any`, `mask-512/1024.png` for `maskable`). Keep these rules:

- The manifest name/short name/description are static, start/scope are relative (`./`), display is standalone, and icons map to emitted files. The service worker's `APP_SHELL` is generated from the exact shipped files (`.`, `sw.js`, `manifest.webmanifest`, all icons), so it never drifts from the release.
- `sw.js` cache name is versioned; install caches the app shell, activate deletes old caches and claims clients. Navigations are network-first with cache fallback and only cache `res.ok` responses (never replace the cached app with a 404/5xx page); other same-origin GET assets are cache-first. All URLs are relative so it works on any host/sub-path (GitHub Pages serves the app under `/zwo-workout-builder/`).
- `initPwa()` only registers the worker/links manifest when served over HTTP(S) (localhost/127 allowed for HTTP) and not in the embedded claude.ai view; it probes `manifest.webmanifest` with HEAD and activates only when the PWA assets are actually served next to the page. A plain `file://` copy still opens and works, without cache/hint.
- The install hint (`#install-hint`) is the only engagement element: a small, quiet, dismissible card (no overlay, no shadow trap), hidden in standalone/installed mode, shown only when PWA assets are served and not dismissed. Dismissal is stored under `zwo-builder-install-dismissed`; `beforeinstallprompt` is intercepted (`preventDefault`) and an "Install app" button appears when available, otherwise platform-specific manual steps are shown. `appinstalled` dismisses the hint. Keep it one card, no extra prompts.

## Pitfalls

- Do not hard-code colours, new fonts (the app is offline and uses system fonts), or change the top bar's composition. If a shared zwoTrainer pattern changes, mirror it in `DESIGN.md` and the template.
- Do not add a framework, UI library or service that breaks the single-file offline bundle or the empty-runtime-dependency rule.
- Do not bypass CORS/storage guards or call storage outside try/catch; an unguarded `localStorage` access breaks private/embedded contexts.
- Do not hide the download error fallback in `main.js`; embedded claude.ai views reject `.zwo`/`.ictx` and rely on the `.zip` fallback (see [Files and exports](export.md#downloads-and-fallback)).
- Do not cache error pages in the service worker or let the generated shell list drift from the emitted PWA files.

## Verification

- Rebuild with `npm run build` and open `dist/zwo-workout-builder.html` in a browser with no console errors. Check 1280 px and 390 px at minimum (plus 320/768 px and both light/dark theme per `DESIGN.md` checklist): no horizontal body scroll, controls inside tiles/cards, top bar intact.
- Exercise the install hint on a served copy (service worker registered, manifest served) and confirm dismissal persists and the hint stays hidden in standalone mode; confirm a plain `file://` copy still works without PWA registration.
- Check keyboard operation, focus, escaped/dynamic text and reduced-motion mode. After UI or template changes, update `README.md`/`DESIGN.md` for user-visible or pattern changes and run the checks in [Contributing](contributing.md#checks).
