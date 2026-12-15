const escape = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const field = (name, value) => `<div><dt>${name}</dt><dd>${escape(value ?? "Not on this certificate")}</dd></div>`;
const certificate = r => `<a href="${r.coa.path}" data-coa-hash="${r.documentSha256}" download>Manufacturer’s certificate (PDF)</a>`;
const digest = r => `<code>SHA-256 ${r.documentSha256}</code>`;

export function specs(r, sku) {
  const powder = r.product === "powder";
  return `<dl class="spec-list">
${field("Lot code", r.lot)}
${field("Released", r.releasedOn)}
${field("Identity method", r.identityMethod)}
${r.identity ? field("Identity result", r.identity) : ""}
${r.appearance ? field("Appearance", r.appearance) : ""}
${!powder && r.purity ? field("Purity", r.purity) + field("Purity method", r.purityMethod) : ""}
${powder ? field("Net weight", sku ? r.packs[sku] : Object.values(r.packs).join(" · ")) +
    field("Supplied form", r.suppliedForm) + field("Purity", r.purity) + field("Purity method", r.purityMethod) +
    (r.storage ? field("Storage", r.storage) : "") : ""}
</dl>
<p>${certificate(r)}</p><p>${digest(r)}</p>`;
}

function entry(r) {
  const name = r.product === "serum" ? "Serum" : "Powder";
  return `<section class="detail-row lot-record" id="${r.id}" tabindex="-1" data-code="${r.lot}" data-status="${r.recalledOn ? "Recalled" : "Released"}">
<h2>${name} · ${r.lot}</h2>
<div>${r.recalledOn ? `<p class="notice caution recall"><strong>Recalled ${r.recalledOn}. Do not use this lot.</strong>${r.recall?.note ? " " + escape(r.recall.note) : ""} <a href="/support#lots">Contact support</a>.</p>` : "<p>Released</p>"}
${specs(r)}
<p>Recorded ${r.coa.recordedOn}</p>
<a href="/quality#${r.id}">Link to this record</a>
${(r.coa.history ?? []).map(file => `<p>Replaced ${file.replacedOn} · ${escape(file.reason)} · ${file.path} · <code>${file.sha256}</code></p>`).join("")}</div></section>`;
}

export function slots({ history, current }) {
  const serum = current.P1;
  const label = serum?.label;
  const latest = history.find(r => r.product === "serum");
  const pending = '<span class="pending">Awaiting release</span>';
  const status = serum ? "Released" : latest ? "Recalled" : pending;
  const fill = label?.size ? field("Net contents", label.size) : field("Target fill", "30 mL, pending label confirmation");
  const representative = "Representative lot. Check the code on your unit to find its certificate.";
  const weights = { R1: "1 g", R2: "5 g" };
  const packLinks = [];
  const packs = Object.keys(weights).map(sku => {
    const record = current[sku];
    const last = history.find(r => r.packs?.[sku]);
    const status = record ? "View certificate" : last ? "Recall notice" : "Certificate pending";
    packLinks.push(`<a class="pack-link" data-pack="${sku}" href="#spec-${sku}">${weights[sku]} · ${status} ↓</a>`);
    return `<section class="lot-record" id="spec-${sku}" tabindex="-1"><h3>${weights[sku]} pack</h3>
${record ? `<p>${representative}</p>${specs(record, sku)}` :
    last ? `<a href="/quality#${last.id}">Lot ${last.lot} recalled</a>` : '<p class="pending">Pending certificate</p>'}</section>`;
  }).join("\n");
  return {
    "quality": {
      ledger: history.length ? `<p>Match the lot code on your unit. To check the file, compare its SHA-256 hash with the full value below.</p>\n${[...history].sort((a,b) => Number(!!b.recalledOn) - Number(!!a.recalledOn)).map(entry).join("\n")}` :
        '<section class="lot-line" aria-label="Certificate availability"><strong>Lot status</strong><p>The first record will appear here when we release a lot.</p><span class="pending">No lot released</span></section>'
    },
    "index": {
      fill: label?.percent ? fill + field("Copper Tripeptide-1", label.percent) : fill,
      status: `<div><dt>Serum lot</dt><dd>${status}</dd></div>`,
      intro: `<h2 id="lot-title">Serum lots</h2>
<p>${serum ? representative : latest ? "No current serum lot is available." : "We’re awaiting the first serum release."}</p>
<a href="/quality">All lots and certificate guide</a>`,
      rows: `<tbody><tr><td data-label="Lot">${latest?.lot ?? "First lot"}</td><td data-label="Status">${status}</td><td data-label="Certificate">${latest ? certificate(latest) : "Posted at release"}</td><td data-label="File hash">${latest ? `<a href="/quality#${latest.id}">View SHA-256</a>` : "Recorded at release"}</td></tr></tbody>`
    },
    "shop": { contents: `<p>${label?.size ? "Net contents · " + escape(label.size) : "Target net contents · 30 mL"}</p>` },
    "shop/serum": {
      fill,
      formula: (label ? field("Copper Tripeptide-1", label.percent ?? "Pending label confirmation") + field("Full INCI", label.inci ?? "Pending label confirmation") + (label.pH ? field("pH", label.pH) : "") :
        field("Concentration and full INCI", "Pending label confirmation.")) + fill,
      certificate: serum ? `<div class="lot-record"><p>${representative}</p>${specs(serum)}</div>` :
        latest ? `<p><a href="/quality#${latest.id}">Lot ${latest.lot} recalled</a>. No current lot is available.</p>` :
          "<p>Each bottle carries a lot code. The manufacturer’s certificate will be posted when the first lot is released.</p>"
    },
    "shop/powder": { packs, packLinks: packLinks.join("\n") }
  };
}
