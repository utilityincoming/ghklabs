// Local bag only. Hosted checkout must independently recheck availability.
export function eligible(live, lots, products, sku) {
  return live && Object.hasOwn(lots, sku) && products.get(sku)?.status === "confirmed";
}

export function quantities(saved, live, lots, products) {
  const result = {};
  for (const [sku, line] of Object.entries(saved || {})) {
    if (eligible(live, lots, products, sku) && line?.hash === lots[sku].hash &&
        Number.isSafeInteger(line.qty) && line.qty > 0) result[sku] = line.qty;
  }
  return result;
}
