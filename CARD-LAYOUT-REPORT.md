# Single-row listings and shared-image repair — 2026-12-03

The 1+3 feed is replaced with one full-width horizontal card per row. Home, category, search, near results and favorites use the same card: image on the right, title/model/location/orange price/publication date alongside it, and a favorite button on the left. Card and image dimensions are consistent at each viewport size. Existing chronological ordering and load-more behavior remain.

The missing-image diagnosis reproduced a real HTTP 403: one image was referenced by an approved listing and a rejected listing, while `media_assets.listing_id` pointed to the rejected listing. The old access check therefore denied an actually published image. Access now checks exact image/video references in currently approved/sold listings. Media associations continue to govern private owner access; an association alone cannot make an unreferenced image public. No customer record, image URL or Storage object is rewritten.

Validation before deployment:

- Production client/server build, TypeScript and secret/artifact checks passed.
- Real Supabase QA records rendered as equal single rows at 320, 390, 768 and 1280 pixels, in light and dark modes; right images, left favorites, dates, decoded images and no horizontal overflow verified.
- Regression test reproduced a published/rejected shared-image association and verified public originals/480/960 thumbnails, denial of a stale unreferenced image, and access revocation after removal of the final published reference, including warm thumbnail bytes.
- All six unique QA photos decoded in their original, 480 and 960 forms (18 responses). Saved row cards and images reopened Offline. Failed thumbnail/original requests recovered automatically.
- Original production records matched the pre-edit backup. Genuine live customer additions were retained.

Only card markup, card layout rules, listing containers and media access checks changed. Logo, masthead, twenty-slide campaign, category navigation, bottom navigation, install control, themes, price conversion, three-image cap and publishing/moderation improvements remain. Public version is still 1.0. No new service, APK or AAB was created. Source backup is retained privately under `private-backups/cards-*`.

The attached reference image was not visible in the request, so the implementation follows its written card requirements. Post-deployment results are provided in the final handoff.
