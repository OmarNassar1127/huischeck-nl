# Architecture

How HuisCheck is put together, and why. Read this before changing anything
structural.

## The shape of it

A Next.js App Router app with a SQLite file next to it. No queue, no worker, no
external service. A scan is one long async function kicked off by Next's
`after()`, so it keeps running server-side once the response has gone out.

```
  paste a URL
      │
      ▼
  /api/parse ──────▶ gemini/fetch-listing   grounded, plain text
      │                    │
      │                    ▼
      │              gemini/parse-listing   structured, no tools
      ▼
  /api/properties ──▶ insert row ──▶ after() ──▶ research/pipeline.ts
                                                      │
                    ┌───────────┬───────────┬─────────┼──────────┬─────────┐
                    ▼           ▼           ▼         ▼          ▼         ▼
                 commute    erfpacht  neighbourhood amenities finance  condition
                 (Routes)   (code)     (Gemini ×3)  (Places)  (code)  (Gemini)
                    └───────────┴───────────┴─────────┴──────────┴─────────┘
                                            │
                                     research/scoring.ts   deterministic
                                            │
                                     gemini/report.ts      prose only
```

## The one rule everything else follows

**Deterministic logic lives in code. The model supplies judgement and prose,
never numbers.**

Every euro figure, every gate, every score comes from a pure function over
year-stamped constants. The model reads listings, researches neighbourhoods and
writes the narrative. It never decides whether you can afford something.

This is why the finance panel can be trusted and why `finance-norms.ts` cites a
URL and a retrieval date for every constant.

## Why the parse is two calls

It looks redundant. It is not, and both halves are load-bearing:

1. **Grounded fetch** (`gemini/fetch-listing.ts`) uses URL context plus Search
   to read the page, and reports it **in the model's own words**.
2. **Structured parse** (`gemini/parse-listing.ts`) turns that text into typed
   fields with a `responseSchema` and **no tools**.

Three hard-won reasons they stay apart:

- **Verbatim reproduction is blocked.** Asking the model to reproduce a page
  word for word returns `finishReason: RECITATION` and empty output. Hence "own
  words".
- **Grounding plus `responseSchema` truncates.** On Gemini 3, combining search
  or URL-context tools with a structured schema returns JSON that stops
  mid-object. Never combine them.
- **`gemini-2.5-flash` runs away** on structured output. It once produced 248 KB
  and an unterminated string. `gemini-3.1-flash-lite` is the chosen model, and
  the listing text is capped at 24 000 chars.

If you are debugging a null field, check which of the two calls failed. A
missing price almost always means the fetch was fine and the parse never ran.

## Research tasks

Six things run concurrently in `research/pipeline.ts`. Each is independently
non-fatal: a failing task marks itself undetermined and the property still
completes with a report.

**Commute** is computed twice per location, off-peak (~13:00) and rush hour
(~08:30), both through the Routes API with `TRAFFIC_AWARE`. The gate is decided
on the rush-hour figure. Car only.

**Erfpacht** is pure code. Freehold is 100, eeuwigdurend afgekocht about 95,
bought off until a date is scored on years remaining (`40 + years × 1.15`,
clamped 32–90). A short remaining term or a live annual canon is the real risk
and is scored as such.

**Neighbourhood** runs **three parallel grounded passes**, merged before
extraction. One pass is not enough: search retrieval is stochastic and a single
pass will miss a recent incident entirely. A serious, dated incident in or next
to the buurt caps safety at 3 **in code**, via a boolean the extractor sets, not
by asking the model to be careful.

**Amenities** come from Places API. Nearest supermarket drives the score. A
transit station is a small bonus. Schools and daycare are map-only and never
scored.

**Finance** is fully deterministic (see below).

**Condition** is a multimodal read over the listing text plus the harvested
photo gallery. It outputs a renovation level, a keep-list and red flags that
must quote the phrase that triggered them. The euro range is computed in
`research/renovation.ts`; the model never outputs money.

## Finance

`research/finance.ts` plus `research/finance-norms.ts`. No model involved.

