import { getDb } from "@/db";
import {
  groupCommutes,
  rowToAmenity,
  rowToProperty,
  rowToSummary,
  type AmenityRow,
  type CommuteRow,
  type PropertyRow,
} from "@/db/mappers";
import type {
  AmenityResult,
  CommuteResult,
  ErfpachtStatus,
  FunnelStatus,
  GateStatus,
  OwnershipType,
  ProgressStep,
  PropertyDetail,
  PropertyRecord,
  PropertyReport,
  PropertySummary,
  Verdict,
} from "@/lib/types";

/** The confirmed facts + raw inputs needed to create a property row. */
export interface NewPropertyInput {
  fundaUrl: string;
  listingText: string;
  imagePath: string | null;
  address: string;
  postcode: string | null;
  city: string | null;
  price: number | null;
  livingAreaM2: number | null;
  plotAreaM2: number | null;
  bedrooms: number | null;
  rooms: number | null;
  propertyType: string | null;
  energyLabel: string | null;
  buildYear: number | null;
  ownershipType: OwnershipType;
  erfpachtStatus: ErfpachtStatus;
  erfpachtEndDate: string | null;
  erfpachtAnnualCanon: number | null;
  erfpachtRawText: string | null;
}

export function insertProperty(input: NewPropertyInput): number {
  const result = getDb()
    .prepare(
      `INSERT INTO properties (
         funda_url, listing_text, image_path,
         address, postcode, city, price, living_area_m2, plot_area_m2,
         bedrooms, rooms, property_type, energy_label, build_year,
         ownership_type, erfpacht_status, erfpacht_end_date,
         erfpacht_annual_canon, erfpacht_raw_text,
         status, progress_step
       ) VALUES (
         @fundaUrl, @listingText, @imagePath,
         @address, @postcode, @city, @price, @livingAreaM2, @plotAreaM2,
         @bedrooms, @rooms, @propertyType, @energyLabel, @buildYear,
         @ownershipType, @erfpachtStatus, @erfpachtEndDate,
         @erfpachtAnnualCanon, @erfpachtRawText,
         'researching', 'queued'
       )`,
    )
    .run(input);
  return Number(result.lastInsertRowid);
}

export function updateProgress(id: number, step: ProgressStep): void {
  getDb()
    .prepare(
      "UPDATE properties SET progress_step = ?, updated_at = datetime('now') WHERE id = ?",
    )
    .run(step, id);
}

export function updateGeocode(id: number, lat: number, lng: number): void {
  getDb()
    .prepare(
      "UPDATE properties SET lat = ?, lng = ?, updated_at = datetime('now') WHERE id = ?",
    )
    .run(lat, lng, id);
}

export interface ErfpachtFields {
  ownershipType: OwnershipType;
  erfpachtStatus: ErfpachtStatus;
  erfpachtEndDate: string | null;
  erfpachtAnnualCanon: number | null;
  erfpachtRawText: string | null;
}

export function updateErfpacht(id: number, f: ErfpachtFields): void {
  getDb()
    .prepare(
      `UPDATE properties SET
         ownership_type = ?, erfpacht_status = ?, erfpacht_end_date = ?,
         erfpacht_annual_canon = ?, erfpacht_raw_text = ?,
         updated_at = datetime('now')
       WHERE id = ?`,
    )
    .run(
      f.ownershipType,
      f.erfpachtStatus,
      f.erfpachtEndDate,
      f.erfpachtAnnualCanon,
      f.erfpachtRawText,
      id,
    );
}

export function updateScoring(
  id: number,
  overallScore: number,
  gateStatus: GateStatus,
  verdict: Verdict,
): void {
  getDb()
    .prepare(
      `UPDATE properties SET overall_score = ?, gate_status = ?, verdict = ?,
       updated_at = datetime('now') WHERE id = ?`,
    )
    .run(overallScore, gateStatus, verdict, id);
}

export function finishReport(id: number, report: PropertyReport): void {
  getDb()
    .prepare(
      `UPDATE properties SET report_json = ?, status = 'complete',
       progress_step = 'done', error_message = NULL, updated_at = datetime('now')
       WHERE id = ?`,
    )
    .run(JSON.stringify(report), id);
}

export function failResearch(id: number, message: string): void {
  getDb()
    .prepare(
      "UPDATE properties SET status = 'error', error_message = ?, updated_at = datetime('now') WHERE id = ?",
    )
    .run(message, id);
}

export function updateImage(id: number, imagePath: string | null): void {
  getDb()
    .prepare(
      "UPDATE properties SET image_path = ?, updated_at = datetime('now') WHERE id = ?",
    )
    .run(imagePath, id);
}

/** Reset pipeline state for a re-run; keeps the parsed facts. */
export function markResearching(id: number): void {
  getDb()
    .prepare(
      `UPDATE properties SET status = 'researching', progress_step = 'queued',
       error_message = NULL, updated_at = datetime('now') WHERE id = ?`,
    )
    .run(id);
}

