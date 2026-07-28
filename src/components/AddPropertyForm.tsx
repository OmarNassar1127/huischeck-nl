"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";
import { Button, Field, Select, TextArea, TextInput } from "@/components/form";
import { AlertIcon, ImageIcon } from "@/components/icons";
import { Banner, SectionCard } from "@/components/ui";
import { parseDutchAmount } from "@/lib/format";
import type { ErfpachtStatus, OwnershipType, ParsedListing } from "@/lib/types";

interface FormState {
  address: string;
  postcode: string;
  city: string;
  price: string;
  livingAreaM2: string;
  plotAreaM2: string;
  bedrooms: string;
  rooms: string;
  propertyType: string;
  energyLabel: string;
  buildYear: string;
  ownershipType: OwnershipType;
  erfpachtStatus: ErfpachtStatus;
  erfpachtEndDate: string;
  erfpachtAnnualCanon: string;
  erfpachtRawText: string;
}

interface ParseResponse {
  error?: string;
  needsManualText?: boolean;
  message?: string;
  parsed?: ParsedListing;
  listingText?: string;
  suggestedImage?: { url: string | null; note: string };
}

const ERFPACHT_OPTIONS: { value: ErfpachtStatus; label: string }[] = [
  { value: "not_applicable", label: "Eigen grond (freehold)" },
  { value: "perpetual_bought_off", label: "Erfpacht — eeuwigdurend afgekocht" },
  { value: "bought_off_until", label: "Erfpacht — afgekocht until a date" },
  { value: "annual_canon", label: "Erfpacht — annual canon being paid" },
  { value: "unknown", label: "Unknown / not stated" },
];

function str(v: string | null): string {
  return v ?? "";
}
function num(v: number | null): string {
  return v === null ? "" : String(v);
}
function strOrNull(s: string): string | null {
  return s.trim() === "" ? null : s.trim();
}
function fromParsed(p: ParsedListing): FormState {
  return {
    address: str(p.address),
    postcode: str(p.postcode),
    city: str(p.city),
    price: num(p.price),
    livingAreaM2: num(p.livingAreaM2),
    plotAreaM2: num(p.plotAreaM2),
    bedrooms: num(p.bedrooms),
    rooms: num(p.rooms),
    propertyType: str(p.propertyType),
    energyLabel: str(p.energyLabel),
    buildYear: num(p.buildYear),
    ownershipType: p.ownershipType,
    erfpachtStatus: p.erfpacht.status,
    erfpachtEndDate: str(p.erfpacht.endDate),
    erfpachtAnnualCanon: num(p.erfpacht.annualCanon),
    erfpachtRawText: str(p.erfpacht.rawText),
  };
}

