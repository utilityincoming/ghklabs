import test from "node:test";
import assert from "node:assert/strict";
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
    assert.ok(row.includes('href="#' + id + '">' + name.split(" (")[0] + "</a>"));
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
