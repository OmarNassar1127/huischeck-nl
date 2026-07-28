"use client";

import { useState } from "react";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";
import { Button, Field, TextArea, TextInput } from "@/components/form";
import { CheckIcon, XIcon } from "@/components/icons";
import { Banner, SectionCard } from "@/components/ui";
import type { ApiKeyStatus } from "@/lib/env";
import { cx } from "@/lib/format";
import type {
  AppSettings,
  ReferenceLocation,
  ScoringWeights,
} from "@/lib/types";

const WEIGHT_FIELDS: { key: keyof ScoringWeights; label: string }[] = [
  { key: "commute", label: "Commute headroom" },
  { key: "safety", label: "Neighbourhood safety" },
  { key: "amenity", label: "Amenity proximity" },
  { key: "energy", label: "Energy label" },
  { key: "erfpacht", label: "Erfpacht" },
  { key: "price", label: "Price vs budget" },
];

function KeyRow({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-3 py-2.5">
      <span className="text-sm font-medium">{label}</span>
      <span
        className={cx(
          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
          ok ? "bg-pass-soft text-pass" : "bg-fail-soft text-fail",
        )}
      >
        {ok ? <CheckIcon className="h-3.5 w-3.5" /> : <XIcon className="h-3.5 w-3.5" />}
        {ok ? "Configured" : "Not set"}
      </span>
    </div>
  );
}

