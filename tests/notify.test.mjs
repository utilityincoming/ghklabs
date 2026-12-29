import { materials } from "../site/material-catalog.js";
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import notify from "../api/notify.js";

const originalFetch = globalThis.fetch;
const originalKey = process.env.RESEND_API_KEY;
const receipt = { id: "test-contact", object: "contact" };
const fields = { email: "person+lot@example.com", sku: "R2", source: "pdp-powder" };
const endpoint = "https://ghklabs.com/api/notify";
let calls;

function provider(...responses) {
  globalThis.fetch = async (url, options) => {
    assert.equal(options.headers.Authorization, "Bearer mock-key");
    calls.push([options.method, url, JSON.parse(options.body)]);
    const [status, body] = responses.shift();
    return Response.json(body ?? {}, { status });
  };
}

function submit(data, json, referer) {
  const headers = json ? { "content-type": "application/json" } : {};
  if (referer) headers.referer = referer;
  return notify(new Request(endpoint, {
    method: "POST", headers, body: json ? JSON.stringify(data) : new URLSearchParams(data)
  }));
}

beforeEach(() => {
  calls = [];
  process.env.RESEND_API_KEY = "mock-key";
  provider();
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = originalKey;
});

test("JSON powder signup creates a new contact after a missing-contact response", async () => {
  provider([404], [201, receipt]);
  const response = await submit(fields, true);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  const properties = { ghk_notify_r2_source: "pdp-powder" };
  assert.deepEqual(calls, [
    ["PATCH", "https://api.resend.com/contacts/person%2Blot%40example.com", { properties }],
    ["POST", "https://api.resend.com/contacts", { email: fields.email, properties }]
  ]);
});

test("native home signup updates only the selected SKU and redirects on receipt", async () => {
  provider([200, receipt]);
  const response = await submit({ ...fields, sku: "P1", source: "pdp-serum" }, false,
    "https://ghklabs.com/shop/serum?source=home");
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "https://ghklabs.com/thank-you");
  assert.deepEqual(calls[0][2], { properties: { ghk_notify_p1_source: "home" } });
  assert.equal(calls.length, 1);
});

test("concurrent creation retries the partial update", async () => {
  provider([404], [409], [200, receipt]);
  assert.equal((await submit(fields, true)).status, 200);
  assert.deepEqual(calls.map(([method]) => method), ["PATCH", "POST", "PATCH"]);
});

test("failed persistence never confirms a signup in either flow", async () => {
  provider([429], [403], [200, {}]);
  assert.equal((await submit(fields, true)).status, 503);
  const response = await submit(fields, false);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "https://ghklabs.com/thank-you?error=1");
  assert.equal((await submit(fields, true)).status, 503);
});

test("invalid signups and missing configuration make no provider requests", async () => {
  assert.equal((await submit({ ...fields, email: "bad" }, true)).status, 422);
  delete process.env.RESEND_API_KEY;
  assert.equal((await submit(fields, true)).status, 503);
  assert.equal(calls.length, 0);
});

test("a create-time property rejection is logged safely and never retried as a duplicate", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  provider([404], [422, { message: "Unknown contact property for " + fields.email }]);
  const response = await submit(fields, true);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { ok: false });
  assert.deepEqual(calls.map(([method]) => method), ["PATCH", "POST"]);
  assert.deepEqual(log.mock.calls[0].arguments, ["notify.contact_write_failed", "create HTTP 422 contact_property"]);
});

test("material alerts are opt-in per identity and never write pack properties", async t => {
  const data = { email: fields.email, source: "material", material: materials[0].id };
  for (const m of materials) {
    const prior = m.capture;
    t.after(() => { m.capture = prior; });
    m.capture = false;
    assert.equal((await submit({ ...data, material: m.id }, true)).status, 422);
    m.capture = true;
  }
  for (const override of [{ sku: "R1" }, { material: "unknown" }, { source: "pdp-powder" }]) {
    assert.equal((await submit({ ...data, ...override }, true)).status, 422);
  }
  assert.equal(calls.length, 0);
  for (const m of materials) {
    provider([200, receipt], [200, receipt]);
    const request = { ...data, material: m.id };
    assert.equal((await submit(request, true)).status, 200);
    const native = await submit(request, false);
    assert.equal(native.status, 303);
    assert.equal(native.headers.get("location"), "https://ghklabs.com/thank-you");
    for (const [, , body] of calls.slice(-2)) {
      assert.deepEqual(body, { properties: { ["ghk_notify_" + m.id.replaceAll("-", "_") + "_source"]: "material" } });
    }
  }
});

test("a returning contact keeps separate serum and powder requests without resubscribing", async () => {
  provider(...Array(4).fill([200, receipt]));
  for (const sku of ["P1", "R1", "R2", "R1"]) {
    const response = await submit({ ...fields, sku, source: "home" }, true);
    assert.equal(response.status, 200);
    const [method, , payload] = calls.at(-1);
    assert.equal(method, "PATCH");
    assert.deepEqual(payload, { properties: { [`ghk_notify_${sku.toLowerCase()}_source`]: "home" } });
  }
  assert.equal(calls.length, 4);
});

test("a duplicate reported as a validation conflict retries only the requested property", async () => {
  provider([404], [422, { message: "Contact already exists" }], [200, receipt]);
  assert.equal((await submit(fields, true)).status, 200);
  assert.deepEqual(calls.map(([method]) => method), ["PATCH", "POST", "PATCH"]);
  assert.deepEqual(calls[2], calls[0]);
});
