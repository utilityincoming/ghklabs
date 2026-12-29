const esc = text => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const headings = ["Product", "Certificate", "Retail", "Variant match", "Stock", "Processor"];
const policyDecisions = {
  shipping: "Confirm seller identity, US coverage, carrier rates, handling times and tracking with the fulfillment partner.",
  returns: "Approve the window, seal and item conditions, return address, postage, replacement rules and refund timing.",
  privacy: "Verify the controller, processors, analytics, retention periods and removal workflow. Test an alert cancellation privately.",
  terms: "Confirm legal name, address, order acceptance, pricing, cancellations and dispute terms with counsel."
};
const reviews = [
  ["Identity and evidence", "Confirm the exact supplied form, label facts, redistribution rights and manufacturer PDF. Recheck the published file hash and recall history."],
  ["Seller and support", "Confirm the brand, registered entity, address, monitored inbox, responsible person and reporting route. Approve the public terms and privacy notice."],
  ["Price and payment", "Review private costs, margins and channel limits. Confirm processor approval for each product and verify the hosted checkout acknowledgments."],
  ["Fulfillment and returns", "Confirm stock freshness, carrier terms, dispatch timing, returns address, refund rules and a tested recall stop with the fulfillment partner."],
  ["Sandbox and release", "Test payment, decline, duplicate delivery, cancellation, refund and receipt. Verify partner acknowledgment, pack lots and carrier acceptance before tracking. Check actual availability and consent before sending any alerts."]
];
const badge = value => `<span class="${["Bound", "Reviewed", "Passed"].includes(value) ? "pass" : "hold"}">${esc(value)}</span>`;

