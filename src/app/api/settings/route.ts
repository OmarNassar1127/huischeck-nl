import type { NextRequest } from "next/server";
import {
  DEFAULT_WEIGHTS,
  getAppSettings,
  updateAppSettings,
} from "@/db/settings-repo";
import { fail, ok, readJson } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import {
  clampInt,
  toIsoDateOrNull,
  toNumberOrNull,
  toStringOrNull,
} from "@/lib/coerce";
import { getApiKeyStatus } from "@/lib/env";
import type { AppSettings, ScoringWeights } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  return ok({ settings: getAppSettings(), apiKeys: getApiKeyStatus() });
}

function weightOf(v: unknown, fallback: number): number {
  return clampInt(v, 0, 100) ?? fallback;
}

export async function PUT(request: NextRequest) {
  if (!(await isAuthenticated())) return fail("Not authenticated.", 401);
  const body = await readJson(request);
  if (!body) return fail("Request body must be a JSON object.");

  const patch: Partial<AppSettings> = {};

  const gate = clampInt(body.gateDefaultMinutes, 5, 180);
  if (gate !== null) patch.gateDefaultMinutes = gate;

  const warn = clampInt(body.erfpachtWarnYears, 0, 100);
  if (warn !== null) patch.erfpachtWarnYears = warn;

  if ("budgetMax" in body) {
    const b = toNumberOrNull(body.budgetMax);
    patch.budgetMax = b !== null && b > 0 ? Math.round(b) : null;
  }

  if (body.weights && typeof body.weights === "object") {
    const w = body.weights as Record<string, unknown>;
    const weights: ScoringWeights = {
      commute: weightOf(w.commute, DEFAULT_WEIGHTS.commute),
      safety: weightOf(w.safety, DEFAULT_WEIGHTS.safety),
      amenity: weightOf(w.amenity, DEFAULT_WEIGHTS.amenity),
      energy: weightOf(w.energy, DEFAULT_WEIGHTS.energy),
      erfpacht: weightOf(w.erfpacht, DEFAULT_WEIGHTS.erfpacht),
      price: weightOf(w.price, DEFAULT_WEIGHTS.price),
    };
    patch.weights = weights;
  }

  if ("householdContext" in body) {
    patch.householdContext = (
      toStringOrNull(body.householdContext) ?? ""
    ).slice(0, 2000);
  }

  // Finance — incomes/savings as non-negative whole euros, birthdates as
  // strict ISO dates (anything else stores null), rate clamped to a sane band.
  if ("financeIncome1" in body) {
    const n = toNumberOrNull(body.financeIncome1);
    patch.financeIncome1 = n !== null && n > 0 ? Math.round(n) : null;
  }
  if ("financeIncome2" in body) {
    const n = toNumberOrNull(body.financeIncome2);
    patch.financeIncome2 = n !== null && n > 0 ? Math.round(n) : null;
  }
  if ("financeBirthdate1" in body) {
    patch.financeBirthdate1 = toIsoDateOrNull(body.financeBirthdate1);
  }
  if ("financeBirthdate2" in body) {
    patch.financeBirthdate2 = toIsoDateOrNull(body.financeBirthdate2);
  }
  if ("financeResidence1" in body) {
    patch.financeResidence1 =
      toStringOrNull(body.financeResidence1)?.slice(0, 200) ?? null;
  }
  if ("financeResidence2" in body) {
    patch.financeResidence2 =
      toStringOrNull(body.financeResidence2)?.slice(0, 200) ?? null;
  }
  if ("financeSavings" in body) {
    const n = toNumberOrNull(body.financeSavings);
    patch.financeSavings = n !== null && n >= 0 ? Math.round(n) : null;
  }
  if ("financeInterestRate" in body) {
    const n = toNumberOrNull(body.financeInterestRate);
    if (n !== null) {
      patch.financeInterestRate =
        Math.round(Math.min(12, Math.max(0.5, n)) * 100) / 100;
    }
  }

  updateAppSettings(patch);
  return ok({ settings: getAppSettings() });
}
