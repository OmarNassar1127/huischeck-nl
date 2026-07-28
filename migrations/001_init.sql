-- huischeck schema. Applied once at startup; tracked in _migrations.

CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reference_locations (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  slug           TEXT UNIQUE NOT NULL,
  name           TEXT NOT NULL,
  address        TEXT NOT NULL DEFAULT '',
  lat            REAL,
  lng            REAL,
  max_minutes    INTEGER NOT NULL DEFAULT 35,
  preferred_mode TEXT NOT NULL DEFAULT 'DRIVE',
  sort_order     INTEGER NOT NULL DEFAULT 0,
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS properties (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  funda_url             TEXT NOT NULL DEFAULT '',
  listing_text          TEXT NOT NULL DEFAULT '',
  -- parsed facts
  address               TEXT NOT NULL DEFAULT '',
  postcode              TEXT,
  city                  TEXT,
  lat                   REAL,
  lng                   REAL,
  price                 INTEGER,
  living_area_m2        INTEGER,
  plot_area_m2          INTEGER,
  bedrooms              INTEGER,
  rooms                 INTEGER,
  property_type         TEXT,
  energy_label          TEXT,
  build_year            INTEGER,
  -- erfpacht (leasehold)
  ownership_type        TEXT NOT NULL DEFAULT 'unknown',
  erfpacht_status       TEXT NOT NULL DEFAULT 'unknown',
  erfpacht_end_date     TEXT,
  erfpacht_annual_canon INTEGER,
  erfpacht_raw_text     TEXT,
  -- photo (local /uploads path or external Funda CDN URL)
  image_path            TEXT,
  -- scoring
  overall_score         INTEGER,
  gate_status           TEXT NOT NULL DEFAULT 'unknown',
  verdict               TEXT,
  -- structured report content
  report_json           TEXT,
  -- pipeline state
  status                TEXT NOT NULL DEFAULT 'researching',
  progress_step         TEXT NOT NULL DEFAULT 'queued',
  error_message         TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS commutes (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  property_id           INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  reference_location_id INTEGER REFERENCES reference_locations(id) ON DELETE SET NULL,
  destination_name      TEXT NOT NULL,
  destination_address   TEXT NOT NULL DEFAULT '',
  mode                  TEXT NOT NULL,
  minutes               INTEGER,
  distance_meters       INTEGER,
  is_preferred_mode     INTEGER NOT NULL DEFAULT 0,
  max_minutes           INTEGER,
  gate_pass             INTEGER,
  reachable             INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS amenities (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  property_id     INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  category        TEXT NOT NULL,
  name            TEXT NOT NULL,
  address         TEXT NOT NULL DEFAULT '',
  lat             REAL,
  lng             REAL,
  distance_meters INTEGER,
  walk_minutes    INTEGER,
  bike_minutes    INTEGER,
  rank            INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_commutes_property  ON commutes(property_id);
CREATE INDEX IF NOT EXISTS idx_amenities_property ON amenities(property_id);
CREATE INDEX IF NOT EXISTS idx_properties_created ON properties(created_at);

-- The four reference locations. Addresses are filled in by the user via Settings.
INSERT OR IGNORE INTO reference_locations (slug, name, max_minutes, preferred_mode, sort_order) VALUES
  ('current_home', 'My current home', 35, 'DRIVE', 1),
  ('my_work',      'My work',         35, 'DRIVE', 2),
  ('partner_work',   'Partner''s work',   35, 'DRIVE', 3),
  ('family',         'Family',            35, 'DRIVE', 4);

-- Default settings.
INSERT OR IGNORE INTO settings (key, value) VALUES
  ('gate_default_minutes', '35'),
  ('erfpacht_warn_years',  '30'),
  ('budget_max',           ''),
  ('weights',              '{"commute":30,"safety":20,"amenity":15,"energy":15,"erfpacht":12,"price":8}');
