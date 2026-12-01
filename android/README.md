# Darajati Android

Android-only package: `com.darajati.app`, version `1.0.10` (versionCode `10`), minimum Android 8.0 / API 26, target API 36.

This native Android container opens the existing HTTPS application at https://darajati.up.railway.app/. The web app, Railway API and existing Supabase database remain authoritative. No database key, admin credential, environment file or server code is bundled. This is not an iOS or Capacitor build.

The original same-origin Service Worker and IndexedDB implement offline browsing and automatic refresh after reconnection. An initial online visit is required to populate the cache. Administration, publishing and uploads still require the live server; original restrictions on offline video and queued writes remain in effect.

The wrapper supports multiple image selection, video selection, full-screen video, secure same-origin cookies, external HTTPS links, telephone dialer, email and Android back navigation. Only INTERNET and ACCESS_NETWORK_STATE permissions are requested. It does not request contacts, location, call, camera or broad storage access. TLS errors are never bypassed, cleartext and file access are disabled, and WebView debugging is disabled in release builds.

## Build on this Windows computer

Run `powershell -File scripts/build-android.ps1` from the main project. Java 21 and the Gradle wrapper are used locally; the helper avoids the Windows Java command-line issue with Arabic folder names. `android/local.properties` points at the installed Android SDK and is ignored by Git.

The helper decrypts the signing password using Windows DPAPI for the current Windows account. Private signing files are inside `private-signing/android`; a verified, separate private backup is in `private-backups/android-signing/original-20261129`. Both directories are excluded from Git and Docker. Never replace the key for an update. Before reinstalling Windows or changing computers, export its password privately to a password manager and keep an offline copy of the original key. A second directory on the same disk does not protect against disk failure.

Outputs: `release/android/Darajati.apk` and `release/android/Darajati.aab`. Both use the same original release/upload certificate. Always increment versionCode for future store updates. If Google Play App Signing creates another distribution key, keep the direct/Uptodown signing key and document Play's distribution certificate separately.

`scripts/build-android.ps1 -DebugOnly` builds a separate `.debug` application for automated WebView inspection. This variant must not be published. Release packages have WebView debugging disabled.

Store acceptance is subject to store review and account requirements, not just successful signing. Publishing requires the owner's developer account, verified contact details, an approved public privacy policy, accurate Data safety/content-rating declarations and store graphics. Do not pay registration fees or submit unverified policy answers automatically.
