import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { calculate } from "../scripts/private-pricing/model.mjs";

const order = {
  list: "34", discount: "10", fee: "2.90", fixed: "0.30", platform: "1",
  extra: "0", floor: "65", maxDiscount: "15", benchmark: "30.60",
  grams: "1", usable: "100", purchase: "300", inbound: "50", pack: "4"
};

test("price matching preserves the distinction between gross and contribution", () => {
  const r = calculate(order);
  assert.equal(r.net, 3060n);
  assert.equal(r.gap, 0n);
  assert.equal(r.fees, 219n);
  assert.equal(r.budget, 852n);
  assert.equal(r.cost, 750n);
  assert.equal(r.contribution, 2091n);
  assert.equal(r.meets, true);
  const shipped = calculate({ ...order, extra: "1.03" });
  assert.equal(shipped.grossBP, r.grossBP);
  assert.equal(shipped.budget, 749n);
  assert.equal(shipped.meets, false);
  assert.equal(calculate({ ...order, extra: "1.02" }).meets, true);
});

test("missing costs cannot pass, invalid rates fail and discounts trigger review", () => {
  for (const field of ["usable","purchase","inbound","pack","extra","fee","platform","fixed","discount","floor","list"]) {
    assert.ok(calculate({ ...order, [field]: "" }).error);
  }
  for (const patch of [{ fee: "35" }, { floor: "-1" }, { list: "1e2" }, { discount: "100" },
    { pack: "1.234" }, { usable: "0" }, { grams: "101" }, { benchmark: "0" }]) {
    assert.ok(calculate({ ...order, ...patch }).error);
  }
  assert.equal(calculate({ ...order, discount: "15" }).review, false);
  assert.equal(calculate({ ...order, discount: "15.01" }).review, true);
});

test("powder uses usable yield, serum uses finished wholesale and order fees apply once", () => {
  assert.equal(calculate({ ...order, usable: "99.5" }).cost, 752n);
  assert.equal(calculate({ ...order, grams: "5" }).cost, 2150n);
  assert.equal(calculate({ ...order, grams: "5" }).fees, 219n);
  assert.equal(calculate({ ...order, serum: true, purchase: "12", inbound: "1", pack: "0" }).cost, 1300n);
});

test("minimum list meets the floor and the previous cent fails", () => {
  for (const discount of ["0", "10", "15", "17.65", "99.99"]) {
    const x = { ...order, discount, list: "1000" };
    const { minimumList } = calculate(x);
    const result = cents => calculate({ ...x, list: (Number(cents) / 100).toFixed(2) });
    assert.equal(result(minimumList).meets, true);
    assert.equal(result(minimumList - 1n).meets, false);
  }
});

test("standalone calculator includes no wholesale figures or external resources", () => {
  const html = execFileSync(process.execPath, ["scripts/private-pricing/build.mjs"], { encoding: "utf8" });
  assert.match(html, /default-src 'none'/);
  assert.match(html, /location.protocol==="file:"/);
  assert.doesNotMatch(html, /landedCost|competitorRefs|localStorage|sessionStorage|fetch\(|https?:|<form|<script src/);
  for (const id of ["ghk-cu-acetate","ghk-cu-hydrochloride","ghk2-cu","ahk-cu","serum"]) {
    assert.ok(html.includes('"id":"' + id + '"'));
  }
});

test("multi-unit orders share fixed and platform charges once", () => {
  const trade = { ...order, serum: true, purchase: "10", inbound: "0", pack: "0", list: "28.80", benchmark: "" };
  const single = calculate(trade);
  const six = calculate({ ...trade, units: "6" });
  assert.equal(single.fees - six.fees, 130n - 22n);
  assert.equal(six.contribution - single.contribution, 108n);
  for (const units of ["", "0", "1.5", "-2", "10000"]) assert.ok(calculate({ ...trade, units }).error);
  const { minimumList } = six;
  const at = cents => calculate({ ...trade, units: "6", list: (Number(cents) / 100).toFixed(2) });
  assert.equal(at(minimumList).meets, true);
  assert.equal(at(minimumList - 1n).meets, false);
});

test("serum model carries the draft trade row", () => {
  const html = execFileSync(process.execPath, ["scripts/private-pricing/build.mjs"], { encoding: "utf8" });
  assert.match(html, /"label":"Trade","channel":"Draft · 6 per order","units":6,"price":"28.80"/);
});
