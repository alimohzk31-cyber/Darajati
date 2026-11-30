# Darajati 1.0.6 — administration inline editor

The old administration action opened the public listing route and unmounted the dashboard. An unstable navigation callback also retriggered dashboard initialization after parent updates, and transient connectivity errors could send administrators home. The old administration PATCH handler ignored category and media changes.

The edit action now opens one editor immediately after the selected card in listings, pending, rejected and search views. It loads the current record, supports all listing fields, image addition/replacement/removal/order/cover selection and video addition/replacement/removal. Save updates the existing card in memory. Cancel discards selected files before uploading. A failed save keeps the editor and draft; writes are never queued or automatically replayed.

The server saves fields and media associations in a PostgreSQL transaction, locks the record and media, and rejects stale versions. Editing preserves the ID, moderation status, creation and original publication dates. New administration upload routes require an administrator session, same-origin requests and CSRF protection before accepting files. Media ownership checks prevent taking another uploader's or listing's attachments. Removing an attachment does not delete original Storage bytes.

Validation uses the isolated `darajati_qa_20261129` schema and `darajati-qa-media` bucket with generated test records and a temporary QA-only password. Production content is compared read-only with a private backup. Test credentials, backups, screenshots and raw results stay outside Git.

- `scripts/test-admin-inline.mjs --browser`: desktop and mobile browser viewports; complete field/media save and cancel, every category, all moderation states, injected save failure and search editing; assert no main-frame navigation or full administration-list reload.
- `scripts/test-admin-inline-security.mjs`: unauthenticated access, CSRF/origin rejection, protected metadata, stale versions, invalid input, foreign attachments and concurrent media assignment.
- `scripts/test-admin-inline-android.mjs`: complete save/cancel/media cycle in an Android 15 emulator APK against the same QA application code. Debug-only local HTTP support is restricted to `10.0.2.2:3002`; the signed release always uses the official HTTPS origin and disables debugging.
- TypeScript, production builds, Android debug/release lint, APK/AAB signatures, original certificate, bundletool validation and private-material package scan.
- Connectivity fault-injection and transparent-logo/triple-tap regression tests.

Android version: **1.0.6**, version code **7**, unchanged package `com.darajati.app` and original release certificate. No database migration, production test writes, logo changes or paid services are required. Physical handset testing is not claimed: mobile checks use browser viewports and an Android emulator.

Official application: https://darajati.up.railway.app/

Release: https://github.com/alimohzk31-cyber/Darajati/releases/tag/v1.0.6
