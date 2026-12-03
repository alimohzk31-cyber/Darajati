// Audited pre-2026-12-03 price entries: the entered number means thousands
// of IQD (confirmed against the original descriptions and backup).
// Match identity + creation time + original amount, never a numeric threshold.
// The database values are not rewritten. New/API prices always use actual IQD.
const legacyThousands = [
  [18, '2026-12-02 18:07:06', 170, '2026-12-02 18:07:33'],
  [19, '2026-12-02 18:11:08', 400, '2026-12-02 18:11:26'],
  [20, '2026-12-02 18:11:08', 400, '2026-12-02 18:11:32'],
  [21, '2026-12-02 18:13:32', 200, '2026-12-02 18:24:48'],
  [22, '2026-12-02 18:24:28', 200, '2026-12-02 18:24:47'],
  [23, '2026-12-03 03:19:34', 550, '2026-12-03 03:26:07'],
  [24, '2026-12-03 03:22:32', 350, '2026-12-03 03:26:03'],
  [25, '2026-12-03 03:25:38', 800, '2026-12-03 03:26:01'],
] as const;

export function listingPriceIQD(row: {id: number | string; created_at?: string; updated_at?: string; price_iqd: number | string; price_unit?: 'iqd' | 'thousands'}): number {
  const amount = Number(row.price_iqd);
  if (row.price_unit === 'iqd') return amount;
  if (row.price_unit === 'thousands') return amount * 1000;
  // Compatibility only for old offline snapshots lacking the unit marker.
  const legacy = legacyThousands.some(([id, createdAt, price, updatedAt]) => Number(row.id) === id && row.created_at === createdAt && row.updated_at === updatedAt && amount === price);
  return legacy ? amount * 1000 : amount;
}

// An edit which leaves the effective price unchanged must also leave the
// historical raw database value unchanged. A changed price is canonical IQD.
export function priceForStorage(row: Parameters<typeof listingPriceIQD>[0], nextPriceIQD: number): number {
  return nextPriceIQD === listingPriceIQD(row) ? Number(row.price_iqd) : nextPriceIQD;
}

export function priceUnitForStorage(row: Parameters<typeof listingPriceIQD>[0], nextPriceIQD: number): 'iqd' | 'thousands' {
  return nextPriceIQD === listingPriceIQD(row) && row.price_unit === 'thousands' ? 'thousands' : 'iqd';
}
