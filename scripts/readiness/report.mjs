// Local review only. Never copy private snapshot fields or child output into reports.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { blockers, checkoutState, skus } from "../checkout.mjs";
import { materials } from "../../site/material-catalog.js";
import { report as activation } from "../activation.mjs";
import { missingFacts } from "../register.mjs";
import { storefrontMode } from "../retail.mjs";
import { render } from "./view.mjs";

const read = path => readFileSync(path, "utf8");
const labels = { P1: "Serum", R1: "Powder · 1 g", R2: "Powder · 5 g" };
const checks = [
  ["Seller disclosures", "scripts/seller.mjs"],
  ["Register, certificates and generated pages", "scripts/lots.mjs"],
  ["Research citations and evidence labels", "scripts/evidence.mjs"],
  ["Offline checkout, payment and dispatch tests", "--test", "tests/checkout.test.mjs"]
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

// Request only missing evidence. A 1 g powder certificate cannot establish
// coverage for the 5 g pack. Never include document contents or private terms.
const facts = {
  identityMethod: "identity test method",
  netContents: "net contents",
  percent: "Copper Tripeptide-1 concentration",
  inci: "full INCI list",
  suppliedForm: "supplied form",
  purity: "purity result",
  purityMethod: "purity test method"
};

export function evidenceRequests(row) {
  if (row.status === "recalled") return [];
  const first = row.status === "awaiting release";
  const missing = first ? missingFacts(row.sku, {}) : row.missing ?? [];
  const certificate = first ? ["lot code", "release date", "original PDF and publication permission"] : [];
  if (first && row.sku !== "P1") certificate.push(row.sku === "R1" ? "1 g pack coverage" : "5 g pack coverage");
  const label = [];
  for (const field of missing) {
    if (!Object.hasOwn(facts, field)) throw Error("Unknown document field");
    const target = ["netContents", "percent", "inci"].includes(field) ? label : certificate;
    target.push(facts[field]);
  }
  const requests = [];
  if (certificate.length) requests.push({ source: "Manufacturer certificate", fields: certificate });
  if (label.length) requests.push({ source: "Approved serum label or formula sheet", fields: label });
  if (row.issues.includes("price unconfirmed"))
    requests.push({ source: "Private pricing review", fields: ["verified cost", "approved retail price", "review date"] });
  if (row.issues.includes("no Shopify snapshot"))
    requests.push({ source: "Shopify and payment provider", fields: ["variant and lot match", "current stock", "processor approval"] });
  return requests;
}

export function actions(row, failed, pending) {
  const tasks = [];
  if (row.status === "recalled") tasks.push("Keep this lot off sale. Review the recall and fulfillment stop immediately.");
  if (failed) tasks.push("Resolve failed repository checks and rerun the rehearsal.");
  if (row.status === "awaiting release") tasks.push("Verify the manufacturer PDF and register the lot for this SKU.");
  if (row.missing?.length) tasks.push("Check the certificate and approved label for " + row.missing.join(", ") + ".");
  if (row.issues.includes("price unconfirmed")) tasks.push("Review costs and confirm the retail price.");
  if (row.issues.includes("no Shopify snapshot")) tasks.push("Supply a fresh private Shopify variant snapshot.");
  else if (row.issues.some(issue => !["price unconfirmed", "no eligible lot"].includes(issue)))
    tasks.push("Resolve the checkout blockers below and refresh the snapshot.");
  if (pending) tasks.push("Resolve flagged policies before launch.");
  return {
    ...row,
    evidence: evidenceRequests(row),
    notification: row.status !== "recalled" && (failed || pending) ? "hold" : row.notification,
    tasks: tasks.length ? tasks : ["Verify publication, subscriber consent and commercial approval privately."]
  };
}

// A technical rehearsal can pass while launch still requires human authorization.
export function launchControls({ mode, failed, sellerSet, pending, rows }) {
  const affected = predicate => rows.filter(predicate).map(row => row.sku).join(", ");
  return [
    ["Repository checks", failed ? "Failed" : "Passed"],
    ["Seller identity", !sellerSet ? "Missing" : failed ? "Recheck" : "Verify registration"],
    ["Policy review", pending.length ? pending.length + " flagged" : "Confirm approval"],
    ["Lot documentation", affected(r => r.lot !== "Bound") || "Verify publication"],
    ["Retail approval", affected(r => r.retail !== "Reviewed") || "Confirm margins"],
    ["Fulfillment", affected(r => r.stock !== "Passed") || "Test dispatch and recall"],
    ["Payment setup", affected(r => r.mapping !== "Passed" || r.processor !== "Passed") || "Test sandbox"],
    ["Checkout authorization", mode === "preview" ? "Closed in preview" : "Manual approval required"]
  ].map(([name, status]) => ({ name, status }));
}

export function report(snapshot) {
  const results = checks.map(([name, ...args]) => ({
    name, command: "node " + args.join(" "),
    passed: spawnSync(process.execPath, args, { stdio: "ignore", timeout: 30000 }).status === 0
  }));
  const state = checkoutState(snapshot === undefined ? {} : snapshotVariants(snapshot));
  const mode = storefrontMode(read("site/config.js"));
  const now = Date.now();
  const rows = productRows(state, now);
  const register = JSON.parse(read("site/lots.json"));
  const { lots } = register;
  const pending = pendingPolicies(read);
  const failed = results.some(r => !r.passed);
  const seller = JSON.parse(read("config/seller.json"));
  const sellerSet = Boolean(seller?.legalName && seller?.publicAddress);
  const controls = launchControls({ mode, failed, sellerSet, pending, rows });
  const checklist = activation(register, state, now).map(row => {
    const item = actions(row, failed, pending.length);
    if (row.status !== "recalled" && (!sellerSet || mode === "preview")) item.notification = "hold";
    return item;
  });
  return {
    asOf: new Date(now).toISOString(), mode, results, rows,
    eligible: results.every(r => r.passed) ? rows.filter(row => !row.issues.length).length : 0,
    pending, controls, checklist, recorded: lots.length,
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
