// Local preflight for a new release. Never write to the checkout or contact a service.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { validateRegister } from "../site/lots.js";
import { project, bindings } from "./register.mjs";

const generator = fileURLToPath(new URL("./lots.mjs", import.meta.url));
const today = () => new Date().toISOString().slice(0, 10);
const requireThat = (condition, message) => { if (!condition) throw new IntakeError(message); };
class IntakeError extends Error {}

export function template(product) {
  requireThat(["serum", "powder"].includes(product), "Choose serum or powder.");
  const draft = { product, lotCode: "", releasedOn: "", representative: true,
    figures: { identity: { method: "" } } };
  if (product === "serum") draft.label = { percent: "", netContents: "", inci: "" };
  else {
    draft.figures.suppliedForm = "";
    draft.figures.purity = { value: "", method: "" };
    draft.packs = {};
  }
  return draft;
}

export function candidate(draft, bytes, register, date = today()) {
  const required = ["lotCode", "releasedOn", "figures.identity.method"];
  if (draft?.product === "powder") {
    required.push("figures.suppliedForm", "figures.purity.value", "figures.purity.method");
    if (!draft.packs || !Object.keys(draft.packs).length) required.push("packs.R1 or packs.R2");
  } else if (draft?.product === "serum") required.push("label.percent", "label.netContents", "label.inci");
  else throw new IntakeError("Choose serum or powder.");
  const missing = required.filter(key => {
    const value = key.split(".").reduce((obj, part) => obj?.[part], draft);
    return typeof value !== "string" || !value.trim();
  });
  if (typeof draft.representative !== "boolean") missing.push("representative");
  if (!bytes) missing.push("manufacturer PDF");
  requireThat(!missing.length, "Missing or invalid fields — " + missing.join(", "));
  requireThat(!["source", "status", "coa", "recall"].some(k => Object.hasOwn(draft, k)),
    "New releases only. Remove register-managed fields.");
  requireThat(/^%PDF-\d\.\d/.test(bytes.subarray(0, 8).toString()) &&
    /%%EOF\s*$/.test(bytes.subarray(-1024).toString("latin1")), "Check the original PDF header and end marker.");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  requireThat(!register.lots.some(r => [r.coa, ...(r.coa.history ?? [])].some(f => f.sha256 === sha256)),
    "Certificate already recorded. Review the existing record and pack coverage.");
  const lot = { ...draft, status: "released", source: "supplier",
    coa: { path: "/coa/" + draft.product + "-" + draft.lotCode + ".pdf", sha256, recordedOn: date } };
  const next = { ...register, lots: [...register.lots, lot] };
  const { errors } = validateRegister(next, { today: date });
  requireThat(!errors.length, "Register validation failed — " + errors.map(e => e.replace(/unknown key .*/, "unknown field")).join("; "));
  requireThat(draft.product !== "powder" || ["GHK-Cu Acetate", "GHK-Cu Hydrochloride"].includes(draft.figures.suppliedForm),
    "Review the supplied form. Generic GHK-Cu packs cannot stand in for other materials.");
  let active;
  try { active = bindings(project(next.lots).current); }
  catch { throw new IntakeError("Check pack weights, current forms, duplicate lots and product language."); }
  const skus = draft.product === "serum" ? ["P1"] : Object.keys(draft.packs);
  requireThat(skus.every(sku => active[sku]?.hash === sha256), "Candidate does not become current for every selected SKU.");
  return { next, lot, skus };
}

function generate(root, write) {
  const env = { ...process.env };
  delete env.LOT_BASE; // The isolated copy has no Git metadata. CI checks history against the base ref.
  const check = spawnSync(process.execPath, [generator, ...(write ? ["--write"] : [])],
    { cwd: root, env, stdio: "ignore" });
  requireThat(check.status === 0, write ? "Candidate failed storefront generation. Check facts and copy." :
    "Register or generated pages failed validation. Run node scripts/lots.mjs.");
}

export function preview(root, draft, bytes, expectedHash) {
  const config = readFileSync(join(root, "site/config.js"), "utf8");
  requireThat(/window\.storefront\s*=\s*Object\.freeze\(\{\s*mode:\s*"preview"/.test(config), "Intake requires preview mode.");
  const register = JSON.parse(readFileSync(join(root, "site/lots.json"), "utf8"));
  const { next, lot, skus } = candidate(draft, bytes, register);
  if (expectedHash !== undefined) requireThat(expectedHash === lot.coa.sha256, "Reviewed PDF hash mismatch.");
  const temp = mkdtempSync(join(tmpdir(), "ghk-review-"));
  try {
    const before = join(temp, "before");
    const after = join(temp, "after");
    cpSync(join(root, "site"), join(before, "site"), { recursive: true, filter(path) {
      requireThat(!lstatSync(path).isSymbolicLink(), "Remove symbolic links from the site before review.");
      return true;
    } });
    generate(before, false);
    cpSync(before, after, { recursive: true });
    mkdirSync(join(after, "site/coa"), { recursive: true });
    writeFileSync(join(after, "site", lot.coa.path), bytes, { flag: "wx" });
    writeFileSync(join(after, "site/lots.json"), JSON.stringify(next, null, 2) + "\n");
    generate(after, true);
    generate(after, false);
    const page = readFileSync(join(after, "site/quality.html"), "utf8");
    const ledger = page.match(/<!-- register:ledger -->\n([\s\S]*?)\n<!-- end-register -->/)?.[1];
    requireThat(ledger?.includes(lot.coa.sha256), "Missing candidate record.");
    const review = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Private ledger preview</title><style>body{max-width:760px;margin:auto;padding:5%;font:16px/1.5 system-ui;color:#102147;overflow-wrap:anywhere}dt,h1{color:#153bb3}.recall{color:#922}</style>
<h1>Private ledger preview</h1><p>Proposed coverage · ${skus.join(", ")}. Verify the original PDF and label independently. Links disabled.</p>
${ledger.replace(/<a [^>]*>|<\/a>/g, "")}</html>`;
    const diff = spawnSync("git", ["diff", "--no-index", "--no-prefix", "--no-ext-diff", "--no-textconv",
      "--binary", "--", "before/site", "after/site"], { cwd: temp, maxBuffer: 64 * 1024 * 1024 });
    requireThat(diff.status === 1 && !diff.error && diff.stdout.length, "Unable to prepare the review diff.");
    return { sha256: lot.coa.sha256, skus, review, patch: diff.stdout };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [action, input, pdf, hash, ...rest] = process.argv.slice(2);
    if (action === "--template" && !pdf) console.log(JSON.stringify(template(input), null, 2));
    else {
      requireThat(input && !rest.length && ((action === "--review" && pdf && !hash) || (action === "--check" && !hash) || (action === "--patch" && hash)),
        "Use --template serum|powder, --check DRAFT [PDF], --review DRAFT PDF, or --patch DRAFT PDF SHA256.");
      if (pdf) requireThat(lstatSync(pdf).isFile(), "Supply the original PDF as a regular file.");
      const result = preview(resolve("."), JSON.parse(readFileSync(input, "utf8")), pdf && readFileSync(pdf), hash);
      if (action === "--review") process.stdout.write(result.review);
      else if (action === "--patch") process.stdout.write(result.patch);
      else console.log("Local review only. Check the original document and labels independently.\nSHA-256", result.sha256,
        "\nProposed pack coverage", result.skus.join(", "), "\nNo files changed.");
    }
  } catch (error) {
    console.error(error instanceof IntakeError ? error.message : "Intake failed. Check the private inputs and repository.");
    process.exitCode = 1;
  }
}
