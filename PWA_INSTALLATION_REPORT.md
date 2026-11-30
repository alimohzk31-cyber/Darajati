# Darajati 1.0.7 — installation and updates

The home-page install action installs a **PWA**, not the separately distributed Android APK. The previous component could overwrite its Android/WebView installation result when display mode changed, forgot browser install confirmation after remount/restart, listened too late for early install events, and called `getInstalledRelatedApps()` without declaring related apps. A real Chrome installation test additionally established that the related PWA ID must be its fully resolved URL; a relative related ID did not detect the installed app on desktop Chrome.

Installation detection now starts before asynchronous application initialization. It checks installed display modes, iOS standalone, legacy WebView and an explicit `DarajatiAndroid/<version>` user agent, and verified related PWA/Android identities. Confirmed installation persists as a small local hint, while a fresh browser installability event can correct a stale hint after uninstall. Dismissed prompts have a seven-day cooldown. Prompts are single-use and are never opened automatically. Storage failure or an unsupported detection API does not break browsing.

The existing production manifest **id `/`, start_url `/`, scope `/`**, origin, icons and Android package `com.darajati.app` remain unchanged. `related_applications` declares the resolved PWA identity and original Android package; `prefer_related_applications` stays false. Android declares its relationship to the official website. There is no fabricated Play Store listing.

The stable `/sw.js` worker checks for updates on registration, return to the app, connectivity recovery and hourly while visible, with checks coalesced by a one-minute throttle. HTTP revalidation is explicit for the worker, manifest and HTML. A new worker activates automatically; it does not force-reload a form or administration edit. The updated shell is used on the next launch/navigation. Public offline data and media caches are preserved, APIs remain network-only and offline writes are never queued. No Supabase changes are required.

## Update mechanisms

- **PWA:** browser-managed install/manifest/icon maintenance and Service Worker content updates; deleting and reinstalling is unnecessary.
- **APK:** hosted web content updates through the same web origin/worker. Native binary changes require installing a newer APK over the existing app with Android approval, or a store-managed update if distributed through a store. A website cannot silently replace a sideloaded APK. Version 1.0.7 / code 8 uses the original signing key, so an in-place upgrade preserves its identity and data.
- **AAB:** signed publishing artifact; it is not directly installable on a phone.

## Verification

`scripts/test-installation.mjs --test` covers all installed display modes, display-mode transitions, old/new APK identifiers, verified and unrelated app detection, event races, accepted/dismissed prompts, reopen/uninstall hints, a real worker upgrade without document reload and a cold offline reopen. It uses a local static server and synthetic API data, with no database connection or production writes.

`scripts/test-pwa-installed.mjs` installs a real PWA in a separate Chrome profile, verifies standalone launch and native browser related-app detection, upgrades its worker while preserving OS registration, closes/reopens it and restarts Chrome while retaining installation and storage. It removes only that local test installation afterward. Local tests map the related identity's origin to localhost while retaining `/` as its ID and scope.

`scripts/test-android-installation.mjs` verifies an in-place signed APK upgrade, unchanged first-install time and application data directory, absence of the install button, and persistence of the launcher/activity and app after an Android emulator reboot. Native package signatures, certificate continuity, Android lint and AAB validation are checked separately.

Physical phone and iOS installation/reboot testing are not claimed. Android checks use an Android 15 emulator; real PWA installation uses desktop Chrome. Browsers without related-app detection cannot reliably enumerate installations in another browser/profile. OS or browser removal/clearing app data is outside a site's control.

Reference: [Chrome installation detection documentation](https://developer.chrome.com/docs/capabilities/get-installed-related-apps).

Application: https://darajati.up.railway.app/

Release: https://github.com/alimohzk31-cyber/Darajati/releases/tag/v1.0.7
