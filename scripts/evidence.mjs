import { ok } from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const classes = {
  solution: ["lab", "Laboratory", "Solution spectroscopy"],
  cells: ["lab", "Laboratory", "Cultured cells"],
  resurfacing: ["human", "Human", "After laser resurfacing"]
};
const escape = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function studies(records) {
  ok(Array.isArray(records) && records.length, "Missing references");
  const identifiers = new Set();
  return records.map(record => {
    for (const field of ["anchor", "setting", "question", "source", "design", "result", "limit"]) {
      const value = record[field];
      ok(typeof value === "string" && value.trim() && !/[{}]/.test(value), "Missing " + field);
    }
    const { anchor, setting, doi, pmid } = record;
    ok((doi === undefined) !== (pmid === undefined), "Choose one reference identifier");
    const url = doi !== undefined ? `https://doi.org/${doi}` : `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
    ok(/^[a-z]+(-[a-z]+)*$/.test(anchor) && (doi === undefined ? typeof pmid === "string" && /^\d+$/.test(pmid) : typeof doi === "string" && /^10\.\d{4,9}\/[a-z0-9._()/-]+$/i.test(doi)), "Invalid reference");
    for (const id of [anchor, url.toLowerCase()]) {
      ok(!identifiers.has(id), "Duplicate reference");
      identifiers.add(id);
    }
    ok(Object.hasOwn(classes, setting), "Unknown measurement setting");
    const [kind, label, context] = classes[setting];
    return `    <section class="study" id="${anchor}" data-class="${kind}" data-setting="${setting}" aria-labelledby="${anchor}-title">
      <p class="evidence-tag" data-class="${kind}">${label} · ${context}</p>
      <h2 id="${anchor}-title">${escape(record.question)}</h2>
      <p>${escape(record.design)}</p>
      <p>${escape(record.result)}</p>
      <p class="study-limit">${escape(record.limit)}</p>
      <a class="source" href="${url}">${escape(record.source)} ↗</a>
    </section>`;
  }).join("\n");
}

export function render(page, records) {
  const block = /<!-- studies -->[\s\S]*?<!-- end studies -->/g;
  ok(page.match(block)?.length === 1, "Expected a single studies block");
  return page.replace(block, () => "<!-- studies -->\n" + studies(records) + "\n    <!-- end studies -->");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = "site/science.html";
  const page = readFileSync(path, "utf8");
  const next = render(page, JSON.parse(readFileSync("docs/studies.json", "utf8")));
  if (process.argv.includes("--write")) writeFileSync(path, next);
  else ok(next === page, "Stale study notes. Run node scripts/evidence.mjs --write");
}
