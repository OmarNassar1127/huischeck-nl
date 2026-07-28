-- Buying-funnel tracking: where you actually are with each house, beyond the
-- research state. All additive + nullable/defaulted, so existing rows are fine.
--   funnel_status: none → interested → viewing_planned → viewed → bid_placed
--                  → won | lost | withdrawn
--   bid_amount:    the € you bid, once placed (nullable)
--   notes:         free-text viewing impressions / reminders (nullable)
ALTER TABLE properties ADD COLUMN funnel_status TEXT NOT NULL DEFAULT 'none';
ALTER TABLE properties ADD COLUMN bid_amount INTEGER;
ALTER TABLE properties ADD COLUMN notes TEXT;
