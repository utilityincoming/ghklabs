// A saved price is a change detector only. Never use it to set a Shopify price.
export function reviewedCents(item, now = Date.now()) {
  if (item?.status !== "confirmed" || typeof item.checkedOn !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(item.checkedOn)) return null;
  const reviewed = Date.parse(item.checkedOn);
  if (!Number.isFinite(reviewed) || reviewed > now ||
      new Date(reviewed).toISOString().slice(0, 10) !== item.checkedOn) return null;
  const cents = Math.round(item.targetPrice * 100);
  return Number.isSafeInteger(cents) && cents > 0 && cents / 100 === item.targetPrice ? cents : null;
}

export function eligible(live, lots, products, sku) {
  return live && Object.hasOwn(lots, sku) && reviewedCents(products.get(sku)) !== null;
}

export function savedLine(qty, lot, product) {
  const unitPriceCents = reviewedCents(product);
  if (unitPriceCents === null || !Number.isInteger(qty) || qty < 1 || qty > 2147483647)
    throw Error("Invalid bag line");
  return { qty, hash: lot.hash, size: lot.size, unitPriceCents };
}

export function quantities(saved, live, lots, products) {
  const result = {};
  for (const [sku, line] of Object.entries(saved || {})) {
    if (eligible(live, lots, products, sku) && line?.hash === lots[sku].hash &&
        line.size === lots[sku].size && line.unitPriceCents === reviewedCents(products.get(sku)) &&
        Number.isInteger(line.qty) && line.qty > 0 && line.qty <= 2147483647) result[sku] = line.qty;
  }
  return result;
}
