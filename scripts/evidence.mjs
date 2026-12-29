import { ok } from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const classes = {
  solution: ["lab", "Laboratory", "Solution spectroscopy"],
  binding: ["lab", "Laboratory", "Copper coordination"],
  formulation: ["lab", "Laboratory", "Formulation stability"],
  tissue: ["tissue", "Isolated tissue", "Human skin samples"],
  cells: ["lab", "Laboratory", "Cultured cells"],
  resurfacing: ["human", "Human", "After laser resurfacing"]
};
const escape = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function studies(records) {
  ok(Array.isArray(records) && records.length, "Missing references");
  const identifiers = new Set();
  const index = [];
  const groups = new Map();
  const notes = records.map(record => {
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
    const group = kind === "lab" && setting !== "cells" ? "Chemistry" :
      setting === "cells" ? context : kind === "tissue" ? "Isolated skin" : "Participants";
    groups.set(group, (groups.get(group) ?? 0) + 1);
    index.push(`        <li data-group="${group}"><a href="#${anchor}"><small>${context}</small><span>${escape(record.question)}</span><small>${escape(record.source.split(" · ").at(-1))} ↘</small></a></li>`);
    return `    <section class="study" id="${anchor}" data-class="${kind}" data-setting="${setting}" aria-labelledby="${anchor}-title">
      <p class="evidence-tag" data-class="${kind}">${label} · ${context}</p>
      <h2 id="${anchor}-title">${escape(record.question)}</h2>
      <p><strong>Study design</strong> ${escape(record.design)}</p>
      <p><strong>Finding</strong> ${escape(record.result)}</p>
      <p class="study-limit"><strong>Limit</strong> ${escape(record.limit)}</p>
      <a class="source" href="${url}">${escape(record.source)} ↗</a>
      <p class="study-id">${doi ? "DOI " + doi : "PMID " + pmid}</p>
      <a class="study-back" href="#library">Back to the study index ↑</a>
    </section>`;
  }).join("\n");
  const buttons = [["", records.length], ...groups].map(([group, count]) =>
    `<button type="button" data-filter="${group}" aria-pressed="${!group}">${group || "All"} (${count})</button>`).join("");
  return `    <section id="library" aria-labelledby="library-title">
      <p class="kicker">Primary research · ${records.length} studies</p>
      <h2 id="library-title">Evidence library</h2>
      <p>Start with what the researchers measured. Only studies with participants can tell us what people experienced. None tested the GHK Labs serum.</p>
      <div class="library-tools" hidden>
        <label for="study-search">Search the studies</label>
        <input id="study-search" type="search" placeholder="Topic, author, year or identifier" autocomplete="off" maxlength="150">
        <div role="group" aria-label="Study setting">${buttons}</div>
        <div class="library-count"><output for="study-search" aria-live="polite"></output><button type="button" data-clear>Clear filters</button></div>
      </div>
      <ul class="study-index">${index.join("\n")}</ul>
      <p class="index-note">The filters narrow this index. All study notes follow below.</p>
    </section>
${notes}`;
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