export function AddPropertyForm() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);

  const [stage, setStage] = useState<"input" | "review">("input");
  const [fundaUrl, setFundaUrl] = useState("");
  const [listingText, setListingText] = useState("");
  const [manualOpen, setManualOpen] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [form, setForm] = useState<FormState | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [parserNotes, setParserNotes] = useState<string | null>(null);
  const [fetchedText, setFetchedText] = useState("");
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [imageNote, setImageNote] = useState<string>("");
  const [uploading, setUploading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => {
      if (!prev) return prev;
      const next = { ...prev };
      next[key] = value;
      return next;
    });
  }

  async function handleParse() {
    setParsing(true);
    setParseError(null);
    setInfoMsg(null);
    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fundaUrl, listingText }),
      });
      const data = (await res.json()) as ParseResponse;
      if (!res.ok) {
        setParseError(data.error ?? "Could not parse the listing.");
        return;
      }
      if (data.needsManualText) {
        setManualOpen(true);
        setInfoMsg(data.message ?? "Paste the listing text to continue.");
        return;
      }
      if (!data.parsed) {
        setParseError("Could not parse the listing.");
        return;
      }
      setForm(fromParsed(data.parsed));
      setMissing(data.parsed.missing);
      setParserNotes(data.parsed.notes);
      setFetchedText(data.listingText ?? listingText);
      setImagePath(data.suggestedImage?.url ?? null);
      setImageNote(data.suggestedImage?.note ?? "");
      setStage("review");
    } catch {
      setParseError("Network error while contacting the parser.");
    } finally {
      setParsing(false);
    }
  }

  async function handleUpload(file: File) {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body });
      const data = (await res.json()) as { error?: string; path?: string };
      if (res.ok && data.path) {
        setImagePath(data.path);
        setImageNote("Photo uploaded.");
      } else {
        setImageNote(data.error ?? "Upload failed.");
      }
    } catch {
      setImageNote("Network error during upload.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit() {
    if (!form) return;
    if (form.address.trim() === "") {
      setSubmitError("An address is required — fill it in above.");
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/properties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fundaUrl,
          listingText: fetchedText,
          imagePath,
          address: form.address.trim(),
          postcode: strOrNull(form.postcode),
          city: strOrNull(form.city),
          price: parseDutchAmount(form.price),
          livingAreaM2: parseDutchAmount(form.livingAreaM2),
          plotAreaM2: parseDutchAmount(form.plotAreaM2),
          bedrooms: parseDutchAmount(form.bedrooms),
          rooms: parseDutchAmount(form.rooms),
          propertyType: strOrNull(form.propertyType),
          energyLabel: strOrNull(form.energyLabel),
          buildYear: parseDutchAmount(form.buildYear),
          ownershipType: form.ownershipType,
          erfpacht: {
            status: form.erfpachtStatus,
            endDate: strOrNull(form.erfpachtEndDate),
            annualCanon: parseDutchAmount(form.erfpachtAnnualCanon),
            rawText: strOrNull(form.erfpachtRawText),
          },
        }),
      });
      const data = (await res.json()) as { error?: string; id?: number };
      if (res.ok && data.id) {
        router.push(`/property/${data.id}`);
      } else {
        setSubmitError(data.error ?? "Could not start the research.");
        setSubmitting(false);
      }
    } catch {
      setSubmitError("Network error while starting the research.");
      setSubmitting(false);
    }
  }

  if (stage === "input") {
    const canParse =
      fundaUrl.trim() !== "" || listingText.trim().length >= 20;
    return (
      <SectionCard>
        <div className="flex flex-col gap-4">
          <Banner tone="brand">
            Paste the <strong>Funda URL</strong> — the agent fetches and reads
            the listing for you. If Funda blocks that, you can paste the listing
            text manually instead.
          </Banner>

          <Field
            label="Funda URL"
            htmlFor="fundaUrl"
            required
            hint="The link to the listing you want researched."
          >
            <TextInput
              id="fundaUrl"
              placeholder="https://www.funda.nl/detail/koop/..."
              value={fundaUrl}
              onChange={(e) => setFundaUrl(e.target.value)}
            />
          </Field>

          {!manualOpen && (
            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="cursor-pointer self-start text-sm font-medium text-accent hover:underline"
            >
              Funda won&apos;t load? Paste the listing text manually
            </button>
          )}

          {manualOpen && (
            <Field
              label="Listing text"
              htmlFor="listingText"
              hint="Paste the description and the Kenmerken / Overdracht / Eigendomssituatie sections."
            >
              <TextArea
                id="listingText"
                placeholder="Paste the full listing text here…"
                value={listingText}
                onChange={(e) => setListingText(e.target.value)}
                rows={11}
              />
            </Field>
          )}

          {infoMsg && (
            <Banner tone="warn" icon={<AlertIcon className="h-4 w-4" />}>
              {infoMsg}
            </Banner>
          )}
          {parseError && (
            <Banner tone="error" icon={<AlertIcon className="h-4 w-4" />}>
              {parseError}
            </Banner>
          )}

          <div>
            <Button onClick={handleParse} loading={parsing} disabled={!canParse}>
              {listingText.trim().length >= 20
                ? "Parse listing text"
                : "Fetch & parse listing"}
            </Button>
          </div>
        </div>
      </SectionCard>
    );
  }

  if (!form) return null;

  return (
    <div className="flex flex-col gap-4">
      {missing.length > 0 && (
        <Banner tone="warn" icon={<AlertIcon className="h-4 w-4" />}>
          The parser could not find: <strong>{missing.join(", ")}</strong>. Fill
          these in below if you have them — huischeck does not guess.
        </Banner>
      )}
      {parserNotes && <Banner tone="info">{parserNotes}</Banner>}

      {fetchedText && (
        <details className="rounded-xl border border-line bg-surface-2 p-3">
          <summary className="cursor-pointer text-sm font-medium text-ink-soft">
            Listing text the agent read
          </summary>
          <p className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-ink-soft">
            {fetchedText}
          </p>
        </details>
      )}

      <SectionCard title="Photo" icon={<ImageIcon className="h-4 w-4" />}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex h-28 w-44 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface-2">
            {imagePath ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imagePath}
                alt="Property"
                className="h-full w-full object-cover"
              />
            ) : (
              <ImageIcon className="h-8 w-8 text-ink-faint" />
            )}
          </div>
          <div className="flex flex-col gap-2">
            {imageNote && <p className="text-xs text-ink-soft">{imageNote}</p>}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                loading={uploading}
                onClick={() => fileInput.current?.click()}
              >
                Upload a photo
              </Button>
              {imagePath && (
                <Button variant="ghost" onClick={() => setImagePath(null)}>
                  Remove
                </Button>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUpload(file);
                e.target.value = "";
              }}
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Property facts">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Address" htmlFor="f-address" required>
              <AddressAutocomplete
                id="f-address"
                value={form.address}
                onChange={(v) => setField("address", v)}
                placeholder="Street and house number"
              />
            </Field>
          </div>
          <Field label="Postcode" htmlFor="f-postcode">
            <TextInput
              id="f-postcode"
              value={form.postcode}
              onChange={(e) => setField("postcode", e.target.value)}
            />
          </Field>
          <Field label="City" htmlFor="f-city">
            <TextInput
              id="f-city"
              value={form.city}
              onChange={(e) => setField("city", e.target.value)}
            />
          </Field>
          <Field label="Asking price (€)" htmlFor="f-price">
            <TextInput
              id="f-price"
              inputMode="numeric"
              value={form.price}
              onChange={(e) => setField("price", e.target.value)}
            />
          </Field>
          <Field label="Property type" htmlFor="f-type">
            <TextInput
              id="f-type"
              value={form.propertyType}
              onChange={(e) => setField("propertyType", e.target.value)}
            />
          </Field>
          <Field label="Living area (m²)" htmlFor="f-living">
            <TextInput
              id="f-living"
              inputMode="numeric"
              value={form.livingAreaM2}
              onChange={(e) => setField("livingAreaM2", e.target.value)}
            />
          </Field>
          <Field label="Plot area (m²)" htmlFor="f-plot">
            <TextInput
              id="f-plot"
              inputMode="numeric"
              value={form.plotAreaM2}
              onChange={(e) => setField("plotAreaM2", e.target.value)}
            />
          </Field>
          <Field label="Bedrooms" htmlFor="f-beds">
            <TextInput
              id="f-beds"
              inputMode="numeric"
              value={form.bedrooms}
              onChange={(e) => setField("bedrooms", e.target.value)}
            />
          </Field>
          <Field label="Rooms" htmlFor="f-rooms">
            <TextInput
              id="f-rooms"
              inputMode="numeric"
              value={form.rooms}
              onChange={(e) => setField("rooms", e.target.value)}
            />
          </Field>
          <Field label="Energy label" htmlFor="f-energy">
            <TextInput
              id="f-energy"
              value={form.energyLabel}
              onChange={(e) => setField("energyLabel", e.target.value)}
            />
          </Field>
          <Field label="Build year" htmlFor="f-year">
            <TextInput
              id="f-year"
              inputMode="numeric"
              value={form.buildYear}
              onChange={(e) => setField("buildYear", e.target.value)}
            />
          </Field>
        </div>
      </SectionCard>

      <SectionCard title="Eigendom & erfpacht">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Ownership" htmlFor="f-ownership">
            <Select
              id="f-ownership"
              value={form.ownershipType}
              onChange={(e) =>
                setField("ownershipType", e.target.value as OwnershipType)
              }
            >
              <option value="freehold">Eigen grond (freehold)</option>
              <option value="leasehold">Erfpacht (leasehold)</option>
              <option value="unknown">Unknown</option>
            </Select>
          </Field>
          <Field label="Erfpacht situation" htmlFor="f-erf-status">
            <Select
              id="f-erf-status"
              value={form.erfpachtStatus}
              onChange={(e) =>
                setField("erfpachtStatus", e.target.value as ErfpachtStatus)
              }
            >
              {ERFPACHT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Afgekocht until (date / year)" htmlFor="f-erf-end">
            <TextInput
              id="f-erf-end"
              value={form.erfpachtEndDate}
              onChange={(e) => setField("erfpachtEndDate", e.target.value)}
              placeholder="e.g. 2042"
            />
          </Field>
          <Field label="Annual canon (€/year)" htmlFor="f-erf-canon">
            <TextInput
              id="f-erf-canon"
              inputMode="numeric"
              value={form.erfpachtAnnualCanon}
              onChange={(e) => setField("erfpachtAnnualCanon", e.target.value)}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field
              label="Eigendomssituatie text"
              htmlFor="f-erf-raw"
              hint="The verbatim erfpacht / eigendom sentence(s) from the listing."
            >
              <TextArea
                id="f-erf-raw"
                value={form.erfpachtRawText}
                onChange={(e) => setField("erfpachtRawText", e.target.value)}
                rows={3}
              />
            </Field>
          </div>
        </div>
      </SectionCard>

      {submitError && (
        <Banner tone="error" icon={<AlertIcon className="h-4 w-4" />}>
          {submitError}
        </Banner>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() => setStage("input")}
          disabled={submitting}
        >
          Back
        </Button>
        <Button onClick={handleSubmit} loading={submitting}>
          Run research
        </Button>
      </div>
    </div>
  );
}