export interface FunnelPatch {
  funnelStatus?: FunnelStatus;
  bidAmount?: number | null;
  notes?: string | null;
}

/** Update the buying-funnel fields. Does NOT touch updated_at — the funnel is
 *  orthogonal to research freshness (which drives stall detection + card age). */
export function updateFunnel(id: number, patch: FunnelPatch): void {
  const fields: string[] = [];
  const values: (string | number | null)[] = [];
  if (patch.funnelStatus !== undefined) {
    fields.push("funnel_status = ?");
    values.push(patch.funnelStatus);
  }
  if (patch.bidAmount !== undefined) {
    fields.push("bid_amount = ?");
    values.push(patch.bidAmount);
  }
  if (patch.notes !== undefined) {
    fields.push("notes = ?");
    values.push(patch.notes);
  }
  if (fields.length === 0) return;
  values.push(id);
  getDb()
    .prepare(`UPDATE properties SET ${fields.join(", ")} WHERE id = ?`)
    .run(...values);
}

export function getPropertyById(id: number): PropertyRecord | null {
  const row = getDb()
    .prepare("SELECT * FROM properties WHERE id = ?")
    .get(id) as PropertyRow | undefined;
  return row ? rowToProperty(row) : null;
}

export function getPropertyDetail(id: number): PropertyDetail | null {
  const property = getPropertyById(id);
  if (!property) return null;
  return {
    ...property,
    commutes: getCommutes(id),
    amenities: getAmenities(id),
  };
}

export function listPropertySummaries(): PropertySummary[] {
  // Explicit columns only — the dashboard polls this every few seconds while
  // anything researches, and SELECT * pulled the full report_json + listing_text
  // blobs (tens of KB/row) just to discard them in rowToSummary.
  const rows = getDb()
    .prepare(
      `SELECT id, address, city, price, living_area_m2, image_path, overall_score,
              gate_status, verdict, status, progress_step, funnel_status,
              created_at, updated_at
         FROM properties ORDER BY created_at DESC`,
    )
    .all() as PropertyRow[];
  return rows.map(rowToSummary);
}

export function deleteProperty(id: number): void {
  getDb().prepare("DELETE FROM properties WHERE id = ?").run(id);
}

export function getCommutes(propertyId: number): CommuteResult[] {
  const rows = getDb()
    .prepare("SELECT * FROM commutes WHERE property_id = ?")
    .all(propertyId) as CommuteRow[];
  return groupCommutes(rows);
}

export function getAmenities(propertyId: number): AmenityResult[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM amenities WHERE property_id = ? ORDER BY category ASC, rank ASC",
    )
    .all(propertyId) as AmenityRow[];
  return rows.map(rowToAmenity);
}

export function replaceCommutes(
  propertyId: number,
  results: CommuteResult[],
): void {
  const db = getDb();
  const del = db.prepare("DELETE FROM commutes WHERE property_id = ?");
  const ins = db.prepare(
    `INSERT INTO commutes
       (property_id, reference_location_id, destination_name, destination_address,
        mode, minutes, distance_meters, is_preferred_mode, max_minutes,
        gate_pass, reachable)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const tx = db.transaction(() => {
    del.run(propertyId);
    for (const r of results) {
      const locId = r.referenceLocationId > 0 ? r.referenceLocationId : null;
      ins.run(
        propertyId,
        locId,
        r.destinationName,
        r.destinationAddress,
        "offpeak",
        r.offPeak.minutes,
        r.offPeak.distanceMeters,
        0,
        r.maxMinutes,
        null,
        r.offPeak.reachable ? 1 : 0,
      );
      ins.run(
        propertyId,
        locId,
        r.destinationName,
        r.destinationAddress,
        "peak",
        r.onPeak.minutes,
        r.onPeak.distanceMeters,
        1,
        r.maxMinutes,
        r.gatePass === null ? null : r.gatePass ? 1 : 0,
        r.onPeak.reachable ? 1 : 0,
      );
    }
  });
  tx();
}

export function replaceAmenities(
  propertyId: number,
  results: AmenityResult[],
): void {
  const db = getDb();
  const del = db.prepare("DELETE FROM amenities WHERE property_id = ?");
  const ins = db.prepare(
    `INSERT INTO amenities
       (property_id, category, kind, name, address, lat, lng, distance_meters,
        walk_minutes, bike_minutes, rank)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const tx = db.transaction(() => {
    del.run(propertyId);
    for (const a of results) {
      ins.run(
        propertyId,
        a.category,
        a.kind,
        a.name,
        a.address,
        a.lat,
        a.lng,
        a.distanceMeters,
        a.walkMinutes,
        a.bikeMinutes,
        a.rank,
      );
    }
  });
  tx();
}
