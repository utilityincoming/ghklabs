import { createHash } from "node:crypto";
import { deepStrictEqual, ok } from "node:assert/strict";

const banned = /\b(?:heal(?:s|ed|ing)?|repair\w*|recover\w*|revers\w*|collagen|dna|genes?|genetic\w*|inflamm\w*|wound\w*|hair growth|clinical(?:ly)? (?:proof|proven)|proven|doctor.recommended|biohack\w*|research use only|injectable\w*|subcutaneous\w*|reconstitut\w*|dos(?:e\w*|ing)|protocols?)\b/i;

export function scan(text) {
  const match = text.normalize("NFKC").replace(/\s+/g, " ").match(banned);
  ok(!match, "Review product language: " + match?.[0]);
}

function fields(value, required, optional = []) {
  ok(value && typeof value === "object" && !Array.isArray(value), "Expected record");
  for (const key of required) ok(Object.hasOwn(value, key), "Missing " + key);
  for (const key of Object.keys(value)) ok([...required, ...optional].includes(key), "Unexpected " + key);
}

function fact(value) {
  ok(typeof value === "string" && value.trim() && value === value.trim() &&
    !/[{}\p{Cc}\p{Cf}]|\b(?:pending|unknown|tbd|placeholder|sample)\b/iu.test(value), "Missing or unsafe fact");
  scan(value);
}

function date(value) {
  fact(value);
  ok(/^\d{4}-\d\d-\d\d$/.test(value) && new Date(value).toISOString().slice(0, 10) === value &&
    value <= new Date().toISOString().slice(0, 10), "Invalid or future date");
}

function percent(value) {
  fact(value);
  const match = /^(?:[<>]=?|[≥≤])?\s*(\d+(?:\.\d+)?)\s*%$/.exec(value);
  ok(match && Number(match[1]) <= 100, "Check percentage against source");
}

export function verifyPDF(bytes, digest) {
  ok(bytes.subarray(0, 5).toString() === "%PDF-", "Expected manufacturer PDF");
  ok(createHash("sha256").update(bytes).digest("hex") === digest, "Certificate hash mismatch");
}

export function register(events, readPDF, previous = []) {
  ok(Array.isArray(events) && Array.isArray(previous), "Expected event list");
  deepStrictEqual(events.slice(0, previous.length), previous, "Published history changed");
  const documents = new Set();
  const common = ["type", "product", "lot"];
  for (const event of events) {
    const { type, product, lot, releasedOn, documentSha256, label, packs } = event;
    const serum = product === "serum";
    ok(serum || product === "powder", "Unknown product");
    fact(lot);
    ok(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(lot), "Unsupported lot format");
    if (type === "recall") {
      fields(event, [...common, "recalledOn"]);
      date(event.recalledOn);
      continue;
    }
    ok(type === "release" && event.source === "supplier", "Invalid release");
    fields(event, [...common, "source", "releasedOn", "identityMethod", "documentSha256",
      ...(serum ? ["label"] : ["suppliedForm", "purity", "purityMethod", "packs"])], serum ? [] : ["storage"]);
    date(releasedOn);
    fact(event.identityMethod);
    if (serum) {
      fields(label, ["percent", "size", "inci"]);
      percent(label.percent);
      fact(label.size);
      ok(/^\d+(?:\.\d+)? mL$/.test(label.size) && parseFloat(label.size) > 0, "Check serum net contents");
      fact(label.inci);
      ok(/\bCopper Tripeptide-1\b/i.test(label.inci), "Check label identity");
    } else {
      fact(event.suppliedForm);
      fields(packs, [], ["R1", "R2"]);
      ok(Object.keys(packs).length, "Missing packs");
      for (const sku of Object.keys(packs)) ok(packs[sku] === (sku === "R1" ? "1 g" : "5 g"), "Pack mismatch");
      percent(event.purity);
      fact(event.purityMethod);
      if ("storage" in event) fact(event.storage);
    }
    ok(typeof documentSha256 === "string" && /^[a-f0-9]{64}$/.test(documentSha256) &&
      !documents.has(documentSha256), "Missing or reused certificate hash");
    verifyPDF(readPDF(documentSha256), documentSha256);
    documents.add(documentSha256);
  }
  return { ...replay(events), documents };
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
