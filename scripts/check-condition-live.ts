// Live calibration check for the condition read — runs the real multimodal
// Gemini call (spends one flash-lite request) over the Almere kluswoning
// fixture, with its full gallery resolved live. The LLM's level pick is
// nondeterministic, so this prints the result for a human to judge instead of
// asserting a specific level; it only fails when the read itself fails.
//
//   GEMINI_API_KEY=… npx -y tsx scripts/check-condition-live.ts <listing-text-file>
//
// (reads GEMINI_API_KEY from your .env.local)

import { readFileSync } from "node:fs";
import { resolveListingImages } from "../src/lib/funda/listing-images";
import { assessCondition } from "../src/lib/gemini/condition";

const FIXTURE_URL =
  "https://www.funda.nl/detail/koop/almere/huis-mahlerstraat-37/80887747/";

async function main(): Promise<void> {
  const textPath = process.argv[2];
  if (!textPath) {
    console.error("Usage: check-condition-live.ts <listing-text-file>");
    process.exit(1);
  }
  const listingText = readFileSync(textPath, "utf8");

  console.log("Resolving gallery…");
  const images = await resolveListingImages(FIXTURE_URL);
  console.log(`  ${images.length} image(s).`);

  console.log("Running the condition read…");
  const c = await assessCondition({
    listingText,
    buildYear: 1987,
    energyLabel: "A",
    livingM2: 113,
    price: 385_000,
    images,
  });

  if (!c.available) {
    console.error(`FAIL — condition read unavailable: ${c.error}`);
    process.exit(1);
  }

  console.log(`\nphotosConsidered: ${c.photosConsidered}`);
  console.log(`level:  ${c.renovation?.level}`);
  console.log(`items:  ${c.renovation?.items.join(", ") || "(none)"}`);
  console.log("drivers:");
  for (const d of c.renovation?.drivers ?? []) console.log(`  - ${d}`);
  const est = c.renovation?.estimate;
  if (est?.determined) {
    console.log(`estimate: €${est.low}–€${est.high}`);
    for (const b of est.basis) console.log(`  ${b}`);
  }
  console.log("\nok — condition read completed (judge the level above).");
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
