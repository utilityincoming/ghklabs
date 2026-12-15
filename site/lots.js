// Lot register: validation, current-lot selection and page slots.
// The design is docs/designs/lot-release.md. The checked-in HTML is the pending
// state; this module only replaces a slot when the register holds a valid lot.

export const PRODUCTS = Object.freeze({
  serum: { name: "Copper Tripeptide-1 serum", skus: ["P1"] },
  powder: { name: "GHK-Cu powder", skus: ["R1", "R2"] }
});

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HASH = /^[0-9a-f]{64}$/;
const LOT_CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const COA_PATH = /^\/coa\/[A-Za-z0-9][A-Za-z0-9._-]*\.pdf$/;

const LOT_KEYS = ["lotCode", "product", "status", "releasedOn", "representative", "source", "coa", "figures", "label", "packs", "recall"];
const COA_KEYS = ["path", "sha256", "recordedOn", "history"];
const HISTORY_KEYS = ["path", "sha256", "recordedOn", "replacedOn", "reason"];
const FIGURE_KEYS = ["identity", "purity", "appearance", "storage", "suppliedForm"];
const LABEL_KEYS = ["percent", "netContents", "pH", "inci"];

export function skuProduct(sku) {
  return Object.keys(PRODUCTS).find(product => PRODUCTS[product].skus.includes(sku));
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validDate(value) {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

// Every figure is a non-empty string copied from a document. Numbers are rejected
// so a figure can never be reformatted or rounded on the way to the page.
function text(value) {
  return typeof value === "string" && value.trim() !== "" && value === value.trim();
}

/**
 * Validate a parsed register. Returns { lots, errors }. Any error means the caller
 * must treat the register as empty: surfaces stay pending and nothing is sellable.
 */
export function validateRegister(register, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const errors = [];
  const fail = (where, message) => errors.push(`${where}: ${message}`);
  if (!isObject(register)) return { lots: [], errors: ["register: not an object"] };
  for (const key of Object.keys(register)) if (!["schema", "lots"].includes(key)) fail("register", `unknown key ${key}`);
  if (register.schema !== 1) fail("register", "schema must be 1");
  if (!Array.isArray(register.lots)) return { lots: [], errors: [...errors, "register: lots must be an array"] };

  const notFuture = (where, key, value) => {
    if (!validDate(value)) fail(where, `${key} must be a YYYY-MM-DD date`);
    else if (value > today) fail(where, `${key} is in the future`);
  };
  const strictKeys = (where, value, allowed) => {
    for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(where, `unknown key ${key}`);
  };
  const seenLots = new Set();
  const seenPaths = new Set();
  const usePath = (where, path) => {
    if (typeof path !== "string" || !COA_PATH.test(path)) return fail(where, "path must look like /coa/name.pdf");
    if (seenPaths.has(path)) fail(where, `path ${path} is used more than once`);
    seenPaths.add(path);
  };

  register.lots.forEach((lot, index) => {
    const where = `lots[${index}]`;
    if (!isObject(lot)) return fail(where, "not an object");
    strictKeys(where, lot, LOT_KEYS);
    if (typeof lot.lotCode !== "string" || !LOT_CODE.test(lot.lotCode)) fail(where, "lotCode must be letters, digits, dot, dash or underscore");
    if (!Object.hasOwn(PRODUCTS, lot.product)) fail(where, "product must be serum or powder");
    const id = `${lot.product}:${lot.lotCode}`;
    if (seenLots.has(id)) fail(where, `duplicate lot ${id}`);
    seenLots.add(id);
    if (!["released", "recalled"].includes(lot.status)) fail(where, "status must be released or recalled");
    notFuture(where, "releasedOn", lot.releasedOn);
    if (typeof lot.representative !== "boolean") fail(where, "representative must be true or false");
    if (lot.source !== "supplier") fail(where, "source must be supplier");

    if (!isObject(lot.coa)) fail(where, "coa is required");
    else {
      strictKeys(where + ".coa", lot.coa, COA_KEYS);
      usePath(where + ".coa", lot.coa.path);
      if (!HASH.test(lot.coa.sha256 ?? "")) fail(where + ".coa", "sha256 must be 64 lowercase hex characters");
      notFuture(where + ".coa", "recordedOn", lot.coa.recordedOn);
      if (lot.coa.history !== undefined && !Array.isArray(lot.coa.history)) fail(where + ".coa", "history must be an array");
      (Array.isArray(lot.coa.history) ? lot.coa.history : []).forEach((entry, n) => {
        const at = `${where}.coa.history[${n}]`;
        if (!isObject(entry)) return fail(at, "not an object");
        strictKeys(at, entry, HISTORY_KEYS);
        usePath(at, entry.path);
        if (!HASH.test(entry.sha256 ?? "")) fail(at, "sha256 must be 64 lowercase hex characters");
        notFuture(at, "recordedOn", entry.recordedOn);
        notFuture(at, "replacedOn", entry.replacedOn);
        if (!text(entry.reason)) fail(at, "reason is required");
      });
    }

    if (!isObject(lot.figures)) fail(where, "figures is required, even when empty");
    else {
      const at = where + ".figures";
      strictKeys(at, lot.figures, FIGURE_KEYS);
      const { identity, purity } = lot.figures;
      if (identity !== undefined) {
        if (!isObject(identity)) fail(at, "identity must be an object");
        else {
          strictKeys(at + ".identity", identity, ["method", "result"]);
          if (!text(identity.method)) fail(at + ".identity", "method is required as text");
          if (identity.result !== undefined && !text(identity.result)) fail(at + ".identity", "result must be text");
        }
      }
      if (purity !== undefined) {
        if (!isObject(purity)) fail(at, "purity must be an object");
        else {
          strictKeys(at + ".purity", purity, ["value", "method"]);
          if (!text(purity.value)) fail(at + ".purity", "value is required as text, copied from the certificate");
          if (!text(purity.method)) fail(at + ".purity", "method is required beside purity");
        }
      }
      for (const key of ["appearance", "storage", "suppliedForm"]) {
        if (lot.figures[key] !== undefined && !text(lot.figures[key])) fail(at, `${key} must be text`);
      }
    }

    if (lot.label !== undefined) {
      if (lot.product !== "serum") fail(where, "label is for the serum only");
      else if (!isObject(lot.label)) fail(where, "label must be an object");
      else {
        strictKeys(where + ".label", lot.label, LABEL_KEYS);
        for (const [key, value] of Object.entries(lot.label)) if (!text(value)) fail(where + ".label", `${key} must be text`);
      }
    }
    if (lot.packs !== undefined) {
      if (lot.product !== "powder") fail(where, "packs are for the powder only");
      else if (!isObject(lot.packs)) fail(where, "packs must be an object");
      else {
        strictKeys(where + ".packs", lot.packs, PRODUCTS.powder.skus);
        for (const [key, value] of Object.entries(lot.packs)) if (!text(value)) fail(where + ".packs", `${key} must be text`);
      }
    }

    if (lot.status === "recalled") {
      if (!isObject(lot.recall)) fail(where, "a recalled lot needs recall.on and recall.note");
      else {
        strictKeys(where + ".recall", lot.recall, ["on", "note"]);
        notFuture(where + ".recall", "on", lot.recall.on);
        if (!text(lot.recall.note)) fail(where + ".recall", "note is required");
      }
    } else if (lot.recall !== undefined) fail(where, "recall is only allowed on a recalled lot");
  });

  return { lots: errors.length ? [] : register.lots, errors };
}

/** The released lot with the latest release date. Recalled lots never qualify. */
export function currentLot(lots, product) {
  return lots
    .filter(lot => lot.product === product && lot.status === "released")
    .sort((a, b) => b.releasedOn.localeCompare(a.releasedOn) || b.coa.recordedOn.localeCompare(a.coa.recordedOn))[0] ?? null;
}

/** Recalled lots first, then newest release first. */
export function ledgerOrder(lots) {
  return [...lots].sort((a, b) =>
    (a.status === "recalled" ? 0 : 1) - (b.status === "recalled" ? 0 : 1) || b.releasedOn.localeCompare(a.releasedOn));
}

export function purityLine(lot) {
  const purity = lot.figures.purity;
  return purity ? `${purity.value} by ${purity.method}. Same figure as the file.` : null;
}

export async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function loadRegister(fetcher = fetch) {
  try {
    const response = await fetcher("/lots.json", { cache: "no-cache" });
    if (!response.ok) return [];
    const { lots, errors } = validateRegister(await response.json());
    if (errors.length) console.warn("Lot register rejected; pages stay pending.", errors);
    return lots;
  } catch (error) {
    console.warn("Lot register unavailable; pages stay pending.", error);
    return [];
  }
}

// ---- Page slots. Register text is only ever set with textContent. ----

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "text") node.textContent = value;
    else node.setAttribute(key, value);
  }
  for (const child of children.flat()) if (child != null) node.append(child);
  return node;
}

