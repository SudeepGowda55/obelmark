// Self-check for the part that must not be wrong: quote matching. Run: node check.js
import assert from "node:assert/strict";
import { extract, findQuote, robotsAllows, search } from "./plugin/source.js";

const { passages, links } = extract(
  `<head><title>T</title></head><h1>Unlimited&nbsp;backup</h1><p>14-day <b>money</b>-back guarantee, from <a href="/terms#x">€5</a>.</p>
   <script>we never refund anyone</script><ul><li>We don’t offer refunds for cash and crypto payments.</li><li>It costs 11,000.50 euros a year</li></ul>`,
  "https://example.com/pricing",
);
const found = (q) => Boolean(findQuote(q, passages));
assert.deepEqual(links, [{ url: "https://example.com/terms", text: "€5" }]);
assert(found("14-day money-back guarantee, from €5"), "inline tags do not split a sentence");
assert(found("“We don't offer refunds for cash and crypto payments.”"), "quote marks and dashes are folded");
assert(!found("We do not offer refunds for cash"), "a paraphrase fails");
assert(!found("offer refunds for cash and crypto pay"), "a cut word fails");
assert(!found("It costs 11,000"), "a cut number fails");
assert(!found("000.50 euros a year"), "a number missing its start fails");
assert(!found("Unlimited backup 14-day money-back"), "stitching two blocks fails");
assert(!found("we never refund anyone"), "script text is not page text");
assert(!found("money-back guarantee"), "two words are too short");
assert.equal(search(["crypto"], passages).length, 1);
assert.equal(search(["refund"], passages)[0].index, 2);
const robots = "User-agent: *\nDisallow: /private\nAllow: /private/ok$\n\nUser-agent: otherbot\nDisallow: /";
assert.deepEqual(["/", "/private/x", "/private/ok"].map((p) => robotsAllows(robots, p)), [true, false, true]);
console.log("ok");
