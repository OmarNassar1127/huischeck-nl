// Verification of the deterministic Funda "Populariteit" parse helpers against
// inline HTML snippets carrying the live anchor strings (NO network), plus a
// best-effort live resolveListingMeta print. Run with:
//   npx -y tsx scripts/check-listing-meta.ts
// Exits non-zero on the first failed deterministic assertion.

import {
  parseCount,
  parseListedDate,
  resolveListingMeta,
} from "../src/lib/funda/listing-meta";

const FIXTURE_URL =
  "https://www.funda.nl/detail/koop/almere/huis-mahlerstraat-37/80887747/";

let failures = 0;

function check(name: string, cond: boolean, detail = ""): void {
  if (cond) {
    console.log(`  ok    ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failures++;
    console.error(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// The three redundant date forms + the two counters, exactly as seen in the
// live HTML for the fixture listing (Mahlerstraat 37, Almere).
const LIVE_ANCHORS_HTML = `
<script>{"slug":"almere/huis-mahlerstraat-37","date":"2026-07-10T00:00:00"}</script>
<div>["Aangeboden sinds","Juli 10, 2026"]</div>
<p>10-7-2026</p><p class="blur-xs m-0">Op Funda</p>
<p class="blur-xs m-0">2.040x </p><p class="blur-xs m-0">Bekeken</p>
<p class="blur-xs m-0">58x </p><p class="blur-xs m-0">Bewaard</p>
`;

// ── 1. All three fields parse from the live anchor strings ───────────────────
console.log("1. live anchor strings");
{
  check(
    "listedDate → 2026-07-10",
    parseListedDate(LIVE_ANCHORS_HTML) === "2026-07-10",
    `${parseListedDate(LIVE_ANCHORS_HTML)}`,
  );
  check(
    "views (Bekeken) → 2040",
    parseCount(LIVE_ANCHORS_HTML, "Bekeken") === 2040,
    `${parseCount(LIVE_ANCHORS_HTML, "Bekeken")}`,
  );
  check(
    "saved (Bewaard) → 58",
    parseCount(LIVE_ANCHORS_HTML, "Bewaard") === 58,
    `${parseCount(LIVE_ANCHORS_HTML, "Bewaard")}`,
  );
}

// ── 2. The DOM date form alone (no labelled payload) still parses ────────────
console.log("2. DOM date form only");
{
  const domOnly = `<p>10-7-2026</p><p class="blur-xs m-0">Op\n Funda</p>`;
  check(
    "d-m-yyyy before 'Op Funda' → 2026-07-10",
    parseListedDate(domOnly) === "2026-07-10",
    `${parseListedDate(domOnly)}`,
  );
}

// ── 3. Empty / garbage HTML → all null (no fake values) ──────────────────────
console.log("3. empty / garbage HTML");
{
  for (const html of ["", "<html><body>nothing here</body></html>"]) {
    check("listedDate null", parseListedDate(html) === null);
    check("views null", parseCount(html, "Bekeken") === null);
    check("saved null", parseCount(html, "Bewaard") === null);
  }
}

// ── 4. Future-date guard → null (don't grab an unrelated future datetime) ────
console.log("4. future-date guard");
{
  const future = `<div>["Aangeboden sinds","Juli 10, 2099"]</div>
<p>10-7-2099</p><p class="blur-xs m-0">Op Funda</p>`;
  check(
    "far-future listed date rejected → null",
    parseListedDate(future) === null,
    `${parseListedDate(future)}`,
  );
}

if (failures > 0) {
  console.error(`\n${failures} deterministic check(s) FAILED`);
  process.exit(1);
}
console.log("\nAll deterministic listing-meta checks passed.");

// ── 5. Best-effort live fetch — PRINT only (network may be blocked) ──────────
console.log(`\n5. live resolveListingMeta (best-effort):\n  ${FIXTURE_URL}`);
resolveListingMeta(FIXTURE_URL)
  .then((meta) => {
    console.log(`  ${JSON.stringify(meta)}`);
  })
  .catch((err) => {
    console.log(`  live fetch failed (ignored): ${String(err)}`);
  });
