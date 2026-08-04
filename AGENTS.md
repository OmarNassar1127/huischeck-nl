# AGENTS.md

Orientation for AI coding agents working in this repo. Humans want
[CONTRIBUTING.md](./CONTRIBUTING.md) and [ARCHITECTURE.md](./ARCHITECTURE.md);
this file is the short version plus the things that break quietly.

## What this is

Paste a Dutch house listing, get a scored due-diligence report: commute gates,
erfpacht, neighbourhood safety, amenities, mortgage affordability and a
condition read from the listing photos. Next.js App Router + SQLite +
Gemini + Google Maps. Everything self-hosted, single user by default.

## Commands

```bash
npm install
cp .env.example .env.local     # needs a Gemini key and a Google Maps key
npm run add-user -- me
npm run dev

npx -y tsx scripts/check-finance.ts    # asserts the finance engine
```

Run **one** dev server. A second instance grabs another port and serves a cached
database connection, and you will spend an hour debugging a fix that did apply.

Migrations run once per process, when the database is first opened. Next's
hot-reload keeps that connection alive, so a newly added migration does **not**
apply on reload. Restart fully.

## Where things live

```
src/app/(app)/        authenticated pages: dashboard, add, compare, property, settings
src/lib/research/     pipeline, scoring, erfpacht, finance + year-stamped norms
src/lib/gemini/       client, listing parse, neighbourhood, condition, report
src/lib/maps/         geocode, routes, places
src/db/               open + migrate, repositories, mappers
migrations/           plain .sql, applied at startup, tracked in _migrations
```

## Invariants

**Deterministic logic lives in code. The model supplies judgement and prose,
never numbers.** Every euro figure, every gate, every score component is
computed. If your change asks a model for a number and puts it in the report,
it is wrong, and the finance panel stops being trustworthy for everyone.

**Never combine grounding with `responseSchema`.** On Gemini 3 that returns JSON
truncated mid-object. The listing read is deliberately two calls: grounded plain
text (`gemini/fetch-listing.ts`), then a separate structured parse
(`gemini/parse-listing.ts`). Merging them "for simplicity" reintroduces the bug.

**Never trust a URL the model produced.** Image URLs are validated with a ranged
GET before use, because the model invents plausible ones.

**"Could not determine" beats a guess.** An unverified number or URL is never
presented as fact. Keep "could not reach the source" (`UpstreamError`) distinct
from "the source genuinely said nothing" — they are different outcomes and the
report says so.

**Research tasks must be non-fatal.** They run in a `Promise.all` in
`research/pipeline.ts`. A property must still complete if yours throws.

**No seeded personal data. Ever.** `DEFAULT_HOUSEHOLD_CONTEXT` is an empty
string and stays one. This project shipped once with a real household profile
baked into the default — a couple, their ages, their plans — which leaked
private information *and* skewed every user's neighbourhood research toward
someone else's life. Defaults are neutral or absent. The same goes for
addresses, incomes, reference locations and scoring weights.

**API keys come from the environment and never touch the database.**

## Adding to the report

1. Write the task in `src/lib/research/`, returning a typed block and a
   `determined` flag.
2. Add it to the pipeline's `Promise.all`, non-fatally.
3. Store under `report_json`. Old rows simply lack the key, so read defensively
   rather than writing a migration.
4. Scoring it is a **separate** decision. Counts toward the score → add a weight
   in `scoring.ts` and a Settings field. Informational → leave it out.

## Updating the norms

When the 2027 lending norms land, `src/lib/research/finance-norms.ts` is the
only file that changes. Every constant carries the URL it came from and the date
it was retrieved. Keep that up: a number without a source is not reviewable.
Then run `scripts/check-finance.ts`.

## Conventions

- Strict TypeScript, no `any`. `noUncheckedIndexedAccess` is on.
- No file over 500 lines.
- Every page and API route requires auth. The only open surfaces are `/login`,
  the login endpoint, and `/api/health`, which exposes no data.

## Do not

- Commit `.env.local`, `data/`, or any real address, income or property.
- Downgrade Next to silence `npm audit`. See the note in the README.
- Add a second dev server, a second database connection, or a global cache in
  front of the repositories.
- Report a change as verified without saying what you ran. For anything touching
  finance or scoring, include the numbers before and after.
