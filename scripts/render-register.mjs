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
  const fill = label?.size ? field("Net contents", label.size) : field("Target fill", "3 × 7 mL, pending label confirmation");
  const representative = "Representative lot. Check the code on your unit to find its certificate.";
  const weights = { R1: "1 g", R2: "5 g" };
  const packLinks = [];
  const packs = Object.keys(weights).map(sku => {
    const record = current[sku];
    const last = history.find(r => r.packs?.[sku]);
    const status = record ? "View certificate" : last ? "Recall notice" : "Certificate pending";
    packLinks.push(`<a${!record && last ? ' data-recalled' : ''} class="pack-link" data-pack="${sku}" href="#spec-${sku}">${weights[sku]} · ${status} ↓</a>`);
    return `<section class="lot-record" id="spec-${sku}" tabindex="-1"><h3>${weights[sku]} pack</h3>
${record ? `<p>${representative}</p>${specs(record, sku)}` :
    last ? `<a href="/quality#${last.id}">Lot ${last.lot} recalled</a>` : '<p class="pending">Pending certificate</p>'}</section>`;
  }).join("\n");
  return {
    "quality": {
      ledger: history.length ? `<p>Match the lot code on your unit. To check the file, compare its SHA-256 hash with the full value below.</p>\n${[...history].sort((a,b) => Number(!!b.recalledOn) - Number(!!a.recalledOn)).map(entry).join("\n")}` :
        '<section class="lot-line" aria-label="Certificate availability"><span class="kicker">Certificate availability</span><h3>No lot released<em>.</em></h3><p>The lot code and manufacturer’s certificate will appear here at release.</p><a href="#certificate-guide">How to read a certificate ↓</a></section>'
    },
    "index": {
      fill: label?.percent ? fill + field("Copper Tripeptide-1", label.percent) : fill,
      status: latest ? `<div><dt>Serum lot</dt><dd>${status}</dd></div>` : "",
      intro: latest ? `<h2 id="lot-title">Serum lots</h2>
<p>${serum ? representative : "No current serum lot is available."}</p>
<a href="/quality">All lots and certificate guide</a>` :
        `<span class="kicker">First serum lot</span><h2 id="lot-title">Awaiting <em>release.</em></h2>
<p>We’ll post the lot code and manufacturer’s certificate when the first batch is released.</p>`,
      rows: latest ? `<table class="ledger">
<caption class="kicker">Lot register</caption>
<thead><tr><th scope="col">Lot</th><th scope="col">Status</th><th scope="col">Certificate</th><th scope="col">File hash</th></tr></thead>
<tbody><tr><td data-label="Lot">${latest.lot}</td><td data-label="Status">${status}</td><td data-label="Certificate">${certificate(latest)}</td><td data-label="File hash"><a href="/quality#${latest.id}">View SHA-256</a></td></tr></tbody>
</table>` : '<a class="release-guide" href="/quality#certificate-guide">How to read a certificate →</a>'
    },
    "shop": { contents: `<p>${label?.size ? "Net contents · " + escape(label.size) : "Target net contents · 3 × 7 mL"}</p>` },
    "shop/serum": {
      fill,
      formula: (label ? field("Copper Tripeptide-1", label.percent ?? "Pending label confirmation") + field("Full INCI", label.inci ?? "Pending label confirmation") + (label.pH ? field("pH", label.pH) : "") :
        field("Concentration and full INCI", "Pending label confirmation.")) + fill,
      certificate: serum ? `<div class="lot-record"><p>${representative}</p>${specs(serum)}</div>` :
        latest ? `<p><a href="/quality#${latest.id}">Lot ${latest.lot} recalled</a>. No current lot is available.</p>` :
          "<p>Each set carries a lot code. The manufacturer’s certificate will be posted when the first lot is released.</p>"
    },
    "shop/powder": { packs, packLinks: packLinks.join("\n") }
  };
}
