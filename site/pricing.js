// Verified wholesale is confidential. Run cost checks privately with the supplied
// cost input, then publish the approved retail and review date only.
export function evaluatePrice(book, product, {
  cost = product.landedCost, previousCost, previousCheck, originalPrice, rechecked = false
} = {}) {
  const { targetPrice, ceilingPrice, floorGM, targetGM } = product;
  if (!Number.isFinite(targetPrice) || targetPrice <= 0 ||
      !["suggested", "confirmed"].includes(product.status)) throw Error("Invalid retail entry");
  if (ceilingPrice !== null && targetPrice > ceilingPrice) throw Error("Retail exceeds ceiling");
  if (product.floorPrice !== null && targetPrice < product.floorPrice) throw Error("Retail below floor");
  const dated = /^\d{4}-\d{2}-\d{2}$/.test(product.checkedOn);
  if (product.status === "confirmed" && !dated) throw Error("Missing price review date");
  const reviewed = rechecked && dated && (!previousCheck || product.checkedOn > previousCheck);
  if (originalPrice && 1 - targetPrice / originalPrice > book.maxDiscount + Number.EPSILON && !reviewed)
    throw Error("Discount requires a dated COGS review");
  if (cost === null) return { price: targetPrice, margin: null };
  if (!Number.isFinite(cost) || cost < 0) throw Error("Invalid cost");
  if (previousCost > 0 && Math.abs(cost - previousCost) / previousCost > book.costRecheckThreshold && !reviewed)
    throw Error("Cost change requires a dated review");
  const grossUp = gm => (cost + book.processingFixed + book.platform) / (1 - gm - book.processingRate);
  const floor = grossUp(floorGM);
  const target = grossUp(targetGM);
  const step = target > book.roundingThreshold ? book.roundingStepAbove : 1;
  const rounded = Math.max(Math.round(target / step), Math.ceil(floor / step)) * step;
  const renegotiate = product.sku === "P1" && target > ceilingPrice;
  const margin = 1 - book.processingRate - (cost + book.processingFixed + book.platform) / targetPrice;
  if (product.status === "confirmed" && margin < floorGM) throw Error("Margin below floor");
  return { price: targetPrice, recommendation: Math.min(rounded, ceilingPrice ?? Infinity), floor, target, margin, renegotiate };
}

export function bundleAllowed(book, wholesale, landedPackCost) {
  if (![wholesale, landedPackCost].every(cost => Number.isFinite(cost) && cost >= 0)) return false;
  return 1 - book.processingRate - (wholesale + landedPackCost + book.platform + book.processingFixed) / book.bundle.price >= book.bundle.minMargin;
}

export function validateBook(book) {
  for (const item of book.products) {
    const { margin } = evaluatePrice(book, item);
    if (margin === null || margin < item.floorGM) throw Error(item.sku + ": margin below floor or missing cost");
  }
  const ladder = [
    ...book.products.filter(p => p.grams).map(p => p.targetPrice / p.grams),
    ...book.laterPowder.map(p => p.perGram)
  ];
  if (ladder.some((rate, i) => i && rate >= ladder[i - 1])) throw Error("Invalid per-gram taper");
  return book;
}
