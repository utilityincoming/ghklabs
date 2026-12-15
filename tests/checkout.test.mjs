import { reviewCheckout, reviewOrder } from "../scripts/order-review.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { savedLine } from "../site/bag.js";
import { blockers, notices, rehearse } from "../scripts/checkout.mjs";

function fixture() {
  const products = JSON.parse(readFileSync("site/pricebook.json")).products;
  const state = { products: new Map(), lots: {}, variants: {}, notices: notices() };
  const request = { country: "US", accepted: { ...state.notices }, lines: [] };
  products.forEach((item, i) => {
    const { sku, size } = item;
    const hash = String(i).repeat(64);
    state.products.set(sku, { ...item, status: "confirmed", checkedOn: "1970-01-01" });
    state.lots[sku] = { hash, size };
    state.variants[sku] = { sku, id: "gid://shopify/ProductVariant/" + (i + 1),
      size, documentSha256: hash, processorApproved: true, priceCents: item.targetPrice * 100,
      currency: "USD", availableForSale: true, available: 2, asOfMs: 1, expiresMs: 3 };
    request.lines.push({ sku, ...savedLine(1, state.lots[sku], state.products.get(sku)), price: 0, merchandiseId: "ignored" });
  });
  return { state, request };
}

test("rehearsal builds only approved Shopify lines and both mixed-bag notices", () => {
  const { state, request } = fixture();
  const input = rehearse(request, state, 2);
  assert.deepEqual(input.lines[0], { merchandiseId: state.variants.P1.id, quantity: 1 });
  assert.deepEqual(input.attributes.map(a => a.key), ["cosmetic_disclaimer_version", "raw_notice_version", "raw_acknowledgment"]);
  assert.equal(input.attributes.at(-1).value, "accepted");
  for (const kind of ["raw", "cosmetic"]) {
    assert.throws(() => rehearse({ ...request, accepted: { ...request.accepted, [kind]: "old" } }, state, 2), /notice/);
  }
});

test("powder approval is independent and one blocked line stops the entire bag", () => {
  const { state, request } = fixture();
  state.variants.R2.processorApproved = false;
  assert.throws(() => rehearse(request, state, 2), /processor/);
  const single = line => rehearse({ ...request, lines: [line] }, state, 2);
  assert.deepEqual(single(request.lines[0]).attributes.map(a => a.key), ["cosmetic_disclaimer_version"]);
  assert.deepEqual(single(request.lines[1]).attributes.map(a => a.key), ["raw_notice_version", "raw_acknowledgment"]);
});

test("rehearsal refuses changed, unavailable or stale variants", () => {
  for (const change of [{ currency: "CAD" }, { priceCents: 0 }, { available: 0 }, { availableForSale: false },
    { asOfMs: 3 }, { expiresMs: 2 }, { id: "unknown" }, { documentSha256: "old" }, { size: "other" }]) {
    const { state, request } = fixture();
    Object.assign(state.variants.R2, change);
    assert.throws(() => rehearse(request, state, 2));
  }
  const { state } = fixture();
  state.variants.R2.id = state.variants.R1.id;
  assert.match(blockers("R2", state, 1, 2).join(), /duplicate/);
  delete state.lots.R1;
  assert.match(blockers("R1", state, 1, 2).join(), /no eligible lot/);
  state.products.get("P1").checkedOn = "1970-01-02";
  assert.match(blockers("P1", state, 1, 2).join(), /unconfirmed/);
  state.products.get("P1").status = "suggested";
  assert.match(blockers("P1", state, 1, 2).join(), /unconfirmed/);
});

test("invalid input and stale bag lines fail before handoff", () => {
  const { state, request } = fixture();
  const line = request.lines[0];
  for (const lines of [[], [line, line], [{ ...line, sku: "unknown" }], [{ ...line, hash: "old" }],
    ...[0, -1, 1.5, 3, "1"].map(qty => [{ ...line, qty }])]) {
    assert.throws(() => rehearse({ ...request, lines }, state, 2));
  }
  assert.throws(() => rehearse({ ...request, country: "CA" }, state, 2), /US only/);
});

