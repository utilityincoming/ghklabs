import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildInquiry } from "../site/formulators.js";
import { materials } from "../site/material-catalog.js";
import { scan } from "../scripts/register.mjs";

const read = path => readFileSync(path, "utf8");
const page = read("site/formulators.html");
const inbox = read("site/config.js").match(/supportEmail: "([^"]+)"/)[1];
const fields = material => new URLSearchParams({ material, weight: "2.5", unit: "kg", country: "Trinidad & Tobago" });

test("formulator entry points and certificate paths match the catalog", () => {
  scan(page);
  assert.ok(JSON.parse(read("vercel.json")).rewrites.some(r =>
    r.source.includes("|formulators|") && r.destination === "/site/:page"));
  assert.ok(read("site/sitemap.xml").includes("https://ghklabs.com/formulators</loc>"));
  for (const path of ["index", "materials", "shop/powder"])
    assert.ok(read("site/" + path + ".html").includes('href="/formulators'));
  assert.ok(page.includes('href="mailto:' + inbox + '"'));
  for (const m of materials) {
    assert.ok(page.includes('data-choose="' + m.id + '"'));
    assert.ok(page.includes('value="' + m.id + '">' + m.name));
    assert.ok(page.includes('href="/materials/' + m.id + '"'));
    assert.match(read("site/materials/" + m.id + ".html"), /class="material-document"/);
  }
  assert.doesNotMatch(page, /\/api\/notify|add to bag|\$\d|data-sku/i);
});

test("draft keeps one identity, quantity, destination and selected documents", () => {
  for (const m of materials) {
    const data = fields(m.id);
    data.append("docs", "coa");
    data.append("docs", "sds");
    const draft = buildInquiry(data, inbox);
    const link = new URL(draft.url);
    assert.equal(link.pathname, inbox);
    assert.deepEqual([...link.searchParams.keys()], ["subject", "body"]);
    assert.equal(link.searchParams.get("body"), draft.body);
    assert.ok(draft.body.includes(m.name));
    if (m.alias) assert.ok(draft.body.includes(m.alias));
    assert.match(draft.body, /2.5 kg\r\nDelivery country: Trinidad & Tobago/);
    assert.match(draft.body, /Certificate of analysis, Safety data sheet/);
    assert.doesNotMatch(draft.body, /Material specification|subscribe/i);
  }
  assert.match(buildInquiry(fields("unsure"), inbox).body, /identify the form/);
});

test("invalid choices, pack SKUs and header injection cannot enter the draft", () => {
  for (const [key,value] of [["material","R2"],["material",""],["weight","0"],["weight","Infinity"],
      ["unit","x"],["country","  "],["country","US\r\ncc: other"],["docs","other"]]) {
    const data = fields("ahk-cu");
    data.set(key,value);
    assert.throws(() => buildInquiry(data,inbox));
  }
  const data = fields("ahk-cu");
  data.set("country","UK&bcc=other");
  assert.equal(new URL(buildInquiry(data,inbox).url).searchParams.has("bcc"),false);
});
