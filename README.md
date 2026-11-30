# Fusion

**Fusion** is a local-first photo collage editor: pick photos, arrange a layout, style the frame, add a watermark, and export — entirely in your browser.

[![Vue 3](https://img.shields.io/badge/Vue-3-42b883?logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Language:** English · [简体中文](README.zh-CN.md)

## Why Fusion?

Photos never leave your device. There is no account, no upload API, and no cloud sync — images live in memory / object URLs for the session. Use Fusion for social posts, print-oriented frames, or quick multi-photo layouts.

## Features

### Collage workspace (`/`)

- Built-in layout catalog with favorites; overlay sidebars (≥1024px both may stay open with stage insets; 640–1023px at most one open with a stage inset; <640px at most one open, covering the canvas)
- Fill cells via file picker or drag-and-drop; clear one cell or all images
- Workspace zoom and pan (fit-to-window by default, with a little padding): zoom the board so a 20×20 grid or a tall 20×1 strip can be inspected at a usable cell size. Ctrl/⌘ + / − or Ctrl/⌘ + scroll (and trackpad pinch) zoom the workspace; Ctrl/⌘ + 0 fits the board when the browser itself is at 100% (if the page is zoomed, Ctrl/⌘ + 0 still restores browser zoom). Scroll pans the board when it overflows and no cell is selected; a selected cell still zooms that photo. Drag an image to pan inside its cell; drag the mat or empty stage to move the board. Zoom out / percentage / zoom in sit at the bottom-left of the stage (hidden at 100% fit, revealed on hover of that corner or whenever the board is zoomed; always visible on touch). Clicking the percentage fits to window.
- Per-cell pan / zoom, rotate & flip (eager bitmap bake in a Web Worker), drag to swap cells
- Drag shared gutters to resize tracks without changing image count
- Style: spacing, corner radius, per-side borders, background color or image
- Aspect ratio: **common** presets (1:1, 3:2, 4:3, 5:4, 16:9, 16:10), **print** sizes (mm pairs with orientation swap), **custom** width × height
- Watermark: on/off, text, size, opacity, rotation, tile or single placement
- Export: high / medium JPG, PNG; clipboard copy with download fallback
- UI: light / dark / system theme; zh-CN / en (vue-i18n)

### Custom layout (`/custom-layout`)

- Grid editor to add, move, and resize blocks, then apply the layout back to the main collage
- JSON panel for power users; draft handoff into the collage session

### Runtime

- Installable PWA shell (`vite-plugin-pwa`) — app assets may be cached; **user photos are not precached**. A new version takes effect the next time you open the app; a blank idle tab may switch immediately, and a tab with photos in memory is never reloaded.
- Image decode and orientation bake run in Web Workers; export draws with Canvas locally

## Tech stack

| Area     | Choice                                                                                 |
| -------- | -------------------------------------------------------------------------------------- |
| UI       | Vue 3, Vue Router, Pinia, Tailwind CSS v4, Lucide                                      |
| Language | TypeScript, vue-i18n, Zod                                                              |
| Tooling  | Vite 8, ESLint, Prettier, Vitest, Husky, lint-staged, pnpm                             |
| Workers  | `imageDecode` / `imageBake` (ES modules)                                               |
| Hosting  | Static SPA — Cloudflare Workers Assets (`wrangler.toml` `[assets]`, `public/_headers`) |

## Requirements

- **Node.js** 22+ (the repo standard is 22; see `.nvmrc`, `.node-version`, and `engines`)
- **pnpm** 12.15.0 (pinned by `packageManager` in `package.json`; lockfile is `pnpm-lock.yaml` — do not mix npm/yarn locks)

## Development

```bash
pnpm install
pnpm dev
```

Open the URL printed by Vite.

| Command                       | Purpose                                               |
| ----------------------------- | ----------------------------------------------------- |
| `pnpm dev`                    | Dev server                                            |
| `pnpm build`                  | `vue-tsc --noEmit` + production build → `dist/`       |
| `pnpm preview`                | Preview production build                              |
| `pnpm lint`                   | ESLint                                                |
| `pnpm format`                 | Prettier write                                        |
| `pnpm format:check`           | Prettier check (no write; used in CI)                 |
| `pnpm typecheck`              | Typecheck only                                        |
| `pnpm test` / `pnpm test:run` | Vitest watch / CI once                                |
| `pnpm icons:pwa`              | Regenerate PWA icons from `public/favicon.svg`        |
| `pnpm run deploy:cf`          | `pnpm build` + `npx wrangler deploy` (Workers Assets) |

CI (GitHub Actions): lint → format:check → typecheck → test → build on `main` / `master` / pull requests.

## Build & deploy

```bash
pnpm build
```

Output directory: `dist/`.

### Cloudflare Workers (Static Assets)

Assets-only Worker — no `main` script. SPA fallback is `assets.not_found_handling = "single-page-application"` in `wrangler.toml`. Cache rules in `public/_headers` (copied into `dist/` by Vite) keep `index.html` / `sw.js` revalidating while hashed `/assets/*` stay immutable. Do **not** add a Pages-style `public/_redirects` SPA catch-all (`/* /index.html 200`) — it conflicts with Workers Assets `not_found_handling` and fails deploy with infinite-loop error 100324. SPA fallback is wrangler-only.

```bash
# Local one-shot
pnpm run deploy:cf

# Or split (recommended for Cloudflare Workers Builds):
pnpm run build
npx wrangler deploy
```

**Cloudflare Workers Builds** (dashboard): set **Build command** to `pnpm run build` and **Deploy command** to `npx wrangler deploy`. Do **not** use `pnpm deploy` — that invokes pnpm's workspace-only built-in and fails with `ERR_PNPM_CANNOT_DEPLOY`. If you prefer a single deploy step locally, use `pnpm run deploy:cf` (must include `run`).

Workers Builds should use **Node 22**. The repo pins this in `.nvmrc`, `.node-version`, and `package.json` `engines`; `packageManager` pins **pnpm 12.15.0**. If the dashboard Build Variables set a different `NODE_VERSION` or `PNPM_VERSION`, change them to match the repo.

The existing Cloudflare Pages project can stay until you cut over the custom domain. Custom domains on Workers require the zone to use Cloudflare nameservers.

Any static host that serves `dist/` and rewrites unknown paths to `index.html` also works.

## Project layout

```
src/
  app/          # Router, plugins, global styles
  pages/        # Route pages (thin composition; import features via public barrels)
  features/     # canvas, layout-editor, custom-layouts, export, images, watermark
  entities/     # Layout schema, session types, gutter geometry
  shared/       # UI primitives, shell layout, libs, workers
  locales/      # zh-CN, en (keep keys in sync)
public/         # favicon, PWA icons, robots.txt, _headers (no _redirects SPA catch-all on Workers)
```

Each feature (and `shared/lib`, `shared/shell`, `shared/ui`) exposes a public `index.ts`. Pages and other features import from those barrels rather than internal file paths. ESLint (`eslint/layer-boundaries.js`) enforces public barrels for cross-slice imports and the layer direction: `shared` stays in `shared`; `entities` import entity barrels or `shared`; features import features, entities, or `shared`.

Layout JSON describes the grid only. Session style, cell images, and transforms live in app state — they are not written into layout files.

## Persistence

| What                                                                 | Where                                         | Lifetime         |
| -------------------------------------------------------------------- | --------------------------------------------- | ---------------- |
| Collage style (spacing, radius, borders, colors, watermark settings) | `fusion:style` in `localStorage`              | Survives refresh |
| Style background image                                               | IndexedDB (referenced from the style payload) | Survives refresh |
| Selected layout template                                             | `fusion:selected-layout` in `localStorage`    | Survives refresh |
| Cell photos / pan-zoom / orientation                                 | In-memory session only                        | Lost on refresh  |
| UI prefs (theme, locale, sidebar collapse, style-panel sections, …)  | `fusion:*` `localStorage` keys                | Survives refresh |

The full inventory of `fusion:*` keys, payload `schemaVersion` values, and the style-background IndexedDB (`fusion-style`) lives in [`src/shared/storageCatalog.ts`](src/shared/storageCatalog.ts).

**Reset styles** clears persisted style JSON and the IndexedDB background so a refresh stays at defaults. Cell images and the selected layout template are unaffected.

**Multi-tab:** style persistence is last-write-wins across tabs — there is no live sync. Prefer one active tab when editing style.

## License

MIT — see [LICENSE](LICENSE).
