import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { currentLot, ledgerOrder, purityLine, sha256Hex, skuProduct, validateRegister } from "../site/lots.js";
import { appendOnly, checkRegister } from "../scripts/lot-check.mjs";

// Synthetic fixture. These are not product data and are never served.
const PDF = Buffer.from("%PDF-1.4\n% synthetic fixture certificate, not a real COA\n");
const SHA = createHash("sha256").update(PDF).digest("hex");
const today = "2026-12-13";

function lot(overrides = {}) {
  return {
    lotCode: "TEST-0001", product: "powder", status: "released", releasedOn: "2026-12-01",
    representative: true, source: "supplier",
    coa: { path: "/coa/powder-TEST-0001.pdf", sha256: SHA, recordedOn: "2026-12-02" },
    figures: { identity: { method: "FIXTURE-ID" }, purity: { value: "FIXTURE-PURITY", method: "FIXTURE-METHOD" } },
    packs: { R1: "FIXTURE-1", R2: "FIXTURE-5" },
    ...overrides
  };
}
const register = lots => ({ schema: 1, lots });
const errorsOf = lots => validateRegister(register(lots), { today }).errors;

test("the checked-in register is valid and empty", () => {
  const shipped = JSON.parse(readFileSync(new URL("../site/lots.json", import.meta.url)));
  assert.deepEqual(validateRegister(shipped, { today }), { lots: [], errors: [] });
});

test("a complete fixture lot validates", () => {
  assert.deepEqual(errorsOf([lot()]), []);
});

test("figures must be text so nothing is rounded", () => {
  const errors = errorsOf([lot({ figures: { purity: { value: 99.2, method: "X" } } })]);
  assert.match(errors.join(), /value is required as text/);
});

test("purity needs its method", () => {
  assert.match(errorsOf([lot({ figures: { purity: { value: "X" } } })]).join(), /method is required beside purity/);
});

test("absent figures are allowed; empty strings are not", () => {
  assert.deepEqual(errorsOf([lot({ figures: {} })]), []);
  assert.match(errorsOf([lot({ figures: { storage: "" } })]).join(), /storage must be text/);
});

test("unknown keys are rejected so typos cannot hide a figure", () => {
  assert.match(errorsOf([lot({ figures: { purty: "X" } })]).join(), /unknown key purty/);
});

test("source must be supplier and dates cannot be in the future", () => {
  assert.match(errorsOf([lot({ source: "in-house" })]).join(), /source must be supplier/);
  assert.match(errorsOf([lot({ releasedOn: "2027-01-01" })]).join(), /releasedOn is in the future/);
  assert.match(errorsOf([lot({ releasedOn: "2026-02-30" })]).join(), /YYYY-MM-DD/);
});

test("a recall needs a date and a note, and only a recall may carry one", () => {
  assert.match(errorsOf([lot({ status: "recalled" })]).join(), /needs recall.on and recall.note/);
  assert.match(errorsOf([lot({ recall: { on: today, note: "x" } })]).join(), /only allowed on a recalled lot/);
});

test("label belongs to the serum, packs to the powder", () => {
  assert.match(errorsOf([lot({ label: { percent: "X" } })]).join(), /label is for the serum only/);
  assert.match(errorsOf([lot({ product: "serum", packs: undefined, coa: { ...lot().coa, path: "/coa/s.pdf" } }), lot({ packs: { R3: "x" } })]).join(), /unknown key R3/);
});

test("duplicate lots and reused paths are rejected", () => {
  assert.match(errorsOf([lot(), lot()]).join(), /duplicate lot/);
  const reused = lot({ lotCode: "TEST-0002" });
  assert.match(errorsOf([lot(), reused]).join(), /used more than once/);
});

test("an invalid register yields no lots", () => {
  assert.deepEqual(validateRegister(register([lot({ source: "lab" })]), { today }).lots, []);
});

test("current lot skips recalls and takes the newest release", () => {
  const older = lot({ lotCode: "A", releasedOn: "2026-10-01", coa: { ...lot().coa, path: "/coa/a.pdf" } });
  const newer = lot({ lotCode: "B", releasedOn: "2026-11-01", coa: { ...lot().coa, path: "/coa/b.pdf" } });
  const recalled = lot({ lotCode: "C", releasedOn: "2026-12-01", status: "recalled", recall: { on: today, note: "x" }, coa: { ...lot().coa, path: "/coa/c.pdf" } });
  const lots = [older, recalled, newer];
  assert.equal(currentLot(lots, "powder").lotCode, "B");
  assert.equal(currentLot(lots, "serum"), null);
  assert.equal(ledgerOrder(lots)[0].lotCode, "C");
  assert.equal(skuProduct("R2"), "powder");
  assert.equal(skuProduct("P1"), "serum");
});

test("purity line keeps the certificate characters and names the method", () => {
  assert.equal(purityLine(lot()), "FIXTURE-PURITY by FIXTURE-METHOD. Same figure as the file.");
});

test("browser hash matches node hash", async () => {
  assert.equal(await sha256Hex(PDF), SHA);
});

test("append-only: removing a lot or swapping a file in place fails", () => {
  assert.deepEqual(appendOnly([lot()], [lot()]), []);
  assert.match(appendOnly([lot()], []).join(), /lot was removed/);
  const swapped = lot({ coa: { ...lot().coa, sha256: "0".repeat(64) } });
  assert.match(appendOnly([lot()], [swapped]).join(), /hash recorded .* changed/);
  const moved = lot({ coa: { path: "/coa/powder-TEST-0001-r2.pdf", sha256: "1".repeat(64), recordedOn: today,
    history: [{ ...lot().coa, replacedOn: today, reason: "Fixture correction" }] } });
  assert.deepEqual(appendOnly([lot()], [moved]), []);
  const recalled = lot({ status: "recalled", recall: { on: today, note: "x" } });
  assert.match(appendOnly([recalled], [lot()]).join(), /recall cannot be undone/);
});

test("checker verifies hashes on disk and finds unrecorded files", () => {
  const root = mkdtempSync(join(tmpdir(), "lots-"));
  mkdirSync(join(root, "site", "coa"), { recursive: true });
  writeFileSync(join(root, "site", "lots.json"), JSON.stringify(register([lot()])));
  writeFileSync(join(root, "site", "coa", "powder-TEST-0001.pdf"), PDF);
  assert.deepEqual(checkRegister({ root, today }).errors, []);

  writeFileSync(join(root, "site", "coa", "stray.pdf"), PDF);
  assert.match(checkRegister({ root, today }).errors.join(), /stray.pdf is not recorded/);

  writeFileSync(join(root, "site", "coa", "stray.pdf"), "");
  writeFileSync(join(root, "site", "coa", "powder-TEST-0001.pdf"), Buffer.concat([PDF, Buffer.from(" ")]));
  assert.match(checkRegister({ root, today }).errors.join(), /hashes to/);
});
