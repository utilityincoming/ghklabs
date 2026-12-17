// USD cents, basis points and milligrams. Conservative rounding at each boundary.
function units(value, scale = 2) {
  const text = String(value ?? "").trim();
  if (!/^\d+(\.\d+)?$/.test(text) || text.length > 15) return null;
  const [whole, part = ""] = text.split(".");
  if (part.length > scale) return null;
  return BigInt(whole + part.padEnd(scale, "0"));
}

const up = (a, b) => (a + b - 1n) / b;
const rate = 10000n;

export function calculate(input) {
  const list = units(input.list);
  const discount = units(input.discount);
  const fee = units(input.fee);
  const floor = units(input.floor);
  const fixed = units(input.fixed);
  const platform = units(input.platform);
  const extra = units(input.extra);
  const pack = units(input.pack);
  const purchase = units(input.purchase);
  const inbound = units(input.inbound);
  const usable = units(input.usable, 3);
  const grams = units(input.grams, 3);
  const perOrder = /^[1-9]\d{0,3}$/.test(String(input.units ?? "1")) ? BigInt(input.units ?? 1) : null;
  const benchmark = units(input.benchmark);
  if (!list || [discount, fee, floor, fixed, platform, extra, perOrder].includes(null))
    return { error: "Enter price, fees, fulfillment and margin." };
  if (discount >= rate || fee + floor >= rate) return { error: "Check rates." };
  if (input.benchmark && !benchmark) return { error: "Check comparison price." };
  const net = list * (rate - discount) / rate;
  if (!net) return { error: "Net price rounds to zero." };
  // Fixed and platform charges are per order, so a multi-unit order shares them.
  const shared = up(fixed + platform, perOrder);
  const fees = up(net * fee, rate) + shared;
  const budget = net - fees - extra - up(net * floor, rate);
  const result = {
    net, fees, budget, gap: benchmark ? net - benchmark : null,
    review: discount > units(input.maxDiscount),
    perGram: grams ? net * 1000n / grams : null
  };
  if (!input.serum && (!grams || !usable || grams > usable))
    return { ...result, error: grams && usable ? "Insufficient usable grams." : "Enter usable grams." };
  if (!purchase || inbound === null || pack === null) return { ...result, error: "Enter costs." };
  const cost = (input.serum ? purchase + inbound : up((purchase + inbound) * grams, usable)) + pack;
  const contribution = net - cost - fees - extra;
  // Find the first cent where separately rounded percentage charges clear the floor.
  const flat = cost + shared + extra;
  let minimum = up(flat * rate, rate - fee - floor);
  while (minimum - up(minimum * fee, rate) - up(minimum * floor, rate) < flat) minimum++;
  const minimumList = up(minimum * rate, rate - discount);
  return { ...result, cost, contribution, minimumList, meets: cost <= budget,
    marginBP: contribution * rate / net, grossBP: (contribution + extra) * rate / net };
}
