-- Raise the erfpacht warning threshold to 30 years: if a property has erfpacht,
-- the afgekocht period should ideally run well beyond ~25-35 years.
-- Only bumps the row if it is still on the old default, so a user-set value
-- is left untouched.

UPDATE settings
  SET value = '30'
  WHERE key = 'erfpacht_warn_years' AND value = '15';
