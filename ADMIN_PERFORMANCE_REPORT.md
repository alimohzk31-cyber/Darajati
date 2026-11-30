# Darajati 1.0.8 — administration performance

The delay came from serial reachability probes and duplicate session verification after login, nine eagerly requested administration datasets, nine sequential overview SQL queries, per-request session reads followed by writes, and full-dashboard refreshes after mutations. Password verification also used synchronous scrypt on the Node event loop. Supabase's sampled query execution times were 0.042–0.129 ms: database round trips and request orchestration dominated, rather than slow scans.

## Changes

- Preload the administration code on the first logo tap; preserve the three-tap entry and password keyboard.
- Use the successful authentication response immediately to render the functional administration shell. Its recent identity is kept only in memory for up to five seconds; it grants no API permissions. Every protected server request still validates the database session, role and CSRF/origin where applicable. Cold `/admin` entry still verifies its session.
- Remove redundant health probes from authenticated administration requests. Offline writes still fail immediately and are never queued or replayed. The actual request reports server/network errors.
- Load only the active section, apply successful responses independently, coalesce in-flight resource requests, and reject superseded filter responses. Settings/audit logs, reports, sliders and dictionaries are deferred until their sections open. Periodic overview polling is visibility-aware and runs once per minute.
- Preserve scrypt parameters, salts, derived-key length and constant-time comparison; perform verification asynchronously. Combine login reads into one query and successful session/rate-limit/audit writes into one atomic query. Valid foreground session verification/touch takes one query; expired sessions retain expiry handling. No server authentication cache is introduced.
- Return the same overview data with one SQL round trip and a range predicate on creation time. Existing primary/status indexes were inspected with read-only `EXPLAIN ANALYZE`; no unnecessary indexes or database migrations were added.
- Batch media locks/associations/unlinking inside the existing edit transaction, preserving ownership checks, concurrency conflicts, status, identity and original publication time. Approval/deletion update visible rows immediately and refresh summary data in the background. The active section replaces a full nine-dataset reload.
- Use lazy 160-pixel administration thumbnails; preserve private image authorization. Defer public-page refreshes until returning from administration.

## Measurements

Before repair, actual production measurements from the same workstation were:

| Browser viewport / network | Login API response | Successful auth response → visible administration |
|---|---:|---:|
| Desktop, 1280 px | 2017 ms | 2725 ms |
| Phone viewport, 390 px | 5089 ms | 3124 ms |
| Phone viewport, 400 ms latency / 750 Kibit/s download / 250 Kibit/s upload | 1899 ms | 1946 ms |

These are individual end-to-end observations, not a universal latency guarantee. The throttled run having a faster login response than the earlier unthrottled phone run illustrates external network/server variability. Measurements exclude typing time. Post-deployment measurements using the same runner/settings are included in the GitHub release results.

Controlled UI tests keep overview data pending for 2500 ms and require an interactive administration shell within 1000 ms after successful authentication, including the throttled phone viewport. Production-equivalent HTTP compression is enabled in the isolated static test server. The tests click through sections before statistics arrive, verify initial admin requests are only login + overview, and check that unopened sections make no private requests.

## Verification and limits

TypeScript and production builds; desktop/mobile complete edit/save/cancel/image/video tests; CSRF and foreign-media rejection; concurrent attachment locking; direct statistics comparison; idle and absolute expiry; immediate logout revocation; wrong-password progressive delays and lockout; and real-worker CacheStorage/IndexedDB inspection for private administration data.

No production posts, settings, media or database schema are modified by QA. The test schema/bucket and temporary QA credential are isolated; credentials and private results remain excluded from Git.

This release changes hosted web/server code only. Android's signed **1.0.7 / code 8** wrapper is unchanged and receives the new hosted application through its existing update mechanism; no APK/AAB rebuild or reinstall is needed. The original signing key and package remain untouched. Phone performance tests use a mobile viewport/network emulation; physical handset testing is not claimed.

Application: https://darajati.up.railway.app/

Release/results: https://github.com/alimohzk31-cyber/Darajati/releases/tag/v1.0.8
