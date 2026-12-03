-- Search always rechecks current public status. This index supports the
-- existing newest-public ordering without indexing private review records.
CREATE INDEX IF NOT EXISTS idx_listings_public_search_order
ON public.listings(created_at DESC,id DESC)
WHERE status IN ('approved','sold');
