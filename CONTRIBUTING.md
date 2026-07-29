# Contributing

## A field came back empty

Usually the parse, not the network. The listing read is **two** calls and they
fail differently:

1. `gemini/fetch-listing.ts` — grounded, reads the page, returns plain text.
2. `gemini/parse-listing.ts` — structured, turns that text into typed fields.

A missing price almost always means the fetch worked and the parse never ran, or
ran on empty text. Check `listingText` on the row before assuming Funda changed.

You can exercise either half on its own. Both are plain functions.

**Never combine grounding with `responseSchema`.** On Gemini 3 that returns JSON
truncated mid-object. If you are tempted to "simplify" the two calls into one,
that is why they are separate.

## Adding a research task

1. Write it in `src/lib/research/`, returning a typed block plus a `determined`
   flag.
2. Add it to the `Promise.all` in `research/pipeline.ts`, and make it
   **non-fatal**. A property must still complete if your task throws.
3. Store the result under `report_json`. Old rows just lack the key, so read it
   defensively instead of writing a migration.
4. Scoring it is a separate decision. If it should count, add a weight in
   `scoring.ts` and a Settings field. If it is informational, leave it out of
   the score.

## The rule that matters most

**Deterministic logic lives in code. The model supplies judgement and prose,
never numbers.**

If your task produces a euro figure, a gate or a score, compute it. Do not ask
the model for it, and do not let a model-produced number reach the report
unchecked. This is the whole reason the finance panel can be trusted.

Related rules, each of which exists because it was broken once:

- Never present an unverified number or URL as fact. "Couldn't determine" is a
  perfectly good output.
- Keep "could not reach the source" (`UpstreamError`) distinct from "the source
  genuinely said nothing" (a clean empty result).
- Never trust a URL the model gives you. Validate it before use.

## Updating the norms

When the 2027 lending norms land, `src/lib/research/finance-norms.ts` is the
only file that changes. Every constant carries the URL it came from and the date
it was retrieved. Keep that up: a number without a source is not reviewable.

`npx -y tsx scripts/check-finance.ts` asserts the engine against known values.
There are matching harnesses for renovation norms and listing metadata.

## Conventions

- Strict TypeScript, no `any`. `noUncheckedIndexedAccess` is on.
- No file over 500 lines.
- API keys come from the environment and never touch the database.

## Running it

```bash
npm install
cp .env.example .env.local     # needs a Gemini key and a Google Maps key
npm run add-user -- me
npm run dev
```

Run **one** dev server. A second instance grabs another port and serves a cached
database connection.

Migrations apply once per process, when the DB is first opened. Next's
hot-reload keeps that connection, so a newly added migration does **not** apply
on reload. Fully restart after adding one.

## Pull requests

Keep them focused, and say what you verified. For anything touching finance or
scoring, include the numbers before and after.
