// Offline rehearsal only. No endpoint, Shopify token, customer data or mutation.
import { ok, deepStrictEqual } from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { reviewedCents } from "../site/bag.js";
import { currentLots } from "../site/current-lots.js";
import { validateBook } from "../site/pricing.js";
import { checkRegister } from "./lot-check.mjs";
import { project, bindings } from "./register.mjs";

export const skus = ["P1", "R1", "R2"];
const read = path => readFileSync(path, "utf8");

export function notices() {
  function version(name) {
    const html = read("site/legal/" + name + ".html");
    const body = html.match(/<article class="policy-body">[\s\S]*?<\/article>/)?.[0];
    ok(body, "Missing policy body");
    return createHash("sha256").update(body).digest("hex");
  }
  return { cosmetic: version("cosmetic-disclaimer"), raw: version("raw-material-notice") };
}

// A server must supply the reviewed catalog and fresh stock independently of the bag.
export function blockers(sku, state, qty = 1, now = Date.now()) {
  ok(skus.includes(sku), "Unknown SKU");
  const { products, lots, variants } = state;
  const item = products.get(sku);
  const lot = lots[sku];
  const variant = variants[sku];
  const reasons = [];
  if (!lot || !/^[a-f0-9]{64}$/.test(lot.hash)) reasons.push("no eligible lot");
  const cents = reviewedCents(item, now);
  if (cents === null) reasons.push("price unconfirmed");
  if (!variant) return [...reasons, "no Shopify snapshot"];
  if (variant.sku !== sku || !/^gid:\/\/shopify\/ProductVariant\/[1-9]\d*$/.test(variant.id) ||
      Object.values(variants).filter(v => v?.id === variant.id).length !== 1)
    reasons.push("invalid or duplicate variant mapping");
  if (!lot || variant.documentSha256 !== lot.hash || variant.size !== lot.size)
    reasons.push("lot or size changed");
  if (variant.processorApproved !== true) reasons.push("processor approval missing");
  if (variant.currency !== "USD" || !Number.isSafeInteger(variant.priceCents) ||
      variant.priceCents <= 0 || variant.priceCents !== cents)
    reasons.push("retail mismatch");
  if (variant.availableForSale !== true || !Number.isSafeInteger(variant.available) ||
      variant.available < qty) reasons.push("insufficient stock");
  if (!Number.isSafeInteger(variant.asOfMs) || !Number.isSafeInteger(variant.expiresMs) ||
      variant.asOfMs > now || variant.expiresMs <= now) reasons.push("stock snapshot out of date");
  return reasons;
}

export function rehearse(request, state, now = Date.now()) {
  ok(request.country === "US", "US only");
  ok(Array.isArray(request.lines) && request.lines.length && request.lines.length <= skus.length, "Invalid bag");
  const seen = new Set();
  const lines = request.lines.map(({ sku, qty, hash, size, unitPriceCents }) => {
    ok(!seen.has(sku), "Duplicate SKU");
    seen.add(sku);
    ok(Number.isSafeInteger(qty) && qty > 0 && qty <= 2147483647, "Invalid quantity");
    const reasons = blockers(sku, state, qty, now);
    ok(!reasons.length, sku + ": " + reasons.join(", "));
    ok(hash === state.lots[sku].hash, "Bag certificate changed");
    ok(size === state.lots[sku].size, "Bag size changed");
    ok(unitPriceCents === state.variants[sku].priceCents, "Bag price changed");
    return { merchandiseId: state.variants[sku].id, quantity: qty };
  });
  const attributes = [];
  function requireNotice(kind, key) {
    const value = state.notices[kind];
    ok(/^[a-f0-9]{64}$/.test(value) && request.accepted?.[kind] === value,
      "Missing or stale " + kind + " notice");
    attributes.push({ key, value });
  }
  if (seen.has("P1")) requireNotice("cosmetic", "cosmetic_disclaimer_version");
  if (seen.has("R1") || seen.has("R2")) {
    requireNotice("raw", "raw_notice_version");
    attributes.push({ key: "raw_acknowledgment", value: "accepted" });
  }
  return { lines, attributes, buyerIdentity: { countryCode: "US" } };
}

export function checkoutState(variants = {}) {
  const { lots, errors } = checkRegister({ root: process.cwd() });
  ok(!errors.length, errors.join("\n"));
  const book = validateBook(JSON.parse(read("site/pricebook.json")));
  const products = new Map(book.products.map(item => [item.sku, item]));
  ok(products.size === book.products.length && skus.every(sku => products.has(sku)), "Invalid catalog");
  const state = { products, lots: bindings(project(lots).current), variants, notices: notices() };
  deepStrictEqual(state.lots, currentLots, "Stale generated lot bindings");
  return state;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const snapshot = process.argv[2] ? JSON.parse(read(process.argv[2])) : {};
  const state = checkoutState(snapshot.variants);
  console.log("Offline checkout rehearsal. No Shopify requests.");
  for (const sku of skus) {
    const issues = blockers(sku, state);
    console.log(sku, issues.length ? issues.join(", ") : "eligible for rehearsal");
  }
  console.log("Policy versions", state.notices);
  if (Object.hasOwn(snapshot, "request")) {
    const input = rehearse(snapshot.request, state);
    console.log("Cart input validated for", input.lines.length, "lines. No cart created.");
  }
}
