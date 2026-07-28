-- The "Neighbouring prices" feature was removed.
--
-- Funda, Pararius, Jaap and Huislijn all sit behind Cloudflare's bot
-- challenge (even for Googlebot), so automated lookups of Dutch sold
-- prices aren't possible for free; the only authoritative path is
-- Kadaster, which charges per address. The manual-launchpad fallback
-- turned out to be too low-value to keep (Pararius 404s for many cities,
-- WOZ is just a valuation, and Funda's own search only ever shows the
-- listing price). Cleaner to remove the feature entirely than to leave
-- a dead tab.
--
-- This migration drops the two columns 006 added. The prod DB returns
-- to its pre-feature shape.

ALTER TABLE properties DROP COLUMN recent_sales_json;
ALTER TABLE properties DROP COLUMN recent_sales_fetched_at;