export function render(data) {
  const { rows, results, interests, pending } = data;
  const labelsFor = sku => rows.find(r => r.sku === sku).name;
  const failed = results.some(r => !r.passed);
  const first = data.checklist.some(r => r.status === "recalled") ? "Check the fulfillment stop for each recalled pack before reviewing any new release."
    : failed ? "Resolve failed checks below and rebuild this report."
    : data.checklist.some(r => r.status === "awaiting release" || r.missing?.length) ? "Collect the missing label and certificate details for the first product you intend to sell."
    : rows.some(r => r.retail === "Pending") ? "Complete the private cost review and record approved retail prices."
    : rows.some(r => r.issues.length) ? "Review the Shopify variant, processor and inventory snapshot for each intended SKU."
    : "Complete the independent approvals and sandbox review below.";
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>GHK Labs · Launch readiness</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1280px;padding:24px 5vw 80px;background:#f7faff;color:#0b1d40;font:15px/1.5 system-ui,sans-serif}
header,.stats,.lower{display:flex;justify-content:space-between;gap:22px;flex-wrap:wrap}
header{align-items:center;border-bottom:1px solid #bac8e0;padding-bottom:18px}
b,h1,h2,strong{font:normal 27px Georgia,serif;letter-spacing:-.04em}
h1{font-size:clamp(42px,6vw,76px);margin:36px 0 12px}em,summary{color:#1638bd}
small,th,code{font:13px/1.5 monospace}p{max-width:80ch;margin:8px 0 16px}
.stats{background:#1337ba;color:white;padding:24px;margin:24px 0}.stats div{flex:1 1 135px}
strong{display:block;font-size:36px}h2{margin:30px 0 12px}
table{width:100%;border-collapse:collapse}td,th,details,li{border-bottom:1px solid #c9d4e7;text-align:left;padding:13px 0}
td:first-child small{margin-right:12px;color:#455678}td span,li span{font-size:14px;padding:3px 8px;display:inline-block}
.hold{color:#873506;background:#fff0df}.pass{color:#135742;background:#d9f3e9}
summary{cursor:pointer;padding:4px 0}details p{margin:10px 0 4px}ul{list-style:none;padding:0;margin:0}
li{display:flex;justify-content:space-between;gap:10px;align-items:baseline}li span{white-space:nowrap}
ol{padding-left:1.5em}ol li{display:list-item;padding:7px 0}.lower>section{flex:1 1 295px;min-width:0}code{overflow-wrap:anywhere}footer{margin-top:36px;color:#455678}
@media(max-width:800px){thead{display:none}tr{display:block;margin:12px 0;padding:10px 14px;background:white}
td{display:flex;justify-content:space-between;align-items:center;padding:6px 0}td:first-child{justify-content:start}
td:not(:first-child):before{content:attr(data-label)}td:last-child{border:none}.stats{padding:18px;gap:16px}.stats div{flex-basis:42%}strong{font-size:28px}}
.controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,25rem),1fr));column-gap:32px}
.controls li{flex-wrap:wrap}.controls span{white-space:normal}
</style>
<header><b>GHK<i>Labs</i></b><small>Private review · ${esc(data.asOf.slice(0,16).replace("T"," "))} UTC</small></header>
<main>
<h1>Launch <em>readiness.</em></h1>
<p>${data.mode === "preview" ? "Storefront preview. Ordering is closed." : "Local bag mode. Payment integration still requires separate approval."} This offline snapshot cannot authorize sales.</p>
<div class="stats">
<div><small>Rehearsal eligible</small><strong>${data.eligible} / ${rows.length}</strong></div>
<div><small>Lots recorded</small><strong>${data.recorded}</strong></div>
<div><small>Recalled</small><strong>${data.recalled}</strong></div>
<div><small>Policies flagged</small><strong>${pending.length}</strong></div>
</div>
${data.recalled ? '<p class="hold">Review every recall in the lot index, including earlier lots. Confirm fulfillment stops and affected customer follow-up separately.</p>' : ""}
<p><small>NEXT STEP</small> &nbsp; ${first}</p>
<section><h2>Launch controls</h2>
<p>Listed SKUs need evidence or a fresh check. Review each intended SKU separately. Fulfillment and checkout require independent sign-off.</p>
<ul class="controls">${data.controls.map(c => `<li>${esc(c.name)}${badge(c.status)}</li>`).join("")}</ul></section>
<h2>Product checks</h2>
<p>One unit per SKU at the time shown. Unknown means no variant snapshot was supplied. Refresh before every review.</p>
<table aria-label="SKU checks"><thead><tr>${headings.map(h => `<th>${h}</th>`).join("")}</tr></thead>
<tbody>${rows.map(r => `<tr><td><small>${r.sku}</small>${esc(r.name)}</td>${[r.lot,r.retail,r.mapping,r.stock,r.processor].map((v,i) => `<td data-label="${headings[i+1]}">${badge(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>
<section>
<h2>Documents to collect</h2>
<p>Use the list for the product you plan to release. Verify each pack separately. Keep cost figures and partner terms outside the repository.</p>
<div class="lower">
${data.checklist.map(r => `<section>
<h3>${esc(labelsFor(r.sku))}</h3>
${r.status === "recalled" ? '<p class="hold">Recalled. Confirm the fulfillment stop first.</p>'
  : r.evidence.length ? r.evidence.map(request => `<p><small>${esc(request.source)}</small><br>${esc(request.fields.join(" · "))}</p>`).join("")
  : "<p>Review remaining checkout issues and manual approvals below.</p>"}
</section>`).join("")}
</div></section>
<h2>Activation checklist</h2>
<p>Release alerts require separate verification of the published record, consent and commercial approval.</p>
<div class="lower">
${data.checklist.map(r => `<section>
<small>${esc(r.sku)} · ${esc(r.status)}</small>
<p>${badge(r.notification)}</p>
<ol>${r.tasks.map(task => `<li>${esc(task)}</li>`).join("")}</ol>
${r.record ? `<code>${esc(r.record)}</code>` : ""}
</section>`).join("")}
</div>
<details><summary>Checkout blockers and event review digests</summary>
${data.checklist.map(r => `<p>${esc(r.sku)} · ${esc(r.issues.join(" · ") || "No product blockers in this snapshot")}</p>
${r.event ? `<code>${esc(r.event)} · SHA-256 ${esc(r.reviewSHA256)}</code>` : ""}`).join("")}</details>
<div class="lower">
<section><h2>Repository checks</h2>
<ul>${results.map(r => `<li>${esc(r.name)}${badge(r.passed ? "Passed" : "Failed")}</li>`).join("")}</ul>
<details><summary>Recheck locally</summary>${results.map(r => `<p><code>${esc(r.command)}</code></p>`).join("")}</details>
<h2>Material alerts</h2>
<p>Configured paths only. Verify delivery separately.</p>
<ul>${interests.map(m => `<li>${esc(m.name)}<small>${esc(m.method)}</small></li>`).join("")}</ul>
</section>
<section><h2>Policy review</h2>
<p>${pending.length ? "Check unresolved language or missing policy text in these files." : "No pending markers found. Confirm approval separately."}</p>
${pending.map(name => `<p><code>site/legal/${esc(name)}.html</code><br>${esc(policyDecisions[name] ?? "Review the product notice and acknowledgment language.")}</p>`).join("")}
<h2>Manual sign-off</h2>
<p>Expand each item for evidence to verify privately. This report does not record approvals.</p>
${reviews.map(([label,note]) => `<details><summary>${label}</summary><p>${note}</p></details>`).join("")}
</section></div>
</main>
<footer><small>Runbook · docs/designs/release-operations.md</small></footer>
</html>\n`;
}
