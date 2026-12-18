-- Existing listings retain their values; free-form listings have no invented price or condition.
ALTER TABLE listings ALTER COLUMN price_iqd DROP NOT NULL;
ALTER TABLE listings ALTER COLUMN condition DROP NOT NULL;
