import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { actions, evidenceRequests, launchControls, productRows, pendingPolicies, snapshotVariants } from "../scripts/readiness/report.mjs";

function fixture() {
  const hash = "a".repeat(64);
  const item = { status: "confirmed", checkedOn: "1970-01-01", targetPrice: 10 };
  return {
    products: new Map([["P1", item]]), lots: { P1: { hash, size: "fixture" } },
    variants: { P1: { sku: "P1", id: "gid://shopify/ProductVariant/1", documentSha256: hash,
      size: "fixture", priceCents: 1000, currency: "USD", availableForSale: true,
      available: 1, asOfMs: 1, expiresMs: 3, processorApproved: true } }
  };
}

test("SKU checks distinguish absent, expired and valid snapshots", () => {
  const state = fixture();
  const [serum, powder] = productRows(state, 2);
  assert.deepEqual(serum.issues, []);
  assert.equal(serum.stock, "Passed");
  assert.equal(powder.stock, "Unknown");
  assert.equal(powder.processor, "Unknown");
  assert.equal(powder.lot, "Missing");
  assert.equal(powder.retail, "Pending");
  assert.equal(productRows(state, 3)[0].stock, "Blocked");
  state.variants.P1.processorApproved = false;
  state.variants.P1.priceCents++;
  const [changed] = productRows(state, 2);
  assert.equal(changed.mapping, "Blocked");
  assert.equal(changed.processor, "Blocked");
  assert.equal(changed.stock, "Passed");
  delete state.lots.P1;
  assert.equal(productRows(state, 2)[0].lot, "Missing");
});

test("unresolved policy text or absent article requires manual review", () => {
  const article = text => '<article class="policy-body">' + text + '</article>';
  assert.deepEqual(pendingPolicies(() => article("Reviewed copy")), []);
  const files = pendingPolicies(path => {
    if (path.endsWith("/returns.html")) return "";
    if (path.endsWith("/shipping.html")) return article("Pending review");
    if (path.endsWith("/terms.html")) return article("{seller}");
    return article("Reviewed copy");
  });
  assert.deepEqual(files, ["shipping", "returns", "terms"]);
});

test("only recognized SKU snapshots are accepted", () => {
  for (const variants of [null, [], { P1: false }, { "ahk-cu": {} }, { R1: [] }]) {
    assert.throws(() => snapshotVariants({ variants }), /Invalid variants/);
  }
});

test("dashboard omits private inputs and malformed snapshot errors do not echo their contents", t => {
  const dir = mkdtempSync(join(tmpdir(), "readiness-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "snapshot.json");
  const secret = "PRIVATE-MARKER";
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const run = (...args) => spawnSync(process.execPath, ["scripts/readiness/report.mjs", ...args, file], { encoding: "utf8", env });
  writeFileSync(file, JSON.stringify({ variants: { P1: { id: secret } }, request: { email: secret } }));
  const html = run();
  assert.equal(html.status, 0, html.stderr);
  assert.match(html.stdout, /default-src 'none'/);
  assert.doesNotMatch(html.stdout, /PRIVATE-MARKER|<script|<form|https?:/);
  assert.match(html.stdout, /Documents to collect/);
  const json = run("--json");
  assert.equal(json.status, 0, json.stderr);
  assert.equal(JSON.parse(json.stdout).eligible, 0);
  assert.doesNotMatch(json.stdout, /PRIVATE-MARKER/);
  writeFileSync(file, secret);
  const bad = run();
  assert.equal(bad.status, 1);
  assert.equal(bad.stdout, "");
  assert.doesNotMatch(bad.stderr, /PRIVATE-MARKER/);
});

test("activation checklist holds alerts on global failures without delaying recalls", () => {
  const row = { status: "released", notification: "manual release review required", issues: [] };
  assert.equal(actions(row, false, 0).notification, row.notification);
  assert.equal(actions(row, true, 0).notification, "hold");
  assert.equal(actions(row, false, 1).notification, "hold");
  const recall = actions({ ...row, status: "recalled", notification: "recall review required" }, true, 1);
  assert.equal(recall.notification, "recall review required");
  assert.match(recall.tasks[0], /fulfillment stop/);
  assert.match(actions({ ...row, missing: ["identityMethod"] }, false, 0).tasks[0], /identityMethod/);
});

test("store policies pass claims checks and link to existing support destinations", async () => {
  const { scan } = await import("../scripts/register.mjs");
  const { readFileSync } = await import("node:fs");
  const read = path => readFileSync(path, "utf8");
  const support = read("site/support.html");
  for (const name of ["shipping", "returns", "privacy", "terms", "cosmetic-disclaimer", "raw-material-notice"]) {
    const html = read("site/legal/" + name + ".html");
    scan(html);
    for (const [, id] of html.matchAll(/href="\/support#([^"]+)"/g))
      assert.ok(support.includes('id="' + id + '"'));
  }
});

test("launch controls distinguish missing SKU evidence from independent approvals", () => {
  const good = { sku: "P1", lot: "Bound", retail: "Reviewed", stock: "Passed", mapping: "Passed", processor: "Passed" };
  const input = { mode: "preview", failed: false, sellerSet: false, pending: ["terms"],
    rows: [good, { ...good, sku: "R1", stock: "Unknown", processor: "Blocked" }] };
  const statuses = data => Object.fromEntries(launchControls(data).map(c => [c.name, c.status]));
  const preview = statuses(input);
  assert.equal(preview["Seller identity"], "Missing");
  assert.equal(preview.Fulfillment, "R1");
  assert.equal(preview["Payment setup"], "R1");
  assert.equal(preview["Checkout authorization"], "Closed in preview");
  const live = statuses({ ...input, sellerSet: true, rows: [good], pending: [], mode: "live" });
  assert.equal(live["Checkout authorization"], "Manual approval required");
  assert.equal(live.Fulfillment, "Test dispatch and recall");
});

test("document requests distinguish label facts, individual pack coverage and recall", () => {
  const row = { status: "awaiting release", issues: ["price unconfirmed", "no Shopify snapshot"] };
  const requests = sku => evidenceRequests({ ...row, sku });
  const serum = requests("P1");
  assert.deepEqual(serum[1].fields, ["net contents", "Copper Tripeptide-1 concentration", "full INCI list"]);
  assert.match(serum[0].fields.join(), /identity test method/);
  assert.equal(serum[2].source, "Private pricing review");
  assert.ok(serum[3].fields.includes("processor approval"));
  for (const [sku, pack, other] of [["R1", "1 g", "5 g"], ["R2", "5 g", "1 g"]]) {
    const [coa] = requests(sku);
    assert.ok(coa.fields.includes(pack + " pack coverage"));
    assert.ok(!coa.fields.includes(other + " pack coverage"));
    assert.ok(coa.fields.includes("purity test method"));
    assert.ok(!JSON.stringify(requests(sku)).includes("INCI"));
  }
  assert.deepEqual(evidenceRequests({ ...row, sku: "P1", status: "recalled" }), []);
  assert.deepEqual(evidenceRequests({ sku: "R1", status: "released", missing: ["purity"], issues: [] }),
    [{ source: "Manufacturer certificate", fields: ["purity result"] }]);
});
