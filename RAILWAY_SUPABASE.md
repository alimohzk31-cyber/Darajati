# Railway: Supabase production branch

Deploy `supabase-offline` from `alimohzk31-cyber/Darajati`, with the repository root as the root directory. `railway.json` selects the checked-in Dockerfile, `npm start`, and `/api/health`. Do not deploy the older SQLite branch or use the static `docs/` directory.

## Dependency repair

The older source requested `esbuild ^0.25.0`, which cannot satisfy Vite 8.3.8's optional peer dependency `^0.27.0 || ^0.28.0`. The Supabase migration already upgraded esbuild; this repair pins Vite 8.3.8, its React plugin 6.3.0, and esbuild 0.28.2 together in package.json and package-lock.json. Use `npm ci`, without force or legacy-peer-deps. An error reporting esbuild 0.25.12 means the build is using older manifests: check Railway's branch and deployment commit.

Docker explicitly installs development dependencies during its build stage because the server bundler and PWA tooling need them, even when NODE_ENV=production is supplied. The runtime stage uses Node 22, removes development/optional dependencies, runs as user `node`, and retains the existing PostgreSQL certificate and PWA assets.

## Variables

Import the local ignored `railway.env` into Railway Variables privately. It contains existing Supabase connection values copied from render.env; it is excluded from Git and Docker. Never use a VITE_ prefix for credentials.

| Key | Value/source |
| --- | --- |
| NODE_ENV | production |
| DATABASE_URL | Existing restricted Supabase runtime connection, from railway.env |
| SUPABASE_URL | Existing project, from railway.env |
| SUPABASE_SERVICE_ROLE_KEY | Existing server-only key, from railway.env |
| SUPABASE_MEDIA_BUCKET | Existing bucket, from railway.env |
| SUPABASE_CA_PATH | supabase-root.crt |
| APP_URL | Actual generated public HTTPS Railway domain, without a trailing slash |

Railway supplies PORT; the server listens on it. Generate the public domain and set APP_URL before testing admin requests. Keep VITE_API_BASE_URL and CORS_ORIGINS unset for same-origin hosting. Do not set DATABASE_SCHEMA, ADMIN_PIN, DATABASE_PATH, or UPLOADS_DIR: existing production data and admin credentials remain authoritative. Do not run a migration or import over existing Supabase data. No volume or new database is needed.

This repair does not create a Railway service or authorize a paid plan. Use only the account's available free allocation; no plan upgrade is required by these source changes.

## Verification on 2026-11-29

- Clean `npm ci --include=dev` succeeded under Node 22.23.5, with no force or legacy-peer-deps. `npm ls vite esbuild @vitejs/plugin-react` found the compatible versions above without invalid peers.
- TypeScript checking and the production client/server/PWA build passed. Existing bundle-size and future Vite/PWA configuration deprecation warnings do not prevent the build.
- A real NODE_ENV=production process passed Supabase health, public routes, PWA artifacts, and unauthenticated admin rejection.
- Isolated Supabase QA passed image upload/privacy, valid WebM upload, admin login/moderation/CSRF, CRUD, server restart persistence, browser Online/Offline, cold offline startup, automatic reconnection, withdrawn-record reconciliation, backend outage/recovery, bounded media caching and no uncaught browser errors. Production table counts remained unchanged.
- Read-only comparison with the original SQLite backup confirmed every original column in all 14 tables. The verifier now uses Node 22's built-in SQLite reader instead of requiring the optional native better-sqlite3 build on Windows. Production runtime remains PostgreSQL-only.
- Docker is unavailable locally. The production Docker build and runtime artifact/non-root/private-file checks passed on GitHub Actions: https://github.com/alimohzk31-cyber/Darajati/actions/runs/46255996916 (configuration commit 0229340).

Local detailed results are in `.test-production/railway-production-smoke.json`, `.test-production/railway-docker-ci.json`, and `.test-production/integrated/{results,offline-navigation,final-cold,migration-verification}.json`. These private test outputs are not committed. One initial browser run timed out waiting for networkidle after reload; the test now waits for DOM loading and explicitly checks the reconciled IndexedDB snapshot, and the rerun passed.

The existing public service is https://darajati-production.up.railway.app in project responsible-fulfillment, service Darajati. Its source branch is supabase-offline. Keep APP_URL aligned with that domain and PORT aligned with its 8080 target port.

## Connectivity recovery repair

The connectivity regression test reproduced a false Offline warning with a healthy health response delayed by 5.5 seconds. Health probes previously timed out after 3.5 seconds and overlapping results could overwrite newer successful requests. A brief browser disconnect also updated React without updating the shared API state, so reconnecting could leave the warning stuck.

The client now shares in-flight health probes, uses a 15-second health deadline and 30-second read deadline, ignores older probe failures after newer API success, validates JSON responses, and confirms individual request failures with a real uncached health check. Browser Offline events update the shared state. Writes are never automatically replayed. Real health failures still switch to read-only cached browsing, and successful recovery refreshes data and removes the warning.

API responses explicitly prohibit HTTP caching; the service worker continues to use network-only API requests and IndexedDB retains public browsing snapshots. CORS exposes the live-health marker only to allowed origins. `npm run test:connectivity` tests delayed health/data responses, concurrent probes, stale failures, real 503 outages and rapid reconnects in a fresh browser. Set TEST_BASE_URL to run the same tests against a deployment.
