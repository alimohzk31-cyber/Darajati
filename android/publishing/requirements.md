# Publication preparation and remaining owner information

Prepared package: `com.darajati.app`, versionName `1.0.0`, versionCode `1`, targetSdk 36, minimum API 26.

- Direct installation/Uptodown file: `release/android/Darajati.apk`.
- Google Play upload file: `release/android/Darajati.aab` (not directly installable).
- Listing draft: `android/publishing/listing-ar.txt`.
- Store graphics and Android screenshots: `release/android/store-assets`.
- Signing certificate and private key backup: see `android/README.md`; never upload the private signing directory to a store.

For updates to work across direct APK/Uptodown and Google Play with this same application ID, the Play distribution signing certificate must match the APK certificate. When enrolling in Play App Signing, use the existing original app-signing key through Google's official encrypted PEPK import flow if cross-store updates are required. Do not casually let Play generate a different distribution key, and never upload the raw keystore/password to a web form. A separate Play upload key can be created later without replacing the original distribution key.

Owner information still required: existing verified Play Console/Uptodown developer accounts, public support email, approved public privacy-policy URL, developer legal identity/contact details, intended age audience and countries, and truthful content-rating/Data safety answers. Do not invent these, create a paid account, or accept a fee without owner approval.

Google Play may require personal accounts created after November 13, 2023 to complete a closed test with 12 opted-in testers for 14 consecutive days before production access. A local emulator test does not satisfy this. Confirm the requirement shown in the owner's actual Console.

## Data safety review based on the existing implementation (draft, not submitted)

The application loads the owner's website over HTTPS using Android System WebView. Existing listing data may contain public seller phone numbers, province/area, descriptions, photos and video. Publishing sends user-selected content to Railway/Supabase. Uploaded media and listing visibility follow the existing moderation/ownership rules. Reporting sends a report and optional details. Admin login uses secure HttpOnly cookies; server audit/security records can include IP address, user agent, session and timestamps. Visit analytics records a generated visit/session identifier. Public listing snapshots/images, preferences, favorites, drafts and ownership information may be stored locally according to the existing web app. Offline stores and service-worker caches must exclude admin sessions and private API responses.

Native permissions are INTERNET and ACCESS_NETWORK_STATE; the wrapper does not read contacts, precise GPS, camera or broad media storage. Android's document chooser grants access only to selected files. Calls use the dialer, and external WhatsApp links open another app/browser. There is no native advertising SDK or native billing integration in this package. Whether any listing/slider content constitutes advertising must be declared accurately by the owner.

The owner must confirm retention/deletion procedures, public privacy-policy contact information, data-sharing/processor roles, intended users/age rating, and any account/data deletion requirements. Existing UGC reporting/moderation does not automatically guarantee that every store UGC policy requirement is satisfied; review the actual store checklist before submission.

## Official references

- Target API: https://developer.android.com/google/play/requirements/target-sdk
- Signing: https://developer.android.com/studio/publish/app-signing
- Play testing: https://support.google.com/googleplay/android-developer/answer/14151465
- Uptodown publishing: https://support.uptodown.com/hc/en-us/articles/4424141383181-Basic-guide-to-register-and-publish-apps-on-Uptodown
- Uptodown submission: https://support.uptodown.com/hc/en-us/articles/360053260491-How-to-publish-an-app-on-Uptodown

Signing and a successful local build do not constitute store publication or guarantee approval. No policy draft should be represented as an approved legal/privacy policy.