test("preview cannot silently choose a signup SKU or submit a checkout", () => {
  const cart = readFileSync("site/cart.html", "utf8");
  assert.match(cart, /<select name="sku" required>\s*<option value="">/);
  assert.deepEqual([...cart.matchAll(/<option value="([^"]+)"/g)].map(m => m[1]), ["P1", "R1", "R2"]);
  assert.match(readFileSync("site/config.js", "utf8"), /mode: "preview"/);
  assert.match(readFileSync("site/store.js", "utf8"), /<button disabled>Checkout<\/button>/);
});

test("synchronized catalog and Shopify changes still require a fresh bag", () => {
  const { state, request } = fixture();
  const variant = state.variants.R1;
  variant.priceCents += 1;
  state.products.get("R1").targetPrice = variant.priceCents / 100;
  assert.deepEqual(blockers("R1", state, 1, 2), []);
  assert.throws(() => rehearse(request, state, 2), /Bag price changed/);
  request.lines.find(line => line.sku === "R1").unitPriceCents = variant.priceCents;
  variant.size = state.lots.R1.size = "changed";
  assert.throws(() => rehearse(request, state, 2), /Bag size changed/);
});

test("a legacy line without the reviewed unit price cannot be replayed", () => {
  const { state, request } = fixture();
  delete request.lines[0].unitPriceCents;
  assert.throws(() => rehearse(request, state, 2), /Bag price changed/);
});

test("sub-cent prices and invalid review dates cannot enter the bag", () => {
  const { state } = fixture();
  const item = state.products.get("P1");
  for (const patch of [{ targetPrice: 48.001 }, { checkedOn: "2026-02-30" }, { checkedOn: "9999-01-01" }]) {
    assert.throws(() => savedLine(1, state.lots.P1, { ...item, ...patch }), /Invalid bag line/);
  }
});

function paidFixture() {
  const { request, state } = fixture();
  const quote = { checkoutId: "test-checkout", currency: "USD", shippingCents: 500, taxCents: 200 };
  const review = reviewCheckout(request, state, quote, 2);
  const order = { ...quote, orderId: "test-order", country: "US", payment: "paid",
    cancelled: false, refundedCents: 0, onHold: false, fulfillment: "unfulfilled", inventoryReserved: true,
    subtotalCents: review.subtotalCents, totalCents: review.totalCents, capturedCents: review.totalCents,
    items: structuredClone(review.items).reverse(),
    attributes: Object.fromEntries(review.attributes.map(a => [a.key, a.value])) };
  return { review, order, lots: state.lots };
}

test("paid review separates the customer receipt and partner handoff with independent replay keys", () => {
  const { review, order, lots } = paidFixture();
  const done = new Set();
  const { receipt, handoff } = reviewOrder(review, order, lots, done);
  assert.equal(receipt.lines.length, 3);
  assert.equal(receipt.totalCents, receipt.subtotalCents + 700);
  assert.equal(receipt.support, "/support#orders");
  assert.equal(handoff.lines[0].reviewedDocument, lots.P1.hash);
  assert.doesNotMatch(JSON.stringify(receipt), /hash|lotCode|tracking|merchandiseId/);
  done.add(receipt.key);
  assert.deepEqual(reviewOrder(review, order, lots, done), { receipt: null, handoff, hold: null });
  done.add(handoff.key);
  assert.deepEqual(reviewOrder(review, order, lots, done), { receipt: null, handoff: null, hold: null });
});

test("mismatched, partial, refunded or cancelled payments cannot produce actions", () => {
  const { review, order, lots } = paidFixture();
  for (const changes of [{ checkoutId: "different" }, { payment: "authorized" }, { cancelled: true },
    { refundedCents: 1 }, { country: "CA" }, { onHold: true }, { currency: "CAD" }, { capturedCents: 0 },
    { taxCents: 0 }, { shippingCents: 0 }, { attributes: {} }, { items: order.items.slice(1) },
    { items: order.items.map(line => ({ ...line, quantity: 2 })) }]) {
    assert.throws(() => reviewOrder(review, { ...order, ...changes }, lots, new Set()));
  }
});

test("one withdrawn lot or missing reservation holds the entire shipment after payment", () => {
  const { review, order, lots } = paidFixture();
  for (const [changes, current] of [[{}, { ...lots, R1: undefined }], [{ inventoryReserved: false }, lots],
    [{ fulfillment: "partial" }, lots], [{}, { ...lots, P1: { ...lots.P1, size: "changed" } }]]) {
    const result = reviewOrder(review, { ...order, ...changes }, current, new Set());
    assert.ok(result.receipt && result.hold);
    assert.equal(result.handoff, null);
  }
});

test("support topics resolve and notification receipts stay separate from payments", () => {
  const read = path => readFileSync("site/" + path + ".html", "utf8");
  const support = read("support");
  const address = readFileSync("site/config.js", "utf8").match(/supportEmail: "([^"]+)"/)[1];
  const links = [...support.matchAll(/href="mailto:([^"?]+)(?:\?([^"]+))?"/g)];
  assert.equal(links.length, 5);
  for (const [, inbox, query] of links) {
    assert.equal(inbox, address);
    assert.deepEqual([...new URLSearchParams(query).keys()], query ? ["subject"] : []);
  }
  for (const page of ["cart", "notify-error", "thank-you", "legal/returns", "legal/shipping"]) {
    const html = read(page);
    assert.match(html, /href="\/support/);
    assert.doesNotMatch(html, /\[Contact\]/);
    for (const [, id] of html.matchAll(/href="\/support#([^"]+)"/g)) assert.ok(support.includes('id="' + id + '"'));
  }
  assert.match(read("thank-you"), /No order was placed/);
  assert.doesNotMatch(support, /<form|data-price|data-sku/);
});
