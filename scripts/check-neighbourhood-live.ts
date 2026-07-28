// Live calibration check for the neighbourhood safety read — runs the real
// grounded research N times over the Almere fixture and prints each run's
// ratings, so prompt changes can be judged on STABILITY (the rating should not
// swing between runs on the same evidence). Spends 2 Gemini calls per run.
//
//   GEMINI_API_KEY=… npx -y tsx scripts/check-neighbourhood-live.ts [runs]
//
// (reads GEMINI_API_KEY from your .env.local)

import { researchNeighbourhood } from "../src/lib/gemini/neighbourhood";

const FIXTURE = {
  address: "Mahlerstraat 37",
  postcode: "1323 CS",
  city: "Almere",
  householdContext:
    "A couple in their twenties buying their first home together; they want " +
    "children in the coming years, so family-friendliness and child safety matter.",
};

async function main(): Promise<void> {
  const runs = Math.max(1, Number(process.argv[2] ?? 3));
  const ratings: (number | null)[] = [];

  for (let i = 1; i <= runs; i++) {
    console.log(`— run ${i}/${runs} —`);
    const n = await researchNeighbourhood(FIXTURE);
    if (!n.available) {
      console.error(`  unavailable: ${n.error}`);
      ratings.push(null);
      continue;
    }
    ratings.push(n.safetyRating);
    console.log(`  buurt:      ${n.buurt}`);
    console.log(`  safety:     ${n.safetyRating}/5   livability: ${n.livabilityRating}/5`);
    console.log(`  safetyNote: ${n.safetyNote}\n`);
  }

  const seen = [...new Set(ratings.filter((r) => r !== null))];
  console.log(`safety ratings across ${runs} run(s): ${ratings.join(", ")}`);
  if (seen.length <= 1) {
    console.log("ok — rating is stable across runs.");
  } else {
    console.error("UNSTABLE — the rating swung between runs; judge the notes above.");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
