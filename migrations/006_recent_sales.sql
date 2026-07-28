-- Comparable nearby sales (Funda verkocht, past 6 months, ~500 m radius).
-- Stored INDEPENDENTLY of report_json so the main research pipeline can
-- never overwrite it — the feature lives entirely on its own tab and its
-- own API endpoint, untouched by runResearch / Re-run.
--
-- recent_sales_json holds an array of:
--   { address, askingPrice, salePrice, soldDate, livingAreaM2, bedrooms, url }
-- with salePrice = null when Funda did not publish the actual sale price
-- (the common case — never invented).
-- recent_sales_fetched_at is the ISO timestamp of the most recent lookup;
-- both NULL = never checked.

ALTER TABLE properties ADD COLUMN recent_sales_json TEXT;
ALTER TABLE properties ADD COLUMN recent_sales_fetched_at TEXT;