Toetsinkomen (a second income counts 100% since 2023) → financieringslast­
percentage from the official 2026 table, interpolated between anchor rows →
30-year annuity → energy-label bonus. Then per-property: NHG against the
kostengrens, the under-35 startersvrijstelling, itemised kosten koper, own money
required, and a first-year monthly cost with hypotheekrenteaftrek netted against
the eigenwoningforfait.

Values outside the transcribed table are **clamped and flagged**
(`clampedToTable`), never extrapolated.

The single LLM touch anywhere near money is `gemini/starterslening.ts`, a
per-gemeente scheme lookup. It receives city, price and the buyers' municipality
of residence. It never sees incomes or birthdates.

When the 2027 norms land, `finance-norms.ts` is the only file that changes.

## Scoring

`research/scoring.ts`. A weighted 0-100 blend of six components: commute 30,
safety 20, amenity 15, energy 15, erfpacht 12, price 8. Weights are editable in
Settings and normalised.

A component with missing data scores neutral and is flagged
`determined: false`, so a failed lookup never silently drags a score down.

Verdict: any gate FAIL → "Has dealbreakers", regardless of score. Otherwise ≥75
is "Strong fit", below that "Worth a viewing".

## Trust rules

These exist because each one was violated once and produced a confidently wrong
report:

- **Never present an unverified number or URL as fact.** "Couldn't determine"
  is a valid, expected output.
- **Distinguish "could not reach the source" from "the source said nothing".**
  The first throws `UpstreamError`; the second is a clean empty result.
- **Never trust a model-provided URL.** It invents plausible
  `cloud.funda.nl` image URLs that 404. `funda/og-image.ts` validates every one
  with a ranged GET before use.
- **Funda blocks plain server fetches**, serving bots a stripped page with no
  `og:image`. The image and metadata readers identify as a whitelisted
  social-preview crawler; grounded Gemini calls can read the real page.

## Data

One SQLite file (WAL) in `HUISCHECK_DATA_DIR`, defaulting to `./data`. Plain
`.sql` migrations in `migrations/`, applied at startup and tracked in
`_migrations`.

| Table | Holds |
|---|---|
| `properties` | Parsed facts, erfpacht fields, score, verdict, full `report_json`, progress |
| `reference_locations` | The four commute anchors: slug, name, address, coords, max minutes |
| `commutes` | One row per property × location × window (`mode` is `offpeak`/`peak`, a legacy column name) |
| `amenities` | Supermarket, transit, school, daycare with distances |
| `settings` | Key/value: gates, weights, household profile, finance profile |
| `users` / `sessions` | scrypt hashes and opaque server-side sessions |

**Migrations run once per process**, when the DB is first opened. Next's
hot-reload keeps the cached connection, so a newly added migration does not
apply on reload. Restart the dev server after adding one.

## Auth

Every page lives under the `src/app/(app)/` route group, whose layout calls
`requireUser()`. Every API handler calls `isAuthenticated()`. Both validate the
session id against the database on each request, so deleting a row revokes
access immediately.

There is deliberately **no `middleware.ts`**: a middleware redirect cannot carry
a relative Location, and an absolute one leaks whatever internal host the app is
running behind.

Open surfaces: `/login`, the login and logout endpoints, and `/api/health`.

## Adding a research task

1. Write it in `src/lib/research/`, returning a typed block plus a
   `determined` flag.
2. Add it to the `Promise.all` in `pipeline.ts`. Make it non-fatal.
3. Store it under `report_json`. Old rows simply lack the key, so read it
   defensively rather than adding a migration.
4. If it should affect the score, give it a weight in `scoring.ts` and a
   Settings field. If it is informational, do not.

## Things that will bite you

- **Run one dev server.** A second instance grabs another port and serves a
  cached DB connection.
- **`output: standalone` does not trace `migrations/`.** The deploy has to copy
  them next to `server.js`.
- **Uploaded photos live outside `public/`** and are served by the
  `/uploads/[file]` route handler, so they stay behind auth.
- **A property researched before a behaviour change keeps its old data** until
  re-run. There is a re-run button for exactly this.
