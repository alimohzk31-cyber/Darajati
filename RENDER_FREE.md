# Darajati on Render Free — prepared, not publicly deployed

Production data and media have been migrated to the linked Supabase project. Keep the original SQLite backup private. Node.js now uses PostgreSQL only; its local filesystem is temporary upload scratch space.

1. Review `IMPLEMENTATION_REPORT.md` and the isolated QA results before publishing.
2. Publish the reviewed source to the intended repository/branch without `.env`, private backups or test profiles. `docs/` remains the previously published static-only build and is not the Render production bundle.
3. Create a Render Blueprint from `render.yaml` and confirm the service plan is **Free**. The configuration requests no paid database or disk. Automatic deployment is off.
4. Set `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and the final HTTPS `APP_URL` using Render secret environment variables. Copy their values privately from the local `.env`; never paste them into a public issue or frontend build variable. The runtime database credential is the restricted `darajati_server` login, not `postgres`.
5. Leave `VITE_API_BASE_URL` and `CORS_ORIGINS` empty for the recommended single-origin deployment. Render injects `PORT`. Existing admin credentials remain in PostgreSQL; startup never resets the PIN from the environment.
6. Render builds the included Node 22 Dockerfile using `npm ci` and `npm run build`. It serves both `dist/` and `/api` through Node.js. `/api/health` checks the real database.
7. Verify the public app, administration, upload and PWA installation only after the public deployment is approved.

Free services sleep during inactivity and have usage limits. A cold request may need time to wake the Node service. The app retains public cached browsing data while the backend is unavailable; writing remains disabled until health checks succeed. Supabase's Free quotas and inactivity pausing still apply. No subscription or public deployment has been created by this implementation.

## Backups and recovery

`npm run backup -- private-backups/<unique-name>` exports a repeatable-read PostgreSQL snapshot plus the private media objects and checksums. It does not export runtime secrets. For a coordinated database/media recovery point, prevent uploads and moderation while taking the backup. The pre-migration backup additionally contains the original SQLite database, original source, original server configuration and all original uploads.

Do not restore SQLite as the live database after accepting PostgreSQL writes. A rollback after real traffic must preserve and reconcile PostgreSQL changes first. Never rerun the import over nonempty, divergent tables; the migration refuses to overwrite them. Configure `SUPABASE_CLI` and `SUPABASE_LINKED_WORKDIR` for the local CLI tooling; neither is a runtime dependency.

## Future Capacitor builds

`capacitor.config.ts` sets `webDir: dist` and the app identity. Build the web bundle with the deployed HTTPS API URL in `VITE_API_BASE_URL`, then add the Android/iOS projects using Capacitor tooling. Add only the actual native origins to the backend allowlist, and verify cookie/auth behavior on devices. IndexedDB provides local browsing snapshots; native bundles provide the app shell. Android APK and iOS binaries were not built or device-tested in this task.

The public Supabase CA certificate is included for strict database TLS verification. Its SHA-256 is `700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7`; it is public trust material, not a secret.
