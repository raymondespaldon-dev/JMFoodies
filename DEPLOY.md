# Deploying JMFoodies

The app is a static Vite build (`dist/`) plus a Supabase project. Hosting cost starts at **$0**; you only pay for a custom domain if you want one.

## 1. Prepare the build

```powershell
npm install
npm run build
```

Two browser-facing environment variables are required at **build time**:

```
VITE_SUPABASE_URL=https://<your-project>.supabase.co
VITE_SUPABASE_ANON_KEY=<your publishable/anon key>
```

Never put a `service_role` key, DB password, or `SUPABASE_DB_URL` in a frontend variable.

## 2. Supabase (do this first)

1. Create a free Supabase project.
2. In the SQL Editor, run these in order:
   `database/01_schema.sql`, `02_functions.sql`, `03_policies.sql`,
   `04_seed.sql`, `05_booking_rpc.sql`, `06_price_guard.sql`,
   `07_status_guard.sql`, `08_financial_management.sql`, `09_add_package.sql`.
3. Enable email auth and add your deployed domain to Auth redirect URLs.
4. Promote one account to admin with the SQL in `docs/runbook.md` §6.

`SUPABASE_DB_URL` is **test-only** and must point to a staging/dev database. CI uses it only when configured as a repository secret.

## 3. Deploy (Cloudflare Pages — recommended)

1. Push this repo to GitHub.
2. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Build settings:
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Environment variables: the two `VITE_` values above.
4. Deploy. `public/_redirects` is copied to `dist/_redirects` and maps every
   extensionless route (`/admin/dashboard`, `/packages`, …) to `index.html`, so
   deep links and refreshes work.
5. Add a custom domain under **Custom domains** (SSL is automatic).

Free tier: unlimited static requests/bandwidth, 500 builds/month, commercial use allowed.

## 4. Other hosts (portable)

- **Netlify**: same build command/output and the same `_redirects` file. Note that
  new free accounts use a 300-credit/month meter; at zero, sites pause.
- **Vercel**: `vercel.json` already contains the catch-all rewrite. Hobby plan is
  for non-commercial use only — use Pro for a client site.

## 4a. Cloudflare Pages vs Vercel (reconciliation)

Both hosts serve the same Vite `dist/` output. SPA deep links are handled
differently per host, and the two configs must stay in sync:

| Concern | Cloudflare Pages | Vercel |
|---|---|---|
| SPA fallback | `public/_redirects` (`/* /index.html 200`), copied to `dist/_redirects` | `vercel.json` rewrites (`/(.*) -> /index.html`) |
| Static assets | File-first: `_redirects` only applies when no file matches | Filesystem check before rewrites |
| Config file consumed | `_redirects` (also Netlify) | `vercel.json` (Vercel ignores `_redirects`) |
| Build env vars | Dashboard -> Environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) | Project settings -> Environment variables (same two) |
| HTTP status on deep link | 200 (rewrite, not redirect) | 200 (rewrite) |

Drift to watch for (keep both columns aligned):

- `vercel.json` previously used an extension-excluding regex (`/((?!.*\\.).*)`);
  reconciled to catch-all `/(.*)` to match Cloudflare's `/*`.
- Cloudflare relies on file-first serving; if you switch to a host that does NOT
  check files first, the catch-all would shadow assets - keep the host's
  file-first behavior or add explicit asset rules.
- Env var names must be identical across hosts (only the two `VITE_` values).
  Never add `SUPABASE_DB_URL`, `service_role`, or DB passwords to either host.
- Deep-link smoke test: open `/login`, `/packages`, `/booking`,
  `/admin/dashboard` directly and refresh; all must return 200 without a 404.

## 5. Client handoff checklist

- [ ] Client owns the Supabase project and the Git repo.
- [ ] Two `VITE_` env vars set in the host, nothing else.
- [ ] SQL scripts run in order; admin account promoted.
- [ ] Custom domain + Auth redirect URL configured.
- [ ] `npm run build` and `npm run test:db` green (currently 31/31 SQL tests; CI badge on the repo).
- [ ] `SUPABASE_DB_URL` secret, if set, points to **staging**, never production.
  CI enforces this via the production-URL guard (fail closed) and the **31/31 test-count gate** (`grep -q '\[test:db\] 31/31 passed'`), plus a **19-HTML-page build** (`npm run build`).

## 6. Verifying a deployment

Open `/login`, `/packages`, `/booking`, and `/admin/dashboard` directly (deep links),
refresh each one, and use browser back/forward. All should load without a 404.
