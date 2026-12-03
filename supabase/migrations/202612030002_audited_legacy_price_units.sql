-- Phase 2: run only after the unit-aware server is live.
-- Preserve prices and all original listing fields. Annotate only reviewed,
-- unchanged historical rows. The updated_at guard also makes replays safe
-- after a user deliberately changes a price to the same numeric raw amount.
BEGIN;
UPDATE public.listings l SET price_unit='thousands'
FROM (VALUES
  (18, '2026-12-02 18:07:06', '2026-12-02 18:07:33', 170),
  (19, '2026-12-02 18:11:08', '2026-12-02 18:11:26', 400),
  (20, '2026-12-02 18:11:08', '2026-12-02 18:11:32', 400),
  (21, '2026-12-02 18:13:32', '2026-12-02 18:24:48', 200),
  (22, '2026-12-02 18:24:28', '2026-12-02 18:24:47', 200),
  (23, '2026-12-03 03:19:34', '2026-12-03 03:26:07', 550),
  (24, '2026-12-03 03:22:32', '2026-12-03 03:26:03', 350),
  (25, '2026-12-03 03:25:38', '2026-12-03 03:26:01', 800)
) AS audited(id,created_at,updated_at,price)
WHERE l.id=audited.id AND l.created_at=audited.created_at
  AND l.updated_at=audited.updated_at AND l.price_iqd=audited.price
  AND l.price_unit='iqd';
COMMIT;
