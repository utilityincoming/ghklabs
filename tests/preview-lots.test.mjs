import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { project, bindings, replay, scan, verifyPDF } from "../scripts/register.mjs";
import { slots } from "../scripts/render-register.mjs";

// Symbolic tokens exercise projection only. They must never pass intake.
const powder = {
  type: "release", coa: {path: "/coa/{hash}.pdf", recordedOn: "2026-01-01"}, product: "powder", lot: "{lot}", releasedOn: "2026-01-01",
  packs: { R1: "1 g", R2: "5 g" }, suppliedForm: "{form}", identityMethod: "{method}", purity: "{purity}",
  purityMethod: "{purity method}", documentSha256: "{hash}"
};
const recall = { type: "recall", product: "powder", lot: powder.lot, recalledOn: "2026-01-02" };
const next = { ...powder, lot: "{next}", packs: { R1: "1 g" }, releasedOn: "2026-01-02" };

test("empty register preserves preview and rejects invented data and incomplete bindings", () => {
  const state = project([]);
  assert.deepEqual(state.current, {});
  assert.match(slots(state).index.intro, /First serum lot/);
  assert.doesNotMatch(slots(state).index.rows, /<table/);
  assert.match(slots(state).quality.ledger, /No lot released/);
  assert.throws(() => project([{lotCode: powder.lot}]), /unsafe fact/);
  assert.deepEqual(bindings({ P1: {} }), {});
});

test("hash binds exact bytes, independent of filename", () => {
  const bytes = Buffer.from("%PDF-test header only");
  const hash = createHash("sha256").update(bytes).digest("hex");
  verifyPDF(bytes, hash);
  assert.throws(() => verifyPDF(Buffer.concat([bytes, Buffer.from(" ")]), hash), /mismatch/);
  assert.throws(() => verifyPDF(Buffer.from("redirect"), hash), /PDF/);
});

test("shared batch recall removes both packs, retaining the original document", () => {
  const state = replay([powder, recall]);
  assert.deepEqual(state.current, {});
  const pages = slots(state);
  assert.match(pages.quality.ledger, /Recalled 2026-01-02/);
  assert.match(pages.quality.ledger, /\{hash\}\.pdf/);
  assert.doesNotMatch(pages["shop/powder"].packs, /Representative|\{purity\}/);
});

test("recall only removes affected bindings and never restores an older release", () => {
  assert.deepEqual(Object.keys(replay([powder, next, recall]).current), ["R1"]);
  assert.deepEqual(Object.keys(replay([powder, next, { ...recall, lot: next.lot }]).current), ["R2"]);
  assert.throws(() => replay([powder, powder]), /Duplicate/);
  assert.throws(() => replay([recall]), /Invalid recall/);
  assert.throws(() => replay([powder, recall, recall]), /Invalid recall/);
  assert.throws(() => replay([next, powder]), /Older lot/);
});

test("serum stays separate and withdrawn label facts disappear", () => {
  const serum = { type: "release", coa: {path: "/coa/{hash}.pdf", recordedOn: "2026-01-01"}, product: "serum", lot: "{lot}", releasedOn: powder.releasedOn,
    identityMethod: "{identity}", documentSha256: "{digest}",
    label: { percent: "{percent}", size: "{size}", inci: "A & B <tag>" } };
  const pages = slots(replay([powder, serum]));
  assert.match(pages["shop/serum"].formula, /A &amp; B &lt;tag&gt;/);
  assert.doesNotMatch(pages["shop/serum"].certificate, /purity/);
  assert.doesNotMatch(pages["shop/powder"].packs, /percent|Storage/);
  const after = slots(replay([serum, { ...recall, product: "serum" }]));
  assert.doesNotMatch(after["shop/serum"].formula, /percent|tag/);
  assert.match(pages.index.rows, /<table class="ledger">[\s\S]*Released/);
  assert.match(after.index.rows, /<table class="ledger">[\s\S]*Recalled/);
});

test("product scan covers metadata, alternative text and case variants", () => {
  for (const term of ["heal", "repairing", "recovery", "reverse", "boost collagen", "DNA", "gene",
    "inflammation", "wounds", "clinical proof", "PROVEN", "dose", "protocol", "hair growth"]) {
    assert.throws(() => scan('<img alt="' + term + '">'));
    assert.throws(() => scan('<meta content="' + term + '">'));
  }
});

test("local bag requires live mode, confirmed pricing and the same active certificate", async () => {
  const { quantities, savedLine } = await import("../site/bag.js");
  const products = new Map([["R1", { status: "confirmed", checkedOn: "2020-01-01", targetPrice: 34 }]]);
  const lots = { R1: { hash: "{hash}", size: "1 g" } };
  const saved = { R1: savedLine(1, lots.R1, products.get("R1")) };
  assert.deepEqual(quantities(saved, true, lots, products), { R1: 1 });
  assert.deepEqual(quantities(saved, false, lots, products), {});
  assert.deepEqual(quantities(saved, true, {}, products), {});
  assert.deepEqual(quantities(saved, true, { R1: { hash: "{next}" } }, products), {});
  products.get("R1").targetPrice = 35;
  assert.deepEqual(quantities(saved, true, lots, products), {});
  products.get("R1").targetPrice = 34;
  products.get("R1").status = "suggested";
  assert.deepEqual(quantities(saved, true, lots, products), {});
});

test("pack links distinguish pending, current and withdrawn records", () => {
  const page = events => slots(replay(events))["shop/powder"];
  const empty = page([]);
  assert.equal(empty.packLinks.match(/Certificate pending/g).length, 2);
  const one = page([next]);
  assert.match(one.packLinks, /#spec-R1">1 g · View certificate/);
  assert.match(one.packLinks, /#spec-R2">5 g · Certificate pending/);
  assert.match(one.packs, /Supplied form<\/dt><dd>\{form\}/);
  const mixed = page([powder, next, recall]);
  assert.match(mixed.packLinks, /#spec-R1">1 g · View certificate/);
  assert.match(mixed.packLinks, /data-recalled class="pack-link" data-pack="R2"/);
  assert.match(mixed.packLinks, /#spec-R2">5 g · Recall notice/);
  assert.doesNotMatch(mixed.packs.split('id="spec-R2"')[1], /\.pdf|\{form\}/);
});

test("different supplied forms cannot be sold as pack sizes of the same powder", () => {
  const other = { ...next, suppliedForm: "{other form}" };
  assert.throws(() => replay([powder, other]), /same supplied form/);
  assert.deepEqual(Object.keys(replay([powder, other, recall]).current), ["R1"]);
});

test("public records retain focusable links and explicit recall advice with a custom note", () => {
  const state = replay([{ ...powder, recall: { note: "Check <label> & box." } }, recall, next]);
  const { ledger } = slots(state).quality;
  assert.match(ledger, /id="powder-\{lot\}" tabindex="-1" data-code="\{lot\}" data-status="Recalled"/);
  assert.ok(ledger.indexOf('data-status="Recalled"') < ledger.indexOf('data-status="Released"'));
  assert.match(ledger, /Do not use this lot\.<\/strong> Check &lt;label&gt; &amp; box\./);
  assert.ok(ledger.includes('href="/quality#powder-{lot}"'));
  assert.ok(ledger.includes('href="/support#lots"'));
});
