// Offline only. Inputs represent independent trusted server snapshots.
// No event authentication, customer records, network calls or order mutations.
import { ok } from "node:assert/strict";
import { missingFacts } from "./register.mjs";
import { rehearse } from "./checkout.mjs";

const cents = value => Number.isSafeInteger(value) && value >= 0;
const reference = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);

// Freeze the reviewed lines before payment. Shipping and tax come from the final quote.
export function reviewCheckout(request, state, quote, now) {
  const { lines, attributes } = rehearse(request, state, now);
  const { checkoutId, shippingCents, taxCents } = quote;
  ok(reference(checkoutId) && quote.currency === "USD" && cents(shippingCents) && cents(taxCents), "Invalid quote");
  const items = lines.map(({ merchandiseId, quantity }, i) => {
    const { sku, hash, size, unitPriceCents } = request.lines[i];
    return { sku, hash, size, merchandiseId, quantity, unitPriceCents };
  });
  const subtotalCents = items.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0);
  const totalCents = subtotalCents + shippingCents + taxCents;
  ok(cents(totalCents) && totalCents > 0, "Invalid total");
  return { checkoutId, items, attributes, subtotalCents, shippingCents, taxCents, totalCents };
}

// Reconcile a fresh commerce record, never a redirect or browser bag.
// Stable keys need durable uniqueness constraints before real delivery.
function verifyPaidOrder(review, order) {
  ok(reference(order.orderId) && order.checkoutId === review.checkoutId, "Order reference mismatch");
  ok(order.payment === "paid" && order.cancelled === false && order.refundedCents === 0 &&
    order.onHold === false && order.country === "US" && order.currency === "USD", "Payment or order on hold");
  for (const key of ["subtotalCents", "shippingCents", "taxCents", "totalCents"]) {
    ok(order[key] === review[key], "Order amounts changed");
  }
  ok(order.capturedCents === review.totalCents, "Capture mismatch");
  ok(Array.isArray(order.items) && order.items.length === review.items.length, "Order contents changed");
  for (const item of review.items) {
    const paid = order.items.find(line => line.merchandiseId === item.merchandiseId);
    ok(paid && paid.sku === item.sku && paid.quantity === item.quantity &&
      paid.unitPriceCents === item.unitPriceCents, "Order line mismatch");
  }
  ok(review.attributes.every(({ key, value }) => order.attributes?.[key] === value), "Missing checkout acknowledgment");
}

export function reviewOrder(review, order, currentLots, completed) {
  verifyPaidOrder(review, order);
  const receiptKey = "receipt/" + order.orderId;
  const handoffKey = "fulfillment/" + order.orderId;
  const receipt = completed.has(receiptKey) ? null : {
    key: receiptKey, orderId: order.orderId, currency: "USD", totalCents: review.totalCents,
    subtotalCents: review.subtotalCents, shippingCents: review.shippingCents, taxCents: review.taxCents,
    lines: review.items.map(({ sku, size, quantity, unitPriceCents }) => ({ sku, size, quantity, unitPriceCents })),
    support: "/support#orders"
  };
  if (completed.has(handoffKey)) return { receipt, handoff: null, hold: null };
  for (const item of review.items) {
    const lot = currentLots[item.sku];
    if (lot?.hash !== item.hash || lot.size !== item.size)
      return { receipt, handoff: null, hold: "Review changed or withdrawn lot" };
  }
  if (order.fulfillment !== "unfulfilled" || order.inventoryReserved !== true)
    return { receipt, handoff: null, hold: "Review fulfillment and reservation" };
  const lines = review.items.map(({ sku, merchandiseId, quantity, size, hash }) =>
    ({ sku, merchandiseId, quantity, size, reviewedDocument: hash }));
  return { receipt, handoff: { key: handoffKey, orderId: order.orderId, lines }, hold: null };
}

// Offline only. The existing handoff requests a reservation, never permission
// to ship. Compare a fresh partner manifest with the current projected register.
// A mismatched record after collection requires escalation, not another dispatch.
export function reviewDispatch(review, order, partner, current, completed, now = Date.now()) {
  const hold = reason => ({ status: "hold", reason, tracking: null });
  try {
    verifyPaidOrder(review, order);
  } catch {
    return hold("Reconcile payment, cancellation and order details");
  }
  const key = "fulfillment/" + order.orderId;
  if (!completed.has(key) || partner?.handoffKey !== key || partner.orderId !== order.orderId ||
      !reference(partner.acknowledgmentId) ||
      !completed.has("ack/" + order.orderId + "/" + partner.acknowledgmentId))
    return hold("Verify partner acknowledgment");
  if (![partner.asOfMs, partner.expiresMs, now].every(Number.isSafeInteger) ||
      partner.asOfMs < 0 || partner.asOfMs > now || now >= partner.expiresMs)
    return hold("Refresh the partner snapshot");
  if (!Array.isArray(partner.lines) || partner.lines.length !== review.items.length)
    return hold("Reconcile the complete manifest");
  const lines = new Map(partner.lines.map(item => [item?.sku, item]));
  for (const item of review.items) {
    const packed = lines.get(item.sku);
    if (!packed || packed.merchandiseId !== item.merchandiseId ||
        packed.quantity !== item.quantity || packed.size !== item.size)
      return hold("Reconcile the complete manifest");
    const lot = current?.[item.sku];
    const size = item.sku === "P1" ? lot?.label?.size : lot?.packs?.[item.sku];
    if (!lot || lot.recall || lot.recalledOn || missingFacts(item.sku, lot).length ||
        lot.documentSha256 !== item.hash ||
        size !== item.size || !lot.lot || lot.lot !== packed.lotCode)
      return hold("Verify the physical lot and current certificate for every pack");
  }

  const trackingKey = "tracking/" + order.orderId;
  if (partner.stage === "reserved") {
    if (order.fulfillment !== "unfulfilled" || order.inventoryReserved !== true ||
        partner.lines.some(line => line.reserved !== true) || completed.has(trackingKey) ||
        partner.carrierAcceptedMs != null)
      return hold("Reconcile reservation and fulfillment status");
    return { status: "awaiting shipment", tracking: null };
  }
  if (partner.stage !== "shipped" || order.fulfillment !== "fulfilled" ||
      !Number.isSafeInteger(partner.carrierAcceptedMs) || partner.carrierAcceptedMs <= 0 ||
      partner.carrierAcceptedMs > partner.asOfMs || !reference(partner.trackingNumber) ||
      !reference(partner.carrierCode))
    return hold("Confirm full shipment and carrier acceptance");

  return { status: "shipped", tracking: completed.has(trackingKey) ? null : {
    key: trackingKey, orderId: order.orderId,
    carrierCode: partner.carrierCode, trackingNumber: partner.trackingNumber
  } };
}
