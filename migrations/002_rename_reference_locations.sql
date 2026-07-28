-- Intentionally a no-op.
--
-- This slot held a rename of the two partner reference locations. Their names
-- are now seeded neutrally in 001 and are editable from the Settings page, so
-- there is nothing left to migrate.
--
-- The file is kept rather than deleted because migrations are tracked by
-- filename in the _migrations table, and a missing number reads like a step
-- that failed rather than one that was never needed.

SELECT 1;
