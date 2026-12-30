import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = route => readFileSync("site/" + route + ".html", "utf8");
const science = read("science");
const quality = read("quality");
const specs = quality.match(/<section id="specifications"[\s\S]*?<\/section>/)[0];

test("science separates the experiment, product specifications and lot lookup", () => {
  const links = science.match(/<nav class="source-strip"[\s\S]*?<\/nav>/)[0];
  assert.deepEqual([...links.matchAll(/href="([^"]+)"/g)].map(m => m[1]),
    ["#color", "/quality#specifications", "/quality#lot-index"]);
  assert.ok(science.includes('id="color" data-class="lab" data-setting="solution"'));
  assert.ok(quality.includes('href="#specifications"'));
  assert.ok(quality.includes('id="lot-index"'));
  for (const page of [quality, science]) {
    assert.ok(page.includes('href="/shop/serum#formula"'));
    assert.ok(page.includes('href="/site/records.css"'));
  }
  assert.match(read("shop/serum"), /id="formula"[^>]*>\s*<h2>Formula details/);
});

test("powder links select the same pack as the destination lot record", () => {
  const powder = read("shop/powder");
  for (const [sku, weight] of [["R1", "1 g"], ["R2", "5 g"]]) {
    assert.ok(specs.includes('href="/shop/powder?pack=' + sku + '#spec-' + sku + '">' + weight + ' pack record'));
    assert.ok(powder.includes('id="spec-' + sku + '" tabindex="-1"><h3>' + weight + ' pack'));
  }
  // Certificate availability and file links belong to the generated register.
  assert.doesNotMatch(specs, /\/coa\/|data-coa-hash|Pending certificate|No lot released/);
});
