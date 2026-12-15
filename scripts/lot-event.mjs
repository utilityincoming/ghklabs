// Offline by default. The only write is an explicit, digest-pinned publish.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { validateRegister } from "../site/lots.js";
import { project, scan, verifyPDF } from "./register.mjs";
import { slots } from "./render-register.mjs";

const origin = "https://ghklabs.com";
const digest = value => createHash("sha256").update(value).digest("hex");
class ReviewError extends Error {}
function check(value, message) {
  if (!value) throw new ReviewError(message);
}

export function prepare(register, product, code) {
  const { lots, errors } = validateRegister(register);
  check(!errors.length, "Invalid register. Run node scripts/lots.mjs.");
  const row = lots.find(r => r.product === product && r.lotCode === code);
  check(row, "No exact product and lot match. Nothing to announce.");
  const state = project(lots);
  const ledger = slots(state).quality.ledger;
  scan(ledger);
  const { lotCode, status, releasedOn, coa } = row;
  const type = "lot." + status;
  const data = { lotCode, product, status, releasedOn, coa: { url: origin + coa.path, sha256: coa.sha256 } };
  if (status === "recalled") data.recall = { on: row.recall.on, note: row.recall.note };
  const event = { id: [type, product, lotCode].join(":"), type, data };
  const review = { event, ledgerSHA256: digest(ledger) };
  return { ...review, reviewSHA256: digest(JSON.stringify(review)) };
}

async function get(path, limit, request) {
  const res = await request(origin + path, {
    method: "GET", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000)
  });
  check(res.status === 200 && res.body, "Public document unavailable. Check deployment before retrying.");
  const chunks = [];
  let total = 0;
  for await (const chunk of res.body) {
    total += chunk.length;
    check(total <= limit, "Public response exceeds review size limit.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function run(action, register, product, code, reviewed, token, request = fetch) {
  const plan = prepare(register, product, code);
  if (action === "preview") return plan;
  check(["verify", "publish"].includes(action), "Choose preview, verify or publish.");
  if (action === "publish") {
    check(reviewed === plan.reviewSHA256, "Review digest missing or changed. Preview again.");
    check(token?.trim(), "GHK_API_TOKEN is required for publish.");
  }
  const page = (await get("/quality", 8 << 20, request)).toString("utf8");
  const matches = [...page.matchAll(/<!-- register:ledger -->\n([\s\S]*?)\n<!-- end-register -->/g)];
  check(matches.length === 1 && digest(matches[0][1]) === plan.ledgerSHA256, "Published quality ledger differs from the reviewed ledger.");
  const { coa } = plan.event.data;
  const pdf = await get(new URL(coa.url).pathname, 64 << 20, request);
  check(digest(pdf) === coa.sha256, "Public certificate hash mismatch.");
  verifyPDF(pdf, coa.sha256);
  const live = JSON.parse((await get("/lots.json", 4 << 20, request)).toString("utf8"));
  check(isDeepStrictEqual(live, register), "Public register has changed or is unpublished.");
  if (action === "verify") return { ...plan, publicDocumentsVerified: true };

  const res = await request(origin + "/v1/events", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(30000),
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(plan.event)
  });
  check(res.status === 202, "Publish returned HTTP " + res.status + ". Reconcile delivery state before retrying.");
  const { delivery_ids: ids, drain } = await res.json();
  check(Array.isArray(ids) && ids.every(id => /^dlv_[a-f0-9]{64}$/.test(id)) &&
    ["attempted", "delivered", "failed", "pending"].every(k => Number.isSafeInteger(drain?.[k]) && drain[k] >= 0),
    "Unrecognized receipt. Check delivery state before retrying.");
  return { accepted: true, eventID: plan.event.id, deliveryIDs: ids,
    thisAttempt: { attempted: drain.attempted, delivered: drain.delivered, failed: drain.failed, pending: drain.pending } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [action, product, code, reviewed, ...rest] = process.argv.slice(2);
    check(["preview", "verify", "publish"].includes(action) && product && code && !rest.length &&
      (action === "publish" ? reviewed : !reviewed), "Usage: node scripts/lot-event.mjs preview|verify|publish PRODUCT LOT [REVIEW_SHA256]");
    // Never pass the publish credential to the local generator.
    const env = { ...process.env };
    delete env.GHK_API_TOKEN;
    check(spawnSync(process.execPath, ["scripts/lots.mjs"], { env, stdio: "ignore" }).status === 0,
      "Local register or page checks failed. Run node scripts/lots.mjs.");
    const register = JSON.parse(readFileSync("site/lots.json", "utf8"));
    const result = await run(action, register, product, code, reviewed, process.env.GHK_API_TOKEN);
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error instanceof ReviewError ? error.message : "Review failed. Check documents and delivery state before retrying.");
    process.exitCode = 1;
  }
}
