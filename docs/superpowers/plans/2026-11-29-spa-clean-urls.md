# SPA Clean URLs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Convert the multi-page JMFoodies front end to a vanilla-JS SPA with clean URLs, instant in-app navigation, Cloudflare Pages deployment config, CI, and deployment docs.

**Architecture:** Keep the existing page renderer functions. Replace the one-shot router with a reusable `renderRoute()` driven by `history.pushState`/`popstate`. Intercept internal links globally. Cache the signed-in user once, reuse the Realtime channel, register the Escape handler once, and wrap route changes in the View Transitions API. Static `.html` entry files stay in the repo as direct-load fallbacks; a Cloudflare/Netlify `_redirects` catch-all maps extensionless paths to `index.html`.

**Tech Stack:** Vite 7, vanilla JS, Supabase JS, Cloudflare Pages. No new dependencies. No framework. No RLS/schema changes.

**Spec:** conversation approval 2026-11-29 (SPA + clean URLs + Cloudflare + CI + DEPLOY.md).

## Global Constraints
- Stack unchanged: Vite 7 + vanilla JS + Supabase.
- No `.env` reads/writes in committed code beyond the existing VITE_ vars.
- RLS and `create_booking` RPC untouched.
- `npm run build` must stay green; `npm run test:db` must stay 22/22.
- No push or merge without explicit confirmation.

---

## Task 1: Router core in `src/main.js`
- Modify `src/main.js:8-10` (`path`, `isAdminPage`, `page`) to mutable `let`.
- Replace the bottom IIFE (currently lines 1957-1984) with `async function renderRoute()` plus a serialized render queue.
- Add global click interceptor + `popstate` listener + `navigate(url)` helper.
- Wrap render in `document.startViewTransition()` when available and motion is allowed.
- Verify: `node --check src/main.js`, `npm run build`.

## Task 2: Remove repeated network work in `src/main.js`
- Add module-level `cachedUser`, `cachedUserAt`, `notificationChannel`.
- `getUser()` caches result for 5 minutes; expose a cache clear on sign-out.
- `requireAdmin()` uses `user.role` from the cached profile instead of a second `profiles` select.
- `shell()` removes the previous Realtime channel before subscribing.
- Move the `document` keydown Escape listener out of `renderFrame()` to module scope.
- Verify: build green, no duplicate listener/channel on repeat renders (code inspection).

## Task 3: Extensionless internal links
- Replace all internal `/path.html` links in `src/main.js` and `src/home-page.js` with `/path`.
- Keep `replace(/\.html$/, '')` in the router so old bookmarks still work.
- Verify: grep shows no `.html` in rendered hrefs; build green.

## Task 4: Deploy config
- Create `public/_redirects` with `/*  /index.html  200` (Cloudflare + Netlify).
- Create `vercel.json` with a catch-all rewrite for Vercel fallback.
- Keep `vite.config.js` multi-entry so old `.html` URLs still load directly.
- Verify: `npm run build`, confirm `dist/_redirects` exists.

## Task 5: CI
- Create `.github/workflows/ci.yml`: checkout, Node 20, `npm ci`, `npm run build`; run `npm run test:db` only when `SUPABASE_DB_URL` secret exists.
- Verify: YAML parses (manual inspection); build/test commands already verified locally.

## Task 6: DEPLOY.md
- One-page guide: Cloudflare Pages (primary), Netlify, Vercel; env vars; Supabase SQL script order; custom domain; client handoff checklist.

## Task 7: Final verification
- `npm run build`, `npm run test:db` (22/22), `node --check src/main.js`.
- Confirm `_redirects` in `dist/`, no `.html` in nav hrefs, detector clean on src.
- Commit each green task separately.