const NOT_ON_FILE = "Not on this certificate";
const REPRESENTATIVE = "Certificate shown is the current released lot. The unit that ships carries its own code.";
const coaLink = lot => el("a", { href: lot.coa.path, text: `Download the manufacturer’s COA · lot ${lot.lotCode}` });
const recallLine = lot => `Recalled: lot ${lot.lotCode}. Do not use.`;
const shortHash = hash => hash.slice(0, 12) + "…";
const NEXT_LOT = "The next lot ships with its own COA.";

// No current lot, but a recalled one: the recall replaces the pending line.
function latestRecall(lots, product) {
  return ledgerOrder(lots.filter(lot => lot.product === product && lot.status === "recalled"))[0] ?? null;
}
function recallNotice(lot) {
  return el("p", { class: "notice caution" }, el("strong", { text: recallLine(lot) }), ` ${NEXT_LOT} `,
    el("a", { href: `/quality#lot-${lot.product}-${lot.lotCode}`, text: "What happened" }));
}

function figure(value) {
  return value ? el("span", { text: value }) : el("span", { class: "pending", text: NOT_ON_FILE });
}

export function verifyButton(lot, sha256, path) {
  const status = el("span", { role: "status", class: "verify-status" });
  const button = el("button", { type: "button", class: "verify", text: "Check this file" });
  button.addEventListener("click", async () => {
    button.disabled = true;
    status.textContent = "Checking…";
    try {
      const response = await fetch(path, { cache: "no-store" });
      if (!response.ok) throw Error("HTTP " + response.status);
      const actual = await sha256Hex(await response.arrayBuffer());
      status.textContent = actual === sha256
        ? "Matches the recorded hash."
        : "Does not match the recorded hash. Treat this file as unverified.";
      status.dataset.result = actual === sha256 ? "match" : "mismatch";
    } catch {
      status.textContent = "The file could not be fetched. Try again, or hash the download yourself.";
      status.dataset.result = "error";
    }
    button.disabled = false;
  });
  return el("span", { class: "verify-row" }, button, status);
}

