import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { prepare, run } from "../scripts/lot-event.mjs";
import { project } from "../scripts/register.mjs";
import { slots } from "../scripts/render-register.mjs";
import { report } from "../scripts/activation.mjs";
import { checkoutState } from "../scripts/checkout.mjs";
import { spawnSync } from "node:child_process";

// Synthetic records stay in memory. No test makes a network request.
const bytes = Buffer.from("%PDF-1.4\nfixture\n%%EOF");
const lot = {
  product: "powder", lotCode: "TEST-0001", status: "released", releasedOn: "1970-01-01",
  source: "supplier", representative: true, packs: { R1: "1 g" },
  figures: { storage: "test-only-marker" },
  coa: { path: "/coa/fixture.pdf", recordedOn: "1970-01-01", sha256: createHash("sha256").update(bytes).digest("hex") }
};
const register = { schema: 1, lots: [lot] };
const recalled = { schema: 1, lots: [{ ...lot, status: "recalled", recall: { on: "1970-01-02", note: "Fixture recall." } }] };
const review = prepare(register, lot.product, lot.lotCode);

function mock(data, overrides = {}) {
  const ledger = slots(project(data.lots)).quality.ledger;
  const sources = {
    "/quality": "<!-- register:ledger -->\n" + ledger + "\n<!-- end-register -->",
    "/lots.json": JSON.stringify(data),
    [lot.coa.path]: bytes,
    ...overrides
  };
  const posts = [];
  const request = async (url, options) => {
    const { origin, pathname } = new URL(url);
    assert.equal(origin, "https://ghklabs.com");
    assert.equal(options.redirect, "error");
    if (options.method === "POST") {
      assert.equal(pathname, "/v1/events");
      assert.equal(options.headers.Authorization, "Bearer mock");
      posts.push(JSON.parse(options.body));
      return Response.json({ delivery_ids: [], drain: { attempted: 0, delivered: 0, pending: 0, failed: 0 } }, { status: 202 });
    }
    assert.equal(options.method, "GET");
    assert.equal(options.headers, undefined);
    assert.ok(Object.hasOwn(sources, pathname));
    return new Response(sources[pathname]);
  };
  return { request, posts };
}

test("preview stays offline and emits only the public event contract", async () => {
  const result = await run("preview", register, lot.product, lot.lotCode, null, null, () => assert.fail("network"));
  assert.deepEqual(result, review);
  assert.equal(result.event.id, "lot.released:powder:" + lot.lotCode);
  assert.deepEqual(Object.keys(result.event.data), ["lotCode", "product", "status", "releasedOn", "coa"]);
  assert.doesNotMatch(JSON.stringify(result), /test-only-marker|figures|packs/);
  assert.throws(() => prepare({ schema: 1, lots: [] }, lot.product, lot.lotCode), /No exact/);
  assert.throws(() => prepare(register, "serum", lot.lotCode), /No exact/);
});

test("read-only verification never posts and publication requires the exact reviewed digest", async () => {
  const { request, posts } = mock(register);
  const call = (action, hash, token) => run(action, register, lot.product, lot.lotCode, hash, token, request);
  assert.equal((await call("verify")).publicDocumentsVerified, true);
  await assert.rejects(call("publish", "wrong", "mock"), /digest/);
  await assert.rejects(call("publish", review.reviewSHA256), /TOKEN/);
  assert.equal(posts.length, 0);
  const receipt = await call("publish", review.reviewSHA256, "mock");
  assert.deepEqual(posts, [review.event]);
  assert.equal(receipt.accepted, true);
  assert.deepEqual(receipt.deliveryIDs, []);
});

test("stale ledger, changed bytes, missing release or published recall block sends", async () => {
  for (const changes of [{ "/quality": "old" }, { [lot.coa.path]: "changed" },
    { "/lots.json": '{"schema":1,"lots":[]}' }, { "/lots.json": JSON.stringify(recalled) }]) {
    const { request, posts } = mock(register, changes);
    await assert.rejects(run("publish", register, lot.product, lot.lotCode, review.reviewSHA256, "mock", request), /ledger|hash|register/);
    assert.equal(posts.length, 0);
  }
});

test("recall publication requires fresh review and preserves the public note", async () => {
  const { request, posts } = mock(recalled);
  const send = hash => run("publish", recalled, lot.product, lot.lotCode, hash, "mock", request);
  await assert.rejects(send(review.reviewSHA256), /digest/);
  await send(prepare(recalled, lot.product, lot.lotCode).reviewSHA256);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].type, "lot.recalled");
  assert.deepEqual(posts[0].data.recall, recalled.lots[0].recall);
});


test("activation separates published evidence, pack eligibility and recall review", () => {
  const state = { ...checkoutState(), lots: {} };
  const [serum, small, bulk] = report(register, state);
  assert.equal(serum.status, "awaiting release");
  assert.equal(bulk.status, "awaiting release");
  assert.equal(small.reviewSHA256, review.reviewSHA256);
  assert.equal(small.record, "/quality#powder-test-0001");
  assert.deepEqual(small.missing, ["identityMethod", "suppliedForm", "purity", "purityMethod"]);
  assert.equal(small.notification, "hold");
  const recall = report(recalled, state)[1];
  assert.equal(recall.notification, "recall review required");
  assert.notEqual(recall.reviewSHA256, small.reviewSHA256);
});


test("activation CLI rejects writes and emits an offline report without a snapshot", () => {
  const runCLI = (...args) => spawnSync(process.execPath, ["scripts/activation.mjs", ...args], { encoding: "utf8" });
  const rejected = runCLI("--write");
  assert.match(rejected.stderr, /Usage:/);
  assert.notEqual(rejected.status, 0);
  const result = runCLI();
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout);
  assert.equal(data.offline, true);
  assert.equal(data.rows.length, 3);
  assert.ok(data.rows.every(row => row.issues.includes("no Shopify snapshot")));
});
