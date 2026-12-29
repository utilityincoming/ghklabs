import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { render, studies } from "../scripts/evidence.mjs";
import { scan } from "../scripts/register.mjs";

const read = path => readFileSync(path, "utf8");
const records = JSON.parse(read("docs/studies.json"));
const page = read("site/science.html");

test("science notes match the reviewed data and all papers have a setting", () => {
  assert.equal(render(page, records), page);
  assert.equal(page.match(/https:\/\/(?:doi\.org|pubmed\.ncbi\.nlm\.nih\.gov)\//g)?.length, records.length);
  assert.match(page, /id="people" data-class="human" data-setting="resurfacing"/);
  assert.match(page, /id="laboratory" data-class="lab" data-setting="cells"/);
  assert.match(page, /id="color" data-class="lab" data-setting="solution"/);
  for (const [, id] of page.matchAll(/href="#([^"]+)"/g))
    assert.equal(page.split('id="' + id + '"').length, 2, id);
});

test("Launch identifies the initial peak as a solution measurement and links the study", () => {
  const study = records.find(record => record.anchor === "color");
  const launch = read("site/launch.html");
  const [, peak] = study.result.match(/initial absorption band peaked near (\d+) nm/);
  assert.ok(launch.includes(peak + " <em>nm</em>"));
  assert.match(launch, /initial absorption peak in a laboratory solution/);
  assert.match(launch, /href="\/science#color"/);
});

test("reject incomplete, overlapping or unsafe references", () => {
  const first = records[0];
  for (const edit of [{ setting: "product" }, { setting: "" }, { doi: "https://example.com" },
    { limit: "" }, { result: "" }, { anchor: 'bad"' }]) {
    assert.throws(() => studies([{ ...first, ...edit }]));
  }
  assert.throws(() => studies([first, { ...first, anchor: "other" }]), /Duplicate/);
  assert.match(studies([{ ...first, result: "<script>" }]), /&lt;script&gt;/);
});

test("product references expose only approved labels and valid internal targets", () => {
  const labels = new Map([["color", "Read the color study"], ["serum", "What’s been studied?"],
    ["molecule", "See the ingredient structure"]]);
  for (const path of ["index", "shop", "shop/serum", "shop/powder"]) {
    const html = read("site/" + path + ".html");
    scan(html);
    assert.doesNotMatch(html, /doi\.org|pubmed\.ncbi|data-setting=|class="study"/i);
    for (const study of records) assert.ok(!html.includes(study.result));
    for (const [, id, label] of html.matchAll(/href="\/science#([^"]+)">([^<]+)<\/a>/g)) {
      assert.equal(labels.get(id), label);
      assert.ok(page.includes('id="' + id + '"'));
      labels.delete(id);
    }
  }
  assert.equal(labels.size, 0);
});

import { matches } from "../site/library.js";

test("each indexed question has one permanent note and a visible identifier", () => {
  const links = [...page.matchAll(/<li data-group="([^"]+)"><a href="#([^"]+)">/g)];
  assert.deepEqual(links.map(link => link[2]), records.map(r => r.anchor));
  assert.equal(links.find(link => link[2] === "skin-layers")[1], "Isolated skin");
  assert.equal(links.find(link => link[2] === "people")[1], "Participants");
  for (const r of records) assert.ok(page.includes(r.doi ? "DOI " + r.doi : "PMID " + r.pmid));
});

test("study search combines setting and words without treating queries as patterns", () => {
  const entry = { group: "Participants", text: "Miller · CO₂ laser · DOI 10.1001/archfaci.8.4.252" };
  assert.ok(matches(entry, "", "co2 MILLER"));
  assert.ok(matches(entry, "Participants", "10.1001/archfaci.8.4.252"));
  assert.ok(!matches(entry, "Isolated skin", "Miller"));
  assert.ok(!matches(entry, "", ".*"));
  assert.ok(matches(entry, "", "  "));
});
