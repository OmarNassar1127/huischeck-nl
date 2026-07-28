// Smoke test for the per-photo gallery harvest. Hits Funda live over the
// network, so it's a norm-check you run by hand, not a CI unit test. Run with:
//   npx -y tsx scripts/check-gallery.ts
// Expects ~40 photos for the fixture listing (>= 35 passes).

import { resolveListingImages } from "../src/lib/funda/listing-images";

const FIXTURE =
  "https://www.funda.nl/detail/koop/almere/huis-mahlerstraat-37/80887747/";

async function main(): Promise<void> {
  console.log(`Resolving gallery for:\n  ${FIXTURE}\n`);
  const images = await resolveListingImages(FIXTURE);

  console.log(`Resolved ${images.length} image(s).`);
  if (images.length > 0) {
    console.log(`  first: ${images[0]?.url}`);
    console.log(`  last:  ${images[images.length - 1]?.url}`);
  }

  if (images.length >= 35) {
    console.log("\nok — recovered the full gallery (>= 35).");
  } else {
    console.error(
      `\nFAIL — expected >= 35 images, got ${images.length}. ` +
        "Funda markup may have changed, or the network is blocked.",
    );
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