const slots = {
  "specimen:serum"(node, lots) {
    const lot = currentLot(lots, "serum");
    if (!lot) return;
    node.replaceChildren(el("dt", { text: "Current lot" }), el("dd", { class: "mono", text: `${lot.lotCode} · released ${lot.releasedOn}` }));
  },
  "register-intro"(node, lots) {
    if (!lots.length) return;
    node.querySelector("h2").textContent = "Lot register";
    node.querySelector("p").textContent = "Every released lot, its manufacturer’s certificate, and the hash we recorded for the file. The code on each bottle identifies its batch.";
  },
  register(node, lots) {
    if (!lots.length) return;
    node.replaceChildren(...ledgerOrder(lots).map(lot => el("tr", {},
      el("td", { "data-label": "Lot", class: "mono" }, `${lot.lotCode} · ${PRODUCTS[lot.product].name}`),
      el("td", { "data-label": "Status" }, lot.status === "recalled" ? el("strong", { class: "recall", text: recallLine(lot) }) : `Released ${lot.releasedOn}`),
      el("td", { "data-label": "Certificate" }, el("a", { href: lot.coa.path, text: "Manufacturer’s COA" })),
      el("td", { "data-label": "File hash" }, el("code", { title: lot.coa.sha256, text: shortHash(lot.coa.sha256) }))
    )));
  },
  "status-line"(node, lots) {
    if (!lots.length) return;
    const newest = ledgerOrder(lots.filter(lot => lot.status === "released"))[0];
    const recalled = lots.filter(lot => lot.status === "recalled");
    const count = `${lots.length} ${lots.length === 1 ? "lot" : "lots"} in the register.`;
    const parts = [count];
    if (recalled.length) parts.unshift(recalled.map(recallLine).join(" "));
    if (newest) parts.push(`Newest release: lot ${newest.lotCode}, ${PRODUCTS[newest.product].name}, ${newest.releasedOn}.`);
    node.querySelector("p").textContent = parts.join(" ");
    node.querySelector(".pending")?.replaceWith(el("span", { class: "mono", text: "Hashes recorded" }));
  },
  ledger(node, lots) {
    if (!lots.length) return;
    const list = node.querySelector("[data-lot-list]");
    list.replaceChildren(...ledgerOrder(lots).map(lot => {
      const { identity, purity, appearance, storage } = lot.figures;
      const rows = [
        ["Product", PRODUCTS[lot.product].name],
        ["Released", lot.releasedOn],
        ["Identity", identity ? (identity.result ? `${identity.result}, by ${identity.method}` : identity.method) : null],
        ["Purity", purity ? `${purity.value} by ${purity.method}` : null],
        ["Appearance", appearance],
        ["Storage", storage]
      ];
      const history = lot.coa.history?.length
        ? el("details", {}, el("summary", { text: `Replaced files (${lot.coa.history.length})` }),
          el("ul", {}, lot.coa.history.map(entry => el("li", {},
            el("code", { text: entry.sha256 }), ` · recorded ${entry.recordedOn}, replaced ${entry.replacedOn}. ${entry.reason}`))))
        : null;
      return el("article", { class: "lot-entry", id: `lot-${lot.product}-${lot.lotCode}` },
        lot.status === "recalled" ? el("p", { class: "notice caution" }, el("strong", { text: recallLine(lot) }), ` ${lot.recall.on}. ${lot.recall.note}`) : null,
        el("h3", { class: "mono", text: `Lot ${lot.lotCode}` }),
        el("dl", { class: "spec-list" }, rows.map(([term, value]) => el("div", {}, el("dt", { text: term }), el("dd", {}, figure(value))))),
        lot.representative && lot.status === "released" ? el("p", { class: "data-pending", text: REPRESENTATIVE }) : null,
        el("p", {}, coaLink(lot), " · issued by the manufacturer, hosted unedited by GHK Labs."),
        el("p", { class: "hash" }, "SHA-256 ", el("code", { text: lot.coa.sha256 }), ` · recorded ${lot.coa.recordedOn}`),
        verifyButton(lot, lot.coa.sha256, lot.coa.path),
        history
      );
    }));
    node.hidden = false;
    // Entries render after load, so a /quality#lot-… link needs a manual jump.
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target && list.contains(target)) target.scrollIntoView();
  },
  "pdp:serum"(node, lots) {
    const lot = currentLot(lots, "serum");
    const recalled = latestRecall(lots, "serum");
    if (!lot) {
      if (recalled) node.querySelector("p").replaceWith(recallNotice(recalled));
      return;
    }
    const facts = [`Representative certificate: lot ${lot.lotCode}, released ${lot.releasedOn}.`];
    if (lot.figures.identity) facts.push(`${lot.figures.identity.method} identity.`);
    if (lot.figures.purity) facts.push(purityLine(lot));
    node.querySelector("p").replaceWith(el("p", { text: facts.join(" ") }), el("p", {}, coaLink(lot)),
      el("p", { class: "data-pending", text: REPRESENTATIVE + " Match that code on the quality index." }));
  },
  "label:serum"(node, lots) {
    const value = currentLot(lots, "serum")?.label?.[node.dataset.lotField];
    if (!value) return;
    node.textContent = node.dataset.lotField === "percent" ? `Copper Tripeptide-1 at ${value}, from the label. Full INCI on the package, in descending order.` : `${value}, from the label.`;
  },
  "spec:powder"(node, lots) {
    const lot = currentLot(lots, "powder");
    const recalled = latestRecall(lots, "powder");
    if (!lot) {
      if (recalled) node.querySelector("[data-lot-note]")?.replaceWith(recallNotice(recalled));
      return;
    }
    const { purity, storage } = lot.figures;
    const packs = lot.packs ? Object.entries(lot.packs).map(([sku, weight]) => `${sku === "R1" ? "1 g" : "5 g"} pack: ${weight}`).join(" · ") : null;
    const values = {
      netWeight: packs,
      lotCode: lot.lotCode,
      method: [lot.figures.identity && `Identity by ${lot.figures.identity.method}`, purity && `purity by ${purity.method}`].filter(Boolean).join(", ") || null,
      purity: purity ? `${purity.value}, the figure on that certificate` : null,
      storage
    };
    for (const dd of node.querySelectorAll("[data-lot-field]")) dd.replaceChildren(figure(values[dd.dataset.lotField]));
    node.querySelector(".data-pending")?.replaceWith(el("p", { class: "data-pending", text: REPRESENTATIVE }));
    node.querySelector("[data-lot-note]")?.replaceWith(el("p", {}, coaLink(lot), ". Storage is whatever that certificate says."));
  }
};

