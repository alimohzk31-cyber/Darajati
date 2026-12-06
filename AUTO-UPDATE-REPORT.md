# Darajati — local automatic update review

Date: 2026-12-06. No GitHub push, Railway deployment, production database change, APK or AAB.

## Findings and cause

The former client compared its entry script with `index.html` fetched using `cache: no-store`. That option does not bypass a Service Worker: the navigation route could still supply its precached shell. The check also depended on controller-event timing and a pending flag, with no distinct release identity. This was a fragile way to determine whether the running document was obsolete.

The previous worker activated immediately and Workbox cleaned the previous shell without coordinating with still-open documents. An old page could subsequently request a removed lazy chunk. The new defensive test reproduced a 404 for an older release asset when no fallback to retained shell caches existed; the fallback was added.

These are source/local-test findings. No destructive public testing was performed. The precise state of a customer's installed app and the Railway edge cache was not inspected, so a single verified production incident cause is not claimed.

## Implementation

- Every Vite build gets a random UUID shared by the client and worker; visible product version remains unchanged at 1.0.
- The client queries its actual controlling worker through MessageChannel. It reloads only when the worker has a different build, and a per-target session guard prevents a reload loop if stale HTML is delivered.
- New shell files install in the background. Worker activation does not itself reload the document. Reload waits for a visible online page without forms, modal dialogs, admin workspace, active voice input, busy elements or focused editing controls.
- Registration checks on startup, focus, visibility restoration and reconnection, plus every 15 minutes while visible/online. Checks are throttled and do not overlap. Ten-second safety retries use local worker messages, not repeated network HTML downloads.
- Build-specific shell caches retain files needed by older open documents. Requests for old JS/CSS can use those retained caches. Cleanup asks every open document for its build, fails conservatively for unresponsive/unknown clients, and deletes obsolete shell caches only after they are no longer needed. A short startup cleanup retry handles recently retired documents.
- Expanded testing caught a cleanup/install race (an outgoing worker could delete the incoming shell). Cleanup now refuses to run during installation/waiting and confirms the active worker's build before deleting caches. The complete three-release test passed after that fix.
- Marketing images retain the existing independent `darajati-marketing-v1` cache and are excluded from shell precaching. API/admin data is not added to shell caches. No user LocalStorage, drafts, favorites, IndexedDB or authentication cookies are cleared by the updater.

## HTTP cache review

The existing production Express configuration already distinguishes immutable hashed JS/CSS from mutable shell metadata. Local requests to the actual production-mode server returned HTTP 200 and `no-cache, max-age=0, must-revalidate` for `/`, `/index.html`, `/sw.js` and `/manifest.webmanifest`. The worker registration uses `updateViaCache: none`. No Railway settings were changed; edge behavior still requires post-approval verification.

## Reproducible tests

Run with the project's Node 22 runtime:

```
node --require ./scripts/node-os-compat.cjs scripts/test-auto-update.mjs
```

The suite creates three actual independent client/worker builds, serves them on loopback port 3012, and switches releases without clearing the browser context or unregistering the worker. It uses headless Chrome at phone and desktop viewport widths. Evidence is in `.test-production/auto-update/results.json`; release build logs and snapshots are retained there.

The full three-release run passed at both 390px and 1280px: two successive upgrades, safe typing deferral, busy second-document retention, old asset access after server replacement, reconnect, offline page reopen, LocalStorage/IndexedDB/cookie preservation, no refetch of all 20 previously cached marketing images, and eventual obsolete-shell cleanup. Updating after every page had been closed also passed. A supplemental run using those same builds passed all cases again, including a visibility-event simulation which deferred reload while hidden and applied it on return. This was a controlled document-visibility simulation, not OS background suspension.

All three production client/worker builds, final TypeScript verification and `git diff --check` passed. Vite printed existing configuration/deprecation warnings; builds exited successfully.

## Limits and release verification

- No physical phone installation, iOS lifecycle test, real Android installed-PWA test or complete browser-process restart was performed. Mobile viewport tests exercise the actual worker in desktop Chrome; they do not establish device-specific behavior.
- Busy-form protection was tested with editing and a synthetic busy form in a second document. A real image upload was not interrupted experimentally. The actual posting UI remains covered by its existing form/modal guards; backend upload behavior was not changed.
- A synthetic cookie was preserved. A real production administrator session was neither used nor altered; updater code does not change auth or server permissions.
- Offline clients cannot discover a new release until connectivity returns. Operating systems may suspend background work; checking resumes when the app becomes active. Network/browser failures retain the current offline shell.
- Very old documents which cannot report their build intentionally delay shell cleanup. This conserves compatibility at the cost of temporary disk usage.
- Existing clients must first receive this worker/client update through their current registration mechanism. Permanent rollout to users cannot be confirmed before an approved deployment and tests on affected installed devices. Native Android binary updates are outside this PWA update mechanism.
- A full post-deployment acceptance test should verify installed Android/iOS devices, actual image uploads, background/foreground transitions, server headers and successive releases. Publication remains unapproved.

## Backup and references

Relevant pre-edit sources, including the previous local home changes, were copied to `.test-production/update-system-backup-20261206-065840` (10 files). No secrets were copied into this report.

Lifecycle references: [MDN updateViaCache](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/updateViaCache), [Service worker lifecycle](https://web.dev/articles/service-worker-lifecycle).
