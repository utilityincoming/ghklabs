// Local review only. Never copy private snapshot fields or child output into reports.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { blockers, checkoutState, skus } from "../checkout.mjs";
import { materials } from "../../site/material-catalog.js";
import { render } from "./view.mjs";

const read = path => readFileSync(path, "utf8");
const labels = { P1: "Serum", R1: "Powder · 1 g", R2: "Powder · 5 g" };
const checks = [
  ["Register, certificates and generated pages", "scripts/lots.mjs"],
  ["Research citations and evidence labels", "scripts/evidence.mjs"],
  ["Offline checkout and order tests", "--test", "tests/checkout.test.mjs"]
];

export function productRows(state, now) {
  return skus.map(sku => {
    const issues = blockers(sku, state, 1, now);
    const missing = issues.includes("no Shopify snapshot");
    const status = (...reasons) => missing ? "Unknown" : reasons.some(r => issues.includes(r)) ? "Blocked" : "Passed";
    return {
      sku, name: labels[sku], issues,
      lot: issues.includes("no eligible lot") ? "Missing" : "Bound",
      retail: issues.includes("price unconfirmed") ? "Pending" : "Reviewed",
      mapping: status("invalid or duplicate variant mapping", "lot or size changed", "retail mismatch"),
      stock: status("insufficient stock", "stock snapshot out of date"),
      processor: status("processor approval missing")
    };
  });
}

export function snapshotVariants(snapshot) {
  const variants = snapshot?.variants;
  if (!variants || typeof variants !== "object" || Array.isArray(variants) ||
      Object.entries(variants).some(([key, v]) => !skus.includes(key) || !v || typeof v !== "object" || Array.isArray(v)))
    throw Error("Invalid variants");
  return variants;
}

export function pendingPolicies(readPage) {
  return ["shipping", "returns", "privacy", "terms", "cosmetic-disclaimer", "raw-material-notice"].filter(name => {
    const body = readPage("site/legal/" + name + ".html").match(/<article class="policy-body">([\s\S]*?)<\/article>/)?.[1];
    return !body?.trim() || /\bpending\b|\[Contact\]|\{[^}]+\}/i.test(body);
  });
}

export function report(snapshot) {
  const results = checks.map(([name, ...args]) => ({
    name, command: "node " + args.join(" "),
    passed: spawnSync(process.execPath, args, { stdio: "ignore", timeout: 30000 }).status === 0
  }));
  const state = checkoutState(snapshot === undefined ? {} : snapshotVariants(snapshot));
  const mode = read("site/config.js").match(/window\.storefront\s*=\s*Object\.freeze\(\{\s*mode:\s*"(preview|live)"/)?.[1];
  if (!mode) throw Error("Unrecognized storefront mode");
  const now = Date.now();
  const rows = productRows(state, now);
  const lots = JSON.parse(read("site/lots.json")).lots;
  return {
    asOf: new Date(now).toISOString(), mode, results, rows,
    eligible: results.every(r => r.passed) ? rows.filter(row => !row.issues.length).length : 0,
    pending: pendingPolicies(read), recorded: lots.length,
    recalled: lots.filter(lot => lot.status === "recalled").length,
    interests: materials.map(m => ({ name: m.name, method: m.capture ? "Web form" : "Email draft" }))
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    const json = args[0] === "--json";
    if (json) args.shift();
    if (args.length > 1 || args[0]?.startsWith("-")) throw Error("Invalid arguments");
    const result = report(args.length ? JSON.parse(read(args[0])) : undefined);
    process.stdout.write(json ? JSON.stringify(result, null, 2) + "\n" : render(result));
    if (result.results.some(r => !r.passed)) process.exitCode = 1;
  } catch {
    console.error("Dashboard unavailable. Check the private snapshot, register, catalog and configuration. Run node scripts/lots.mjs and node scripts/checkout.mjs separately.");
    process.exitCode = 1;
  }
}
