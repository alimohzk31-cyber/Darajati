# Price units and home governorate correction — 2026-12-03

The previous display divided every `price_iqd` value by 1000. Historical data actually contains both full-IQD amounts (for example 800000) and shorthand amounts entered as thousands (350, 800, etc.). There was no stored unit marker, so a blanket division rendered 350 as 0.35 thousand.

`listings.price_unit` now explicitly identifies the stored unit. Eight historical rows were individually reviewed against their descriptions and the private backup. Their unit annotation is guarded by ID, creation date, last-update date and original amount. No price number, description, date, media link or customer identity is rewritten. New rows default to full IQD. A canonical API amount plus an explicit IQD marker prevents repeated conversion; unchanged owner/admin price saves retain the original stored number and unit. Sorting, filtering, suggestions, cards, details, administration and Offline use the same interpretation.

Old Offline snapshots without unit metadata use only the exact reviewed identities/dates/amounts, never an amount threshold. Canonical snapshots carry an explicit unit marker. Old unmarked add drafts require price re-entry rather than silently guessing their unit.

The home governorate picker and its wrapper/styles are removed. Home browsing ignores a previously saved governorate and requests all governorates; the menu remains. The category governorate filter and the governorate field in the add form remain available.

Validation on the real isolated Supabase QA schema:

- UI entry 350 saved 350000 IQD; 350, 800, 60, 100 and 1,500 displayed correctly in cards/details across bicycles, services and parts.
- Historical raw 350 with the thousands marker read as 350000 IQD without repeated multiplication. Unchanged owner/admin API and admin editor saves preserved raw 350 and its unit. An explicitly IQD-marked 350 stayed 350 IQD.
- Admin list/editor displayed 350 thousand. Price sorting used canonical IQD. Home ignored a saved governorate while retaining the menu and add-form governorate.
- The old unmarked Offline snapshot reopened twice as 350 thousand; no mutation replay was introduced.
- Ownership, duplicate-content and concurrent-posting/moderation security workflows passed. Three-image upload, failed-upload retry, retained draft, confirmed success and service publishing passed.
- The uniform row layout passed at 320/390/768/1280 pixels in both themes. PWA install/update and cold Offline reopening passed. Production build, TypeScript and artifact-secret checks passed.

Rollout uses two phases: add the backward-compatible unit column first, deploy the unit-aware server, then annotate the reviewed unchanged historical rows. This prevents the old server from writing a new IQD price under a thousands marker during deployment. Both migration phases are replay-safe.

Private backup: `private-backups/price-units-20261203-085204`, including source, nine listing records and 48 verified Storage files. No APK/AAB, dependency or paid service was added. Public version remains 1.0. Live post-deployment checks are reported in the final handoff.
