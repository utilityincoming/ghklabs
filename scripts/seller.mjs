import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual, ok } from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { scan } from "./register.mjs";

export function disclosure(seller) {
  deepStrictEqual(Object.keys(seller).sort(), ["legalName", "publicAddress"]);
  const { legalName, publicAddress } = seller;
  if (legalName === null && publicAddress === null) return "Seller registration details are pending.";
  for (const value of [legalName, publicAddress]) {
    ok(typeof value === "string" && value.trim() === value && value.length > 0 &&
      !/[<>{}\p{Cc}\p{Cf}]|\b(pending|unknown|tbd|placeholder)\b/iu.test(value), "Invalid public seller details");
    scan(value);
  }
  return ("Seller of record · " + legalName + " · " + publicAddress).replaceAll("&", "&amp;");
}

export function renderSeller(html, text) {
  const slot = /<!-- seller -->[\s\S]*?<!-- end-seller -->/g;
  ok(html.match(slot)?.length === 1 && html.split("<!-- seller -->").length === 2 &&
    html.split("<!-- end-seller -->").length === 2, "Expected one seller disclosure");
  return html.replace(slot, () => "<!-- seller -->" + text + "<!-- end-seller -->");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  ok(!args.length || (args.length === 1 && args[0] === "--write"), "Expected only --write");
  const read = path => readFileSync(path, "utf8");
  const text = disclosure(JSON.parse(read("config/seller.json")));
  const changes = ["shipping", "returns", "terms", "privacy"].map(name => {
    const path = "site/legal/" + name + ".html";
    const source = read(path);
    return { path, source, target: renderSeller(source, text) };
  });
  for (const { path, source, target } of changes) {
    if (source === target) continue;
    ok(args.length, "Stale seller disclosure in " + path);
    writeFileSync(path, target);
  }
}
