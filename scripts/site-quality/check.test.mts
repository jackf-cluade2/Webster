// npx tsx --test scripts/site-quality/check.test.mts
import assert from "node:assert/strict";
import { test } from "node:test";
import { extractDocument, inventedImages, missingDetails, repairPage } from "../../src/lib/site-check";

test("finds the page in the reply, whatever the doctype's case", () => {
  assert.equal(extractDocument("Here it is:\n<!doctype html><html></html>\nDone"), "<!DOCTYPE html><html></html>");
  assert.equal(extractDocument("<!DOCTYPE html><html>cut off"), null);
});

test("replaces made-up pictures and keeps the owner's photos, logo and fonts", () => {
  const given = "Photos: https://cdn.webster.test/a.jpg?x=1&y=2 — the shop";
  const html =
    '<!DOCTYPE html><html><head><style>@import url(https://fonts.googleapis.com/css2?family=Anton);.h{background:url("https://images.unsplash.com/photo-1")}</style></head>' +
    '<img alt="Shop" src="https://cdn.webster.test/a.jpg?x=1&amp;y=2"><img src="https://images.unsplash.com/photo-2" srcset="https://images.unsplash.com/photo-2 2x"></html>';
  assert.deepEqual(inventedImages(html, given), ["https://images.unsplash.com/photo-2", "https://images.unsplash.com/photo-1"]);
  const fixed = repairPage(html, given);
  assert.ok(!fixed.includes("unsplash"));
  assert.ok(fixed.includes("a.jpg?x=1&amp;y=2") && fixed.includes("family=Anton"));
  assert.ok(fixed.includes('name="viewport"'));
});

test("a good page is left exactly as it is", () => {
  const html = '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width"></head><body>Hi</body></html>';
  assert.equal(repairPage(html, ""), html);
});

test("lists what the owner still has to fill in, once each, ignoring code", () => {
  const html = "<script>a[Index]</script><p>[Your phone number]</p><a>[your phone number]</a><p>[Your address]</p>";
  assert.deepEqual(missingDetails(html), ["Your phone number", "Your address"]);
  assert.deepEqual(missingDetails(null), []);
});
