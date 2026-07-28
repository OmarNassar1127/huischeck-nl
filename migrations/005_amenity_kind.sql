-- Transit amenities now distinguish train / metro / tram / bus. `kind` is
-- NULL for supermarkets, and for any amenity researched before this migration
-- (those properties show generic transit markers until re-researched).

ALTER TABLE amenities ADD COLUMN kind TEXT;
