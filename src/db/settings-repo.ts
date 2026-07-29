import { getDb } from "@/db";
import { rowToReferenceLocation, type ReferenceLocationRow } from "@/db/mappers";
import type {
  AppSettings,
  ReferenceLocation,
  ScoringWeights,
  TravelMode,
} from "@/lib/types";

export const DEFAULT_WEIGHTS: ScoringWeights = {
  commute: 30,
  safety: 20,
  amenity: 15,
  energy: 15,
  erfpacht: 12,
  price: 8,
};

/**
 * Default buyer profile, deliberately empty.
 *
 * This string is fed verbatim to the neighbourhood research to personalise
 * what "safe" and "liveable" mean for whoever is buying. Shipping someone
 * else's profile would quietly skew every report, so it starts blank and the
 * research falls back to a generic buyer until you write your own on the
 * Settings page.
 *
 * Write it in your own words. For example: who is buying, whether children
 * are a factor, whether you care more about nightlife or quiet, how you get
 * around, anything a local would ask before recommending a neighbourhood.
 */
export const DEFAULT_HOUSEHOLD_CONTEXT = "";

function readSetting(key: string): string | null {
  const row = getDb()
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

function writeSetting(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO settings (key, value, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value, updated_at = excluded.updated_at`,
    )
    .run(key, value);
}

export const DEFAULT_FINANCE_INTEREST_RATE = 4.0;

/** Stored euro amount → positive number or null (empty / malformed = unset). */
function readEuroOrNull(key: string, allowZero = false): number | null {
  const raw = (readSetting(key) ?? "").trim();
  if (raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return n > 0 || (allowZero && n === 0) ? n : null;
}

function readIsoDateOrNull(key: string): string | null {
  const raw = (readSetting(key) ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

export function getAppSettings(): AppSettings {
  const gate = Number(readSetting("gate_default_minutes") ?? "35");
  const warn = Number(readSetting("erfpacht_warn_years") ?? "30");
  const budgetRaw = (readSetting("budget_max") ?? "").trim();
  const budgetParsed = budgetRaw === "" ? null : Number(budgetRaw);
  const rate = Number(
    readSetting("finance_interest_rate") ?? String(DEFAULT_FINANCE_INTEREST_RATE),
  );

  let weights: ScoringWeights = { ...DEFAULT_WEIGHTS };
  const weightsRaw = readSetting("weights");
  if (weightsRaw) {
    try {
      const parsed = JSON.parse(weightsRaw) as Partial<ScoringWeights>;
      weights = { ...DEFAULT_WEIGHTS, ...parsed };
    } catch {
      // malformed — fall back to defaults
    }
  }

  return {
    gateDefaultMinutes: Number.isFinite(gate) ? gate : 35,
    erfpachtWarnYears: Number.isFinite(warn) ? warn : 30,
    budgetMax:
      budgetParsed !== null && Number.isFinite(budgetParsed) && budgetParsed > 0
        ? budgetParsed
        : null,
    weights,
    householdContext:
      readSetting("household_context") ?? DEFAULT_HOUSEHOLD_CONTEXT,
    financeIncome1: readEuroOrNull("finance_income_1"),
    financeIncome2: readEuroOrNull("finance_income_2"),
    financeBirthdate1: readIsoDateOrNull("finance_birthdate_1"),
    financeBirthdate2: readIsoDateOrNull("finance_birthdate_2"),
    financeResidence1: readSetting("finance_residence_1") || null,
    financeResidence2: readSetting("finance_residence_2") || null,
    // €0 is meaningful here: "willing to contribute nothing".
    financeSavings: readEuroOrNull("finance_savings", true),
    financeInterestRate:
      Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_FINANCE_INTEREST_RATE,
  };
}

export function updateAppSettings(patch: Partial<AppSettings>): void {
  if (patch.gateDefaultMinutes !== undefined) {
    writeSetting("gate_default_minutes", String(patch.gateDefaultMinutes));
  }
  if (patch.erfpachtWarnYears !== undefined) {
    writeSetting("erfpacht_warn_years", String(patch.erfpachtWarnYears));
  }
  if (patch.budgetMax !== undefined) {
    writeSetting("budget_max", patch.budgetMax === null ? "" : String(patch.budgetMax));
  }
  if (patch.weights !== undefined) {
    writeSetting("weights", JSON.stringify(patch.weights));
  }
  if (patch.householdContext !== undefined) {
    writeSetting("household_context", patch.householdContext);
  }
  if (patch.financeIncome1 !== undefined) {
    writeSetting(
      "finance_income_1",
      patch.financeIncome1 === null ? "" : String(patch.financeIncome1),
    );
  }
  if (patch.financeIncome2 !== undefined) {
    writeSetting(
      "finance_income_2",
      patch.financeIncome2 === null ? "" : String(patch.financeIncome2),
    );
  }
  if (patch.financeBirthdate1 !== undefined) {
    writeSetting("finance_birthdate_1", patch.financeBirthdate1 ?? "");
  }
  if (patch.financeBirthdate2 !== undefined) {
    writeSetting("finance_birthdate_2", patch.financeBirthdate2 ?? "");
  }
  if (patch.financeResidence1 !== undefined) {
    writeSetting("finance_residence_1", patch.financeResidence1 ?? "");
  }
  if (patch.financeResidence2 !== undefined) {
    writeSetting("finance_residence_2", patch.financeResidence2 ?? "");
  }
  if (patch.financeSavings !== undefined) {
    writeSetting(
      "finance_savings",
      patch.financeSavings === null ? "" : String(patch.financeSavings),
    );
  }
  if (patch.financeInterestRate !== undefined) {
    writeSetting("finance_interest_rate", String(patch.financeInterestRate));
  }
}

export function getReferenceLocations(): ReferenceLocation[] {
  const rows = getDb()
    .prepare("SELECT * FROM reference_locations ORDER BY sort_order ASC")
    .all() as ReferenceLocationRow[];
  return rows.map(rowToReferenceLocation);
}

export function getReferenceLocation(id: number): ReferenceLocation | null {
  const row = getDb()
    .prepare("SELECT * FROM reference_locations WHERE id = ?")
    .get(id) as ReferenceLocationRow | undefined;
  return row ? rowToReferenceLocation(row) : null;
}

export interface ReferenceLocationPatch {
  name?: string;
  address?: string;
  maxMinutes?: number;
  preferredMode?: TravelMode;
}

export function updateReferenceLocation(
  id: number,
  patch: ReferenceLocationPatch,
): void {
  const fields: string[] = [];
  const values: (string | number)[] = [];
  if (patch.name !== undefined) {
    fields.push("name = ?");
    values.push(patch.name);
  }
  if (patch.address !== undefined) {
    fields.push("address = ?");
    values.push(patch.address);
  }
  if (patch.maxMinutes !== undefined) {
    fields.push("max_minutes = ?");
    values.push(patch.maxMinutes);
  }
  if (patch.preferredMode !== undefined) {
    fields.push("preferred_mode = ?");
    values.push(patch.preferredMode);
  }
  if (fields.length === 0) return;
  fields.push("updated_at = datetime('now')");
  values.push(id);
  getDb()
    .prepare(`UPDATE reference_locations SET ${fields.join(", ")} WHERE id = ?`)
    .run(...values);
}

export function setReferenceLocationCoords(
  id: number,
  lat: number | null,
  lng: number | null,
): void {
  getDb()
    .prepare(
      "UPDATE reference_locations SET lat = ?, lng = ?, updated_at = datetime('now') WHERE id = ?",
    )
    .run(lat, lng, id);
}
