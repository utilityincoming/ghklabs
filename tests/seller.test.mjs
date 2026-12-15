import test from "node:test";
import assert from "node:assert/strict";
import { disclosure, renderSeller } from "../scripts/seller.mjs";

test("seller details stay pending until both fields are supplied", () => {
  const blank = { legalName: null, publicAddress: null };
  assert.match(disclosure(blank), /pending/);
  assert.throws(() => disclosure({ ...blank, privateNote: "x" }));
  for (const value of [null, "", "<script>", "TBD", "a\nb"]) {
    assert.throws(() => disclosure({ legalName: "Fixture", publicAddress: value }));
  }
});

test("seller generation preserves policy holds and rejects ambiguous slots", () => {
  const text = disclosure({ legalName: "A & B", publicAddress: "Fixture" });
  const html = "Terms pending. <!-- seller -->old<!-- end-seller -->";
  const rendered = renderSeller(html, text);
  assert.match(rendered, /^Terms pending.*A &amp; B/);
  assert.equal(renderSeller(rendered, text), rendered);
  assert.throws(() => renderSeller("", text));
  assert.throws(() => renderSeller(html + html, text));
});
