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
