// Project only the fields the storefront can display. The price book contains
// planning assumptions and is never a browser response.
import { ok } from "node:assert/strict";
import { PRODUCTS } from "../site/lots.js";
import { validateBook } from "../site/pricing.js";
import { reviewedCents } from "../site/bag.js";

export function storefrontMode(config) {
  const mode = config.match(/window\.storefront\s*=\s*Object\.freeze\(\{\s*mode:\s*"(preview|live)"/)?.[1];
  ok(mode, "Unrecognized storefront mode");
  return mode;
}

export function retailCatalog(book, active, mode, now = Date.now()) {
  const { products } = validateBook(book);
  const catalog = new Map(products.map(item => [item.sku, item]));
  const expected = [...PRODUCTS.serum.skus, ...PRODUCTS.powder.skus];
  ok(products.length === expected.length && expected.every(sku => catalog.has(sku)), "Unexpected retail SKUs");
  return { products: expected.map(sku => {
    const item = catalog.get(sku);
    const serum = sku === "P1";
    const result = { sku, name: serum ? PRODUCTS.serum.name : PRODUCTS.powder.name };
    if (!serum) result.grams = sku === "R1" ? 1 : 5;
    const cents = reviewedCents(item, now);
    if (item.status === "confirmed") ok(cents !== null, "Invalid retail review for " + sku);
    if (mode === "live" && Object.hasOwn(active, sku) && cents !== null) {
      result.status = "confirmed";
      result.checkedOn = item.checkedOn;
      result.targetPrice = cents / 100;
    }
    return result;
  }) };
}
