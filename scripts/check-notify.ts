// Verification of the Telegram notify message builders + env gating. Run with:
//   npx -y tsx scripts/check-notify.ts
// Exits non-zero if any assertion fails. No network is touched.

import assert from "node:assert/strict";
import { failedMessage, notifyEnabled, readyMessage } from "../src/lib/notify";

// Ensure creds are absent so notifyEnabled() reads false in this process
// (config() reads process.env lazily on each call, so this takes effect).
delete process.env.TELEGRAM_BOT_TOKEN;
delete process.env.TELEGRAM_CHAT_ID;

// 1. Dormant without creds.
assert.equal(notifyEnabled(), false, "no creds → notifications disabled");
console.log("  ok    dormant without creds");

// 2. Ready message: emoji, score, escaped address, link.
{
  const msg = readyMessage("Kerkstraat 1 <b>", 42, "Strong fit", 88);
  assert.ok(msg.includes("✅"), "strong fit → ✅");
  assert.ok(msg.includes("88/100"), "score is shown");
  assert.ok(msg.includes("Kerkstraat 1 &lt;b&gt;"), "address is HTML-escaped");
  assert.ok(
    msg.includes("/property/42\">Open report</a>"),
    "link points at the property id",
  );
  console.log("  ok    ready message: emoji + score + escaped address + link");
}

// 3. Ready message with a null score omits the score line.
{
  const msg = readyMessage("Dorpsweg 9", 7, "Worth a viewing", null);
  assert.ok(msg.includes("👀"), "worth a viewing → 👀");
  assert.ok(!msg.includes("/100"), "null score → no score line");
  console.log("  ok    null score omits the score suffix");
}

// 4. Failed message: long reason is truncated to 200 chars.
{
  const longReason = "x".repeat(500);
  const msg = failedMessage("Straat 3", 5, longReason);
  assert.ok(msg.includes("⚠️"), "failure marker present");
  assert.ok(!msg.includes("x".repeat(201)), "reason truncated to 200 chars");
  assert.ok(msg.includes("/property/5\">Open</a>"), "failure link present");
  console.log("  ok    failed message truncates the reason + links");
}

console.log("\nAll notify checks passed.");