/** Fill every [data-lot] slot on the page. Returns the validated lots. */
export async function mountLots(root = document) {
  const targets = root.querySelectorAll("[data-lot]");
  if (!targets.length) return [];
  const lots = await loadRegister();
  for (const node of targets) {
    try {
      slots[node.dataset.lot]?.(node, lots);
    } catch (error) {
      console.error("Lot slot failed; it stays pending.", node.dataset.lot, error);
    }
  }
  return lots;
}

// Search only the published ledger. Never hide records or send codes to a server.
export function matchingRecords(records, input) {
  const code = input.trim();
  if (!LOT_CODE.test(code)) return [];
  return Array.from(records).filter(record => record.dataset.code.toLowerCase() === code.toLowerCase());
}

export function bindLotLookup(form, records) {
  if (!records.length) return;
  const input = form.querySelector("input");
  const result = form.querySelector('[role="status"]');
  input.addEventListener("input", () => result.replaceChildren());
  form.addEventListener("submit", event => {
    event.preventDefault();
    const matches = matchingRecords(records, input.value);
    result.replaceChildren();
    if (!matches.length) {
      result.append("No exact match. Check the full code on your package. ",
        el("a", { href: "/support#lots", text: "Ask about a lot" }));
      return;
    }
    if (matches.length > 1) result.append("Choose the product on your package.");
    for (const record of matches) {
      const link = el("a", { href: "#" + record.id,
        text: record.dataset.status + " · " + record.querySelector("h2").textContent });
      if (record.dataset.status === "Recalled") link.className = "recall";
      result.append(el("p", {}, link));
    }
  });
  form.hidden = false;
}