export function SettingsForm({
  initialSettings,
  initialLocations,
  apiKeys,
}: {
  initialSettings: AppSettings;
  initialLocations: ReferenceLocation[];
  apiKeys: ApiKeyStatus;
}) {
  const [locations, setLocations] =
    useState<ReferenceLocation[]>(initialLocations);
  const [locNote, setLocNote] = useState<Record<number, string>>({});
  const [savingLoc, setSavingLoc] = useState<number | null>(null);

  const [gate, setGate] = useState(String(initialSettings.gateDefaultMinutes));
  const [warn, setWarn] = useState(String(initialSettings.erfpachtWarnYears));
  const [budget, setBudget] = useState(
    initialSettings.budgetMax === null ? "" : String(initialSettings.budgetMax),
  );
  const [household, setHousehold] = useState(initialSettings.householdContext);
  const [weights, setWeights] = useState<Record<keyof ScoringWeights, string>>(
    () => ({
      commute: String(initialSettings.weights.commute),
      safety: String(initialSettings.weights.safety),
      amenity: String(initialSettings.weights.amenity),
      energy: String(initialSettings.weights.energy),
      erfpacht: String(initialSettings.weights.erfpacht),
      price: String(initialSettings.weights.price),
    }),
  );
  const [income1, setIncome1] = useState(
    initialSettings.financeIncome1 === null
      ? ""
      : String(initialSettings.financeIncome1),
  );
  const [income2, setIncome2] = useState(
    initialSettings.financeIncome2 === null
      ? ""
      : String(initialSettings.financeIncome2),
  );
  const [birthdate1, setBirthdate1] = useState(
    initialSettings.financeBirthdate1 ?? "",
  );
  const [birthdate2, setBirthdate2] = useState(
    initialSettings.financeBirthdate2 ?? "",
  );
  const [residence1, setResidence1] = useState(
    initialSettings.financeResidence1 ?? "",
  );
  const [residence2, setResidence2] = useState(
    initialSettings.financeResidence2 ?? "",
  );
  const [savings, setSavings] = useState(
    initialSettings.financeSavings === null
      ? ""
      : String(initialSettings.financeSavings),
  );
  const [interestRate, setInterestRate] = useState(
    String(initialSettings.financeInterestRate),
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  function patchLoc(id: number, patch: Partial<ReferenceLocation>) {
    setLocations((prev) =>
      prev.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    );
  }

  async function saveLocation(loc: ReferenceLocation) {
    setSavingLoc(loc.id);
    setLocNote((p) => ({ ...p, [loc.id]: "" }));
    try {
      const res = await fetch("/api/reference-locations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: loc.id,
          name: loc.name,
          address: loc.address,
          maxMinutes: loc.maxMinutes,
          preferredMode: loc.preferredMode,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        location?: ReferenceLocation;
        geocodeNote?: string | null;
      };
      if (res.ok && data.location) {
        patchLoc(loc.id, data.location);
        setLocNote((p) => ({
          ...p,
          [loc.id]: data.geocodeNote ?? "Saved.",
        }));
      } else {
        setLocNote((p) => ({ ...p, [loc.id]: data.error ?? "Save failed." }));
      }
    } catch {
      setLocNote((p) => ({ ...p, [loc.id]: "Network error while saving." }));
    } finally {
      setSavingLoc(null);
    }
  }

  async function saveSettings() {
    setSavingSettings(true);
    setSettingsMsg(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gateDefaultMinutes: Number(gate) || initialSettings.gateDefaultMinutes,
          erfpachtWarnYears: Number(warn) || 0,
          budgetMax: budget.trim() === "" ? null : Number(budget),
          householdContext: household,
          financeIncome1: income1.trim() === "" ? null : Number(income1),
          financeIncome2: income2.trim() === "" ? null : Number(income2),
          financeBirthdate1: birthdate1.trim() === "" ? null : birthdate1,
          financeBirthdate2: birthdate2.trim() === "" ? null : birthdate2,
          financeResidence1: residence1.trim() === "" ? null : residence1.trim(),
          financeResidence2: residence2.trim() === "" ? null : residence2.trim(),
          financeSavings: savings.trim() === "" ? null : Number(savings),
          financeInterestRate:
            Number(interestRate) || initialSettings.financeInterestRate,
          weights: {
            commute: Number(weights.commute) || 0,
            safety: Number(weights.safety) || 0,
            amenity: Number(weights.amenity) || 0,
            energy: Number(weights.energy) || 0,
            erfpacht: Number(weights.erfpacht) || 0,
            price: Number(weights.price) || 0,
          },
        }),
      });
      const data = (await res.json()) as { error?: string };
      setSettingsMsg(res.ok ? "Settings saved." : data.error ?? "Save failed.");
    } catch {
      setSettingsMsg("Network error while saving.");
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <SectionCard title="API keys">
        <p className="mb-3 text-sm leading-relaxed text-ink-soft">
          Keys live in <code className="rounded bg-surface-2 px-1">.env.local</code>{" "}
          (gitignored). Add them there and restart the dev server — they are
          never stored in the database.
        </p>
        <div className="flex flex-col gap-2">
          <KeyRow label="GEMINI_API_KEY" ok={apiKeys.geminiConfigured} />
          <KeyRow label="GOOGLE_MAPS_API_KEY" ok={apiKeys.mapsConfigured} />
        </div>
        {(!apiKeys.geminiConfigured || !apiKeys.mapsConfigured) && (
          <Banner tone="warn" className="mt-3">
            Research needs both keys. The Maps key must have the Routes API and
            Places API (New) enabled in Google Cloud.
          </Banner>
        )}
      </SectionCard>

      <SectionCard title="Reference locations & commute gates">
        <p className="mb-3 text-sm leading-relaxed text-ink-soft">
          The four places that must stay reachable. A property failing any gate
          is flagged as a dealbreaker. Saving an address resolves its
          coordinates.
        </p>
        <div className="flex flex-col gap-3">
          {locations.map((loc) => {
            const resolved = loc.lat !== null && loc.lng !== null;
            return (
              <div
                key={loc.id}
                className="rounded-xl border border-line bg-surface-2 p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <input
                    value={loc.name}
                    onChange={(e) => patchLoc(loc.id, { name: e.target.value })}
                    className="min-w-0 flex-1 rounded-lg bg-transparent text-sm font-semibold text-ink focus:outline-none"
                    aria-label="Location name"
                  />
                  <span
                    className={cx(
                      "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                      resolved
                        ? "bg-pass-soft text-pass"
                        : "bg-warn-soft text-warn",
                    )}
                  >
                    {resolved ? "Resolved" : "No coordinates"}
                  </span>
                </div>
                <div className="flex flex-col gap-2.5">
                  <Field label="Address" htmlFor={`addr-${loc.id}`}>
                    <AddressAutocomplete
                      id={`addr-${loc.id}`}
                      value={loc.address}
                      placeholder="Start typing a street and city…"
                      onChange={(v) => patchLoc(loc.id, { address: v })}
                    />
                  </Field>
                  <Field
                    label="Max commute (minutes)"
                    htmlFor={`max-${loc.id}`}
                    hint="Gate fails if the rush-hour car drive exceeds this."
                  >
                    <TextInput
                      id={`max-${loc.id}`}
                      inputMode="numeric"
                      value={String(loc.maxMinutes)}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "");
                        patchLoc(loc.id, {
                          maxMinutes:
                            digits === "" ? loc.maxMinutes : Number(digits),
                        });
                      }}
                    />
                  </Field>
                  <div className="flex items-center justify-between gap-2">
                    {locNote[loc.id] ? (
                      <p className="text-xs text-ink-soft">{locNote[loc.id]}</p>
                    ) : (
                      <span />
                    )}
                    <Button
                      variant="secondary"
                      onClick={() => saveLocation(loc)}
                      loading={savingLoc === loc.id}
                      disabled={savingLoc !== null}
                    >
                      Save location
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>

      <SectionCard title="Thresholds & scoring">
        <div className="flex flex-col gap-4">
          <Field
            label="Household & neighbourhood priorities"
            htmlFor="s-household"
            hint="Feeds the neighbourhood safety research — describe who's buying and what matters (kids, quiet streets, schools…)."
          >
            <TextArea
              id="s-household"
              rows={4}
              value={household}
              onChange={(e) => setHousehold(e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field
              label="Default gate (min)"
              htmlFor="s-gate"
              hint="Starting value for new locations."
            >
              <TextInput
                id="s-gate"
                inputMode="numeric"
                value={gate}
                onChange={(e) => setGate(e.target.value)}
              />
            </Field>
            <Field
              label="Erfpacht warning (yr)"
              htmlFor="s-warn"
              hint="Flag erfpacht if the afgekocht period ends within this many years (≈30 recommended)."
            >
              <TextInput
                id="s-warn"
                inputMode="numeric"
                value={warn}
                onChange={(e) => setWarn(e.target.value)}
              />
            </Field>
            <Field
              label="Budget (€)"
              htmlFor="s-budget"
              hint="Used to score price. Leave empty for neutral."
            >
              <TextInput
                id="s-budget"
                inputMode="numeric"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </Field>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">Score weights</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {WEIGHT_FIELDS.map((w) => (
                <Field key={w.key} label={w.label} htmlFor={`w-${w.key}`}>
                  <TextInput
                    id={`w-${w.key}`}
                    inputMode="numeric"
                    value={weights[w.key]}
                    onChange={(e) =>
                      setWeights((prev) => ({
                        ...prev,
                        [w.key]: e.target.value,
                      }))
                    }
                  />
                </Field>
              ))}
            </div>
            <p className="mt-2 text-xs text-ink-soft">
              Weights are relative — they are normalised when the score is
              computed, so they need not add up to 100.
            </p>
          </div>

        </div>
      </SectionCard>

      <SectionCard title="Finance">
        <p className="mb-3 text-sm leading-relaxed text-ink-soft">
          Drives the per-property affordability assessment (2026 norms).
          Incomes and birthdates never leave the app. Leave both incomes empty
          to skip the finance research entirely.
        </p>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Gross annual income — buyer 1 (€)" htmlFor="f-income1">
              <TextInput
                id="f-income1"
                inputMode="numeric"
                value={income1}
                onChange={(e) => setIncome1(e.target.value)}
              />
            </Field>
            <Field label="Gross annual income — buyer 2 (€)" htmlFor="f-income2">
              <TextInput
                id="f-income2"
                inputMode="numeric"
                value={income2}
                onChange={(e) => setIncome2(e.target.value)}
              />
            </Field>
            <Field
              label="Birthdate — buyer 1"
              htmlFor="f-birthdate1"
              hint="For the under-35 startersvrijstelling check."
            >
              <TextInput
                id="f-birthdate1"
                type="date"
                value={birthdate1}
                onChange={(e) => setBirthdate1(e.target.value)}
              />
            </Field>
            <Field label="Birthdate — buyer 2" htmlFor="f-birthdate2">
              <TextInput
                id="f-birthdate2"
                type="date"
                value={birthdate2}
                onChange={(e) => setBirthdate2(e.target.value)}
              />
            </Field>
            <Field
              label="Where you live now (city + years) — buyer 1"
              htmlFor="f-residence1"
              hint="Used to check starterslening residency rules — e.g. 'Amsterdam Zuid, 12 years'."
            >
              <TextInput
                id="f-residence1"
                value={residence1}
                onChange={(e) => setResidence1(e.target.value)}
              />
            </Field>
            <Field
              label="Where you live now (city + years) — buyer 2"
              htmlFor="f-residence2"
              hint="Used to check starterslening residency rules — e.g. 'Duivendrecht, 3 years'."
            >
              <TextInput
                id="f-residence2"
                value={residence2}
                onChange={(e) => setResidence2(e.target.value)}
              />
            </Field>
            <Field
              label="Own money you're willing to contribute, max (€)"
              htmlFor="f-savings"
              hint="A ceiling, not a target — ideally a house needs €0 of it."
            >
              <TextInput
                id="f-savings"
                inputMode="numeric"
                value={savings}
                onChange={(e) => setSavings(e.target.value)}
              />
            </Field>
            <Field
              label="Assumed mortgage rate (%)"
              htmlFor="f-rate"
              hint="Used as the toetsrente; shown on the finance panel."
            >
              <TextInput
                id="f-rate"
                inputMode="decimal"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
              />
            </Field>
          </div>

          {settingsMsg && (
            <Banner tone={settingsMsg === "Settings saved." ? "success" : "error"}>
              {settingsMsg}
            </Banner>
          )}
          <div>
            <Button onClick={saveSettings} loading={savingSettings}>
              Save settings
            </Button>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
