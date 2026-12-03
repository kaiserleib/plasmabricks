# T19 — PWA and GitHub Pages deploy
Status: todo
Wave: 4 · Depends on: T18

## Goal
Installable, offline-capable web app, deployed by GitHub Actions to Pages.

## Owns
`tools/pwa/**`, `public/**`, `.github/workflows/pages.yml`, `vite.config.ts`, the `<head>` of `index.html`, `tests/pwa.test.ts`.

## Read first
`../captain-blastroid/tools/pwa/` (vite plugin generating icons from sprites as PNGs and a service worker with a precache manifest), `public/manifest.webmanifest`, `.github/workflows/pages.yml`, `tests/pwa.test.ts`, and how `registerServiceWorker` in `src/platform/select.ts` is called from `main.ts`.

## Requirements
- Port the PWA plugin. Icons are generated in code: a neon brick stack with a ball and a plasma swirl on the void background (square, maskable, apple-touch, favicon). No image files in the repo.
- `manifest.webmanifest`: name "Plasmabricks", portrait, fullscreen, theme/background `#0d0221`.
- Service worker precaches the build; cache name versioned by build hash so deploys update.
- Call `registerServiceWorker()` from `main.ts` (one line).
- `.github/workflows/pages.yml`: on push to `main`: `npm ci`, lint, test, build, upload `dist`, deploy with the Pages actions (same versions as the sibling).
- `base: './'` stays so it works under `/plasmabricks/`.

## Acceptance criteria
- [ ] `npm run build && npm run preview` serves an installable app (manifest valid, SW registers, second load works offline)
- [ ] Workflow file present and consistent with package scripts
- [ ] build, test, lint pass; committed

## Out of scope
Pushing or enabling Pages (the coordinator does that).

## Contract changes
