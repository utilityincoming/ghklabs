import { materials, interestProperty } from "../site/material-catalog.js";
import { documentSlot, signup } from "../scripts/render-materials.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";
import { scan } from "../scripts/register.mjs";

const read = file => readFileSync(new URL("../site/" + file, import.meta.url), "utf8");
const html = read("materials.html");
const names = new Map([
  ["ghk-cu-acetate", "GHK-Cu Acetate"],
  ["ghk-cu-hydrochloride", "GHK-Cu Hydrochloride"],
  ["ghk2-cu", "GHK2-Cu (Bis-GHK-Cu)"],
  ["ahk-cu", "AHK-Cu"],
]);

test("each catalog link drafts an inquiry for one material at the configured address", () => {
  const inbox = read("config.js").match(/supportEmail: "([^"]+)"/)[1];
  const rows = [...html.matchAll(/<article id="([^"]+)"[^>]*>(.*?)<\/article>/gs)];
  assert.deepEqual(rows.map(row => row[1]), [...names.keys()]);
  for (const [, id, row] of rows) {
    const name = names.get(id);
    assert.ok(row.includes('href="/materials/' + id + '">' + name.split(" (")[0] + " <span"));
    const draft = new URL(row.match(/href="(mailto:[^"]+)"/)[1].replaceAll("&amp;", "&"));
    assert.equal(draft.pathname, inbox);
    assert.equal(draft.searchParams.get("subject"), name + " | Formulator inquiry");
    assert.ok(draft.searchParams.get("body").includes(name));
    scan(draft.searchParams.get("body"));
  }
});

test("the identity index stays separate from pack signup and checkout", () => {
  scan(html);
  assert.match(html, /data-claim-class="identity_only"/);
  assert.doesNotMatch(html, /<form|data-sku|\b[RP][12]\b|\/api\/notify|\?pack=|\$\d|add to bag|checkout/i);
  for (const file of ["index.html", "shop.html", "shop/powder.html"]) {
    assert.match(read(file), /href="\/materials"/);
  }
});

test("formulator footers stay identity-only with or without layout scripts", () => {
  const layout = runInNewContext(read("layout.js") + "\nlayout");
  for (const route of ["/materials", "/shop/powder"]) {
    const footer = layout(route).footer;
    assert.match(footer, /Copper peptides for cosmetic formulators/);
    assert.doesNotMatch(footer, /look and feel of skin/);
    assert.ok(read(route.slice(1) + ".html").includes(footer));
    scan(footer);
  }
  assert.match(layout("/shop/serum").footer, /look and feel of skin/);
});

test("catalog detail routes and consent stay specific to one identity", () => {
  const rewrite = JSON.parse(read("../vercel.json")).rewrites.find(r => r.source.startsWith("/materials/:id"));
  assert.equal(rewrite.destination, "/site/materials/:id");
  assert.deepEqual(materials.map(m => m.id), [...names.keys()]);
  assert.equal(new Set(materials.map(m => interestProperty(m.id))).size, materials.length);
  for (const m of materials) {
    const route = "/materials/" + m.id;
    const page = read(route.slice(1) + ".html");
    scan(page);
    assert.ok(rewrite.source.replace("/materials/:id(", "").slice(0, -1).split("|").includes(m.id));
    assert.ok(read("sitemap.xml").includes("https://ghklabs.com" + route + "</loc>"));
    assert.ok(page.includes(`<link rel="canonical" href="https://ghklabs.com${route}">`));
    const heading = page.match(/<h1>(.*?)<\/h1>/)[1];
    assert.equal(heading.replaceAll(/<\/?em>/g, ""), m.name);
    const sheet = page.split('<article class="material-sheet"')[1].split("</article>")[0];
    const image = html.split(`href="${route}">`)[1].split(">")[0];
    const detail = image.replace(/sizes="[^"]+"/, 'sizes="(max-width: 760px) 90vw, 45vw"');
    assert.ok(sheet.includes(detail));
    const thumbnail = image.match(/srcset="([^ ]+)/)[1];
    assert.ok(sheet.includes(`src="${thumbnail}" width="52"`));
    assert.ok(sheet.includes(`href="${route}" aria-current="page"`));
    assert.equal(sheet.match(/aria-current="page"/g).length, 1);
    assert.ok(sheet.includes('href="/quality#lot-index"'));
    assert.ok(sheet.includes('href="#ordering"') && sheet.includes('id="ordering"'));
    assert.match(page, /data-claim-class="identity_only"/);
    assert.doesNotMatch(page, /name="sku"|class="order"|add to bag|look and feel of skin|\$\d/i);
    const draft = signup({ ...m, capture: false }, "test@example.invalid");
    assert.ok(decodeURIComponent(draft).includes("ordering opens for " + m.name + "."));
    const form = signup({ ...m, capture: true });
    assert.ok(form.includes(`name="material" value="${m.id}"`));
    assert.ok(form.includes('action="/api/notify"'));
    assert.doesNotMatch(form, /name="sku"/);
  }
});

test("a certificate requires a reviewed exact match and is withdrawn on recall", () => {
  const material = materials[0];
  const hash = "fixture";
  const record = { product: "powder", suppliedForm: material.name, documentSha256: hash,
    packs: {}, coa: { path: "/coa/fixture.pdf" } };
  const state = { history: [record], current: { R1: record } };
  assert.doesNotMatch(documentSlot(material, state), /data-coa-hash/);
  assert.throws(() => documentSlot(materials[1], state, hash), /form differs/);
  assert.throws(() => documentSlot(material, state, "other"), /reviewed powder/);
  assert.match(documentSlot(material, state, hash), /data-coa-hash/);
  state.current = {};
  assert.doesNotMatch(documentSlot(material, state, hash), /data-coa-hash/);
  record.recalledOn = true;
  assert.match(documentSlot(material, state, hash), /recalled/);
  assert.doesNotMatch(documentSlot(material, state, hash), /data-coa-hash/);
});

test("each index illustration follows the same material through shop, index and detail", () => {
  const shop = read("shop.html");
  const prints = [...shop.matchAll(/src="\/media\/index-([^"]+)\.svg"/g)];
  assert.deepEqual(prints.map(match => match[1]), materials.map(m => m.id));
  for (const [i, { id }] of materials.entries()) {
    const row = html.split(`<article id="${id}"`)[1].split("</article>")[0];
    const path = "media/index-" + id + ".svg";
    for (const surface of [row, read("materials/" + id + ".html")]) {
      assert.ok(surface.includes(`src="/${path}"`));
      assert.ok(surface.includes(`0${i + 1} · Index illustration`));
    }
    const art = read(path);
    assert.doesNotMatch(art, /<script|<text[\s>]|<image|href="(?!#)/i);
    scan(art);
  }
  for (const pack of ["R1", "R2"]) {
    assert.ok(shop.includes('href="/shop/powder?pack=' + pack + '"'));
  }
  assert.ok(shop.includes('href="/shop/powder#inquiry"'));
});
