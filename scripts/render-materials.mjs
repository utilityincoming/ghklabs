import { ok } from "node:assert/strict";
import { materials } from "../site/material-catalog.js";
import { scan } from "./register.mjs";
import { specs } from "./render-register.mjs";

// Explicit, reviewed product-to-document links only. Never infer from pack size.
const approvedHashes = new Map();

export function documentSlot(material, state, hash) {
  if (hash) {
    const records = state.history.filter(r => r.documentSha256 === hash && r.product === "powder");
    ok(records.length === 1, "Expected one reviewed powder certificate");
    const record = records[0];
    ok(record.suppliedForm === material.name, "Certificate form differs from catalog name");
    if (record.recalledOn || record.recall) return "<p>Lot recalled. See the lot index for details.</p>";
    if (Object.values(state.current).includes(record)) return specs(record);
  }
  return "<p>No current certificate is posted for this material. Check the manufacturer’s certificate for the exact form and test results when a lot is released.</p>";
}

export function signup(material, inbox) {
  const { id, name, capture } = material;
  if (!capture) {
    const subject = encodeURIComponent(name + " | Ordering alert");
    const body = encodeURIComponent("Please email me once when ordering opens for " + name + ".");
    return `<a class="button" href="mailto:${inbox}?subject=${subject}&amp;body=${body}">Draft email request</a>
    <p class="mono">Send the draft in your email app to request an alert.</p>`;
  }
  return `<form data-material-alert action="/api/notify" method="post">
      <input type="hidden" name="material" value="${id}">
      <input type="hidden" name="source" value="material">
      <div class="capture-row">
        <label>Email address<input type="email" name="email" required autocomplete="email" maxlength="254"></label>
        <button type="submit">Notify me</button>
      </div>
      <p role="status"></p>
    </form>`;
}

export function materialPages(index, state) {
  const output = new Map();
  const shell = index.slice(0, index.indexOf('<section class="material-intro">'));
  const footer = index.slice(index.indexOf("  </main>")).replaceAll('href="/materials" aria-current="page"', 'href="/materials"');
  for (const [i, material] of materials.entries()) {
    const { id, name, alias } = material;
    const route = "/materials/" + id;
    const row = index.split(`<article id="${id}"`)[1].split("</article>")[0];
    const note = row.match(/<p>(.*?)<\/p>/)[1];
    const [inquiry, inbox] = row.match(/mailto:([^?]+)\?[^"]+/);
    const head = shell.replace('data-route="/materials"', `data-route="${route}"`)
      .replaceAll('href="/materials" aria-current="page"', 'href="/materials"')
      .replaceAll('ghklabs.com/materials"', `ghklabs.com${route}"`)
      .replaceAll("Copper peptide index", name)
      .replaceAll(/Compare four copper peptide names[^"]+/g, name + " for cosmetic formulators. Check certificate status or request an ordering alert.");
    const nav = materials.map(m => `<a href="/materials/${m.id}"${m === material ? ' aria-current="page"' : ""}>${m.name}</a>`).join("\n");
    const page = `${head}<article class="material-sheet" data-claim-class="identity_only">
  <p class="index"><a href="/materials#${id}">← All materials</a><span>0${i + 1} / 04 · Preview</span></p>
  <div class="material-body">
    <figure>
      <div class="plate plate-diagram"><img src="/media/index-${id}.svg" width="400" height="300" alt="Line drawing of ${name}. Not to scale."></div>
      <figcaption class="plate-cap"><span>0${i + 1} · Index illustration</span><span>Not to scale</span></figcaption>
    </figure>
    <div>
      <p class="kicker">Cosmetic ingredient</p>
      <h1>${name}</h1>
      ${alias ? `<p class="lede">${alias}</p>\n      ` : ""}<p>${alias ? "Include both names when requesting documentation so the manufacturer can confirm the identity." : note}</p>
      <a href="${inquiry}">Ask about documentation or quantities ↗</a>
    </div>
    <section class="material-alert">
      <h2>Ordering <em>alert</em></h2>
      <p>Request one email when ordering opens for ${name}. No pack selection or payment is needed.</p>
      ${signup(material, inbox)}
      <a href="/legal/privacy">Privacy</a>
    </section>
  </div>
  <section class="material-document">
    <h2>Manufacturer’s certificate</h2>
    ${documentSlot(material, state, approvedHashes.get(id))}
    <a href="/quality">Check the lot index</a>
  </section>
  <nav aria-label="Compare materials">${nav}</nav>
  <a href="/legal/raw-material-notice">Raw material notice</a>
</article>
${footer}`;
    scan(page);
    ok(!/\{[a-zA-Z][a-zA-Z _-]*\}/.test(page), "Unresolved material placeholder");
    output.set("site" + route + ".html", page);
  }
  return output;
}
