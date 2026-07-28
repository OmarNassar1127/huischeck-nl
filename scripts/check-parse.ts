// Verification of the human-typed amount parser (Dutch grouping). Run with:
//   npx -y tsx scripts/check-parse.ts
// Exits non-zero if any case fails. Guards the bug where "450.000" parsed as 450.

import assert from "node:assert/strict";
import { parseDutchAmount } from "../src/lib/format";

const cases: [string, number | null][] = [
  ["450.000", 450000], // NL thousands
  ["€ 450.000 k.k.", 450000], // stray currency + junk
  ["1.234.567", 1234567], // multiple thousands groups
  ["1.234,56", 1234.56], // NL thousands + decimal
  ["3,5", 3.5], // comma decimal
  ["3.5", 3.5], // single dot, <3 digits after → decimal
  ["12.75", 12.75], // decimal, not thousands
  ["3.500", 3500], // NL thousands (3500, not 3.5)
  ["450000", 450000], // plain
  ["2005", 2005], // build year
  ["95", 95], // m²
  ["", null],
  ["   ", null],
  ["-", null],
  ["abc", null],
];

let failures = 0;
for (const [input, expected] of cases) {
  const got = parseDutchAmount(input);
  if (got !== expected) {
    failures++;
    console.error(
      `FAIL parseDutchAmount(${JSON.stringify(input)}) = ${got}, expected ${expected}`,
    );
  }
}
assert.equal(failures, 0, `${failures} parseDutchAmount case(s) failed`);
console.log(`parseDutchAmount: all ${cases.length} cases passed`);
