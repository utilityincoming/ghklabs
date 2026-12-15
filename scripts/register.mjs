import { createHash } from "node:crypto";
import { ok } from "node:assert/strict";

const banned = /\b(?:heal(?:s|ed|ing)?|repair\w*|recover\w*|revers\w*|collagen|dna|genes?|genetic\w*|inflamm\w*|wound\w*|hair growth|clinical(?:ly)? (?:proof|proven)|proven|doctor.recommended|biohack\w*|research use only|injectable\w*|subcutaneous\w*|reconstitut\w*|dos(?:e\w*|ing)|protocols?)\b/i;

export function scan(text) {
  const match = text.normalize("NFKC").replace(/\s+/g, " ").match(banned);
  ok(!match, "Review product language: " + match?.[0]);
}

function fact(value) {
  ok(typeof value === "string" && value.trim() && value === value.trim() &&
    !/[{}\p{Cc}\p{Cf}]|\b(?:pending|unknown|tbd|placeholder|sample)\b/iu.test(value), "Missing or unsafe fact");
  scan(value);
}

export function verifyPDF(bytes, digest) {
  ok(bytes.subarray(0, 5).toString() === "%PDF-", "Expected manufacturer PDF");
  ok(createHash("sha256").update(bytes).digest("hex") === digest, "Certificate hash mismatch");
}

// Input has already passed validateRegister and the append-only file check.
export function project(lots) {
  const events = [];
  for (const r of lots) {
    const { product, lotCode: lot, releasedOn, figures, label, coa, packs } = r;
    fact(lot);
    for (const value of [figures.identity?.method, figures.identity?.result,
      figures.appearance, figures.storage, figures.purity?.method,
      figures.purity?.value, figures.suppliedForm, ...Object.values(label ?? {})]) {
      if (value !== undefined) fact(value);
    }
    if (r.recall) ok(r.recall.on >= releasedOn, "Recall predates release");
    const release = { type: "release", product, lot, releasedOn, coa,
      documentSha256: coa.sha256, identityMethod: figures.identity?.method,
      identity: figures.identity?.result, appearance: figures.appearance,
      purity: figures.purity?.value, purityMethod: figures.purity?.method,
      storage: figures.storage, suppliedForm: figures.suppliedForm,
      representative: r.representative, recall: r.recall };
    if (product === "powder") {
      ok(packs && Object.keys(packs).length, "Document pack coverage");
      for (const [sku, weight] of Object.entries(packs)) {
        ok(weight === (sku === "R1" ? "1 g" : "5 g"), "Pack mismatch");
      }
      release.packs = packs;
    } else if (label) {
      release.label = { ...label, size: label.netContents };
    }
    events.push(release);
    if (r.status === "recalled") events.push({ type: "recall", lot, product, recalledOn: r.recall.on });
  }
  return replay(events.sort((a, b) => (a.releasedOn ?? a.recalledOn).localeCompare(b.releasedOn ?? b.recalledOn)
    || (a.type === b.type ? 0 : a.type === "release" ? -1 : 1)
    || (a.coa?.recordedOn ?? "").localeCompare(b.coa?.recordedOn ?? "")));
}

// Missing documentation may appear in the public history, never in the bag.
export function missingFacts(sku, r) {
  const fields = sku === "P1"
    ? { netContents: r.label?.size, percent: r.label?.percent, inci: r.label?.inci }
    : { suppliedForm: r.suppliedForm, purity: r.purity, purityMethod: r.purityMethod };
  return Object.entries({ identityMethod: r.identityMethod, ...fields })
    .filter(([, value]) => !value).map(([key]) => key);
}

export function bindings(current) {
  const result = {};
  for (const [sku, r] of Object.entries(current)) {
    if (missingFacts(sku, r).length) continue;
    result[sku] = { hash: r.documentSha256, size: r.label?.size ?? r.packs[sku] };
  }
  return result;
}

// Project validated records into history and the latest binding per pack.
// A recall never silently restores a previous batch.
export function replay(events) {
  const lots = new Map();
  const current = {};
  const latest = {};
  for (const event of events) {
    const { type, product, lot, releasedOn, packs } = event;
    const id = product + "-" + lot.toLowerCase();
    const prior = lots.get(id);
    if (type === "recall") {
      ok(prior && prior.lot === lot && !prior.recalledOn && event.recalledOn >= prior.releasedOn, "Invalid recall");
      prior.recalledOn = event.recalledOn;
      for (const sku of Object.keys(current)) if (current[sku] === prior) delete current[sku];
      continue;
    }
    ok(!prior, "Duplicate lot");
    const record = { ...event, id };
    lots.set(id, record);
    for (const sku of product === "serum" ? ["P1"] : Object.keys(packs)) {
      ok(!latest[sku] || latest[sku] <= releasedOn, "Older lot would replace current lot");
      latest[sku] = releasedOn;
      current[sku] = record;
    }
  }
  if (current.R1 && current.R2) {
    ok(current.R1.suppliedForm === current.R2.suppliedForm, "Both packs must identify the same supplied form");
  }
  return { history: [...lots.values()].reverse(), current };
}
