import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { retailCatalog, storefrontMode } from "../scripts/retail.mjs";
import { reviewedCents } from "../site/bag.js";

const read = path => readFileSync(path, "utf8");
const book = () => JSON.parse(read("site/pricebook.json"));
const now = Date.parse("2026-03-01");

test("preview and unreviewed products expose identity only, even with lot coverage", () => {
  const input = book();
  const active = { P1: {}, R1: {}, R2: {} };
  input.products[1].internalNote = "PRIVATE";
  const preview = retailCatalog(input, active, "preview", now);
  assert.deepEqual(preview.products.map(p => Object.keys(p)), [
    ["sku", "name"], ["sku", "name", "grams"], ["sku", "name", "grams"]
  ]);
  assert.deepEqual(preview.products.map(p => p.grams), [undefined, 1, 5]);
  for (const item of input.products) Object.assign(item, { status: "suggested", checkedOn: null });
  assert.deepEqual(retailCatalog(input, active, "live", now), preview);
  Object.assign(input.products[0], { status: "confirmed", checkedOn: "2026-02-01" });
  assert.deepEqual(retailCatalog(input, active, "preview", now), preview);
});

test("only reviewed retail with matching pack coverage can appear in live mode", () => {
  const input = book();
  for (const p of input.products) Object.assign(p, { status: "confirmed", checkedOn: "2026-02-01" });
  const { products } = retailCatalog(input, { R2: { hash: "not public here" } }, "live", now);
  assert.deepEqual(products.map(p => reviewedCents(p, now)), [null, null, reviewedCents(input.products[2], now)]);
  assert.deepEqual(Object.keys(products[2]), ["sku", "name", "grams", "status", "checkedOn", "targetPrice"]);
  assert.equal(retailCatalog(input, {}, "live", now).products[2].targetPrice, undefined);
  for (const invalid of ["2026-02-30", "2026-03-02"]) {
    input.products[2].checkedOn = invalid;
    assert.throws(() => retailCatalog(input, {}, "live", now), /Invalid retail review/);
  }
});

test("deployment serves the generated catalog, never the planning file", () => {
  const { rewrites } = JSON.parse(read("vercel.json"));
  assert.ok(read(".vercelignore").split(/\r?\n/).includes("/site/pricebook.json"));
  assert.equal(rewrites.find(r => r.source === "/pricebook.json").destination, "/site/retail.json");
  assert.ok(rewrites.some(r => r.source.includes("retail.json") && r.destination === "/site/:asset"));
  assert.ok(!rewrites.some(r => r.source.includes("pricebook.json") && r.destination !== "/site/retail.json"));
  assert.match(read("site/store.js"), /fetch\("\/retail\.json"\)/);
  assert.doesNotMatch(read("site/store.js"), /pricebook|evaluatePrice|Planning GM/);
  assert.throws(() => storefrontMode(""), /Unrecognized storefront mode/);
  const input = book();
  input.products[2].sku = "R1";
  assert.throws(() => retailCatalog(input, {}, "preview"), /Unexpected retail SKUs/);
});
