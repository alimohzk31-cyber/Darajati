# Darajati website / PWA performance update — 2026-12-03

The price entry and public display use thousands of IQD; API/database values remain IQD. Existing stored prices are unchanged. Old local drafts are converted once using a unit marker. New listings accept at most three images; historical images are retained.

Image compression runs in a worker with bounded memory and a compatibility fallback. Selected images preview immediately and remain available for manual retry after upload failure. Upload percentages measure actual browser-to-server bytes; 100% is followed by a separate permanent-storage confirmation. Success is shown only after the listing transaction commits. Offline writes are never queued or replayed.

Storage uploads run concurrently with a limit of three. Media ownership checks and associations use batched SQL while retaining row locks. Admin authentication is reused only inside the same HTTP request; every subsequent request checks the database. Deletion and its audit entry commit together. Moderation updates the affected list/search item after server confirmation and guards repeated actions.

## Measured results

Three repeated real requests against the same isolated QA schema in the existing Supabase database and QA Storage bucket; local Node 22 production build. Median elapsed milliseconds, including network and database/storage confirmation:

| Operation | Before | After | Reduction |
|---|---:|---:|---:|
| Upload three 2400×1800 JPEGs | 2850 | 952 | 67% |
| Create listing | 3824 | 2770 | 28% |
| Approve listing | 1550 | 1280 | 17% |
| Delete listing | 766 | 499 | 35% |

These measurements are specific to the test connection, not a guarantee for every device or mobile network. The upload sample is a synthetic image, not a photographic quality benchmark.

## Verification

- Production client/server build and TypeScript checks passed; artifact scan found no application secrets or SQLite runtime.
- Real browser workflow passed: 10/60/100 entry, 60 → 60000 IQD, four selected images capped at three, upload failure/manual retry, draft retention, no reconnect replay, repeated clicks producing one record, confirmed success, stored image decoding, service creation/approval and server-side image limit.
- Security workflows passed: foreign ownership denial, legitimate owner edit, duplicate-content and concurrent-upload protection, concurrent moderation protection, password restrictions and rate limits.
- Image validation passed, including corrupt files, MIME/extension mismatches and removal of trailing injected data.
- PWA installation/update and cold Offline reopening passed. Twenty-slide lifecycle, reduced motion and offscreen pause passed. Repeating 1+3 layout passed at 320, 360, 390, 430, 768 and 1280 pixels.
- The older admin-shell benchmark exceeded its one-second budget under throttling (about 1.4 seconds); it is not counted as a pass. Mutation timings above are measured independently.
- The remote QA schema initially lacked the existing maintenance migrations and had an old two-slide dataset. Only QA was brought up to the migrations already present in production; security and service checks then passed.
- Original production listings, prices, categories, sliders, media records, synonyms and settings matched the pre-edit backup. Live customer additions were retained.

Backup: `private-backups/performance-20261203-full` contains database snapshots and 39 verified Storage objects; a separate pre-edit source archive is retained under `private-backups/performance-*`. Private material is excluded from Git/Docker. Public version remains 1.0. No APK/AAB or new paid service was created.

## Deployment and live checks

Source commit `ed9c709` was pushed to `supabase-offline` and deployed successfully to the existing Railway service (`responsible-fulfillment` / `Darajati`, deployment `8a8c87ca-e8cc-4199-a168-a750ddf9a8f3`). Official URL: https://darajati.up.railway.app/.

Live browser checks passed after deployment: database health, the new price unit and three-image counter, twenty campaign slides, visible version 1.0, and saved listings reopening in Offline mode. No browser exceptions were reported. Original production data still matched the backup; three genuine new listings and nine media records added during the work were retained.

The same throttled public-site probe measured cold home rendering at 6.36 → 5.05 seconds on weak 3G and 3.42 → 2.99 seconds on weak 4G; ready cached home at 0.48 → 0.42 / 0.48 → 0.40 seconds. The first-card image on weak 3G took 8.07 → 9.67 seconds, and on weak 4G 4.08 → 4.17 seconds. The live catalogue grew during the work and its first image changed, so these are observational readings rather than a controlled image-speed comparison. The controlled mutation results above use identical fixtures.
