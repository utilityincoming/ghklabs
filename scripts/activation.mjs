// Local read-only report. Never invoke the networked event or signup checks.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { ok } from "node:assert/strict";
import { blockers, checkoutState, skus } from "./checkout.mjs";
import { prepare } from "./lot-event.mjs";
import { missingFacts, project } from "./register.mjs";

export function report(register, state, now = Date.now()) {
  const { current, history } = project(register.lots);
  const reviews = new Map();
  return skus.map(sku => {
    const row = current[sku];
    const latest = row ?? history.find(r => sku === "P1" ? r.product === "serum" : r.packs?.[sku]);
    const issues = blockers(sku, state, 1, now);
    if (!latest) return { sku, status: "awaiting release", issues, notification: "hold" };
    if (!reviews.has(latest.id)) reviews.set(latest.id, prepare(register, latest.product, latest.lot));
    const { event, reviewSHA256 } = reviews.get(latest.id);
    const missing = row ? missingFacts(sku, row) : [];
    return { sku, status: event.data.status, record: "/quality#" + latest.id,
      event: event.id, reviewSHA256, missing, issues,
      notification: !row ? "recall review required" :
        issues.length || missing.length ? "hold" : "manual release review required" };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, ...extra] = process.argv.slice(2);
  ok(!extra.length && !file?.startsWith("-"), "Usage: node scripts/activation.mjs [snapshot.json]");
  const read = path => JSON.parse(readFileSync(path, "utf8"));
  const snapshot = file ? read(file) : { variants: {} };
  ok(snapshot?.variants && typeof snapshot.variants === "object" && !Array.isArray(snapshot.variants),
    "Expected a variants object");
  for (const script of ["lots", "evidence"]) {
    execFileSync(process.execPath, ["scripts/" + script + ".mjs"], { stdio: ["ignore", "ignore", "inherit"] });
  }
  const rows = report(read("site/lots.json"), checkoutState(snapshot.variants));
  console.log(JSON.stringify({ offline: true, localChecks: "passed",
    deployment: "unchecked", subscriberConsent: "unchecked", rows }, null, 2));
}
