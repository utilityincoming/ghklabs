import { bindLotLookup, verifyButton } from "./lots.js";
import { bindNotify, track } from "/site/notify.js";
import { evaluatePrice, validateBook } from "./pricing.js";
import { eligible, quantities, reviewedCents, savedLine } from "/site/bag.js";
import { currentLots } from "/site/current-lots.js";

const lookup = document.getElementById("lot-lookup");
if (lookup) bindLotLookup(lookup, document.querySelectorAll(".lot-record"));

for (const link of document.querySelectorAll("[data-coa-hash]")) {
  link.after(verifyButton(null, link.dataset.coaHash, link.href));
}

const live = window.storefront.mode === "live";
const key = "ghklabs.bag.v2";
const money = (value, digits = Number.isInteger(value) ? 0 : 2) => value.toLocaleString("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits
});

const path = document.body.dataset.route;
const params = new URLSearchParams(location.search);
const debug = params.has("debug") && (
  ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) ||
  location.hostname.endsWith(".vercel.app")
);

document.querySelector("[data-hero-cta]")?.addEventListener("click", () => {
  track("hero_cta_click", { source: "home" });
});
for (const form of document.querySelectorAll("[data-material-alert]")) bindNotify(form);
const packForm = document.querySelector(".pack-choice")?.form;
const pack = packForm?.elements.sku;
if (pack && ["R1", "R2"].includes(params.get("pack"))) {
  pack.value = params.get("pack");
}
// Native fallback has a required, initially blank select. Enhance the same
// choices to keyboard-accessible product cards without submitting twice.
const cartSelect = document.querySelector('#cart select[name="sku"]');
if (cartSelect && !live) {
  const group = document.createElement("fieldset");
  group.className = "picks";
  group.innerHTML = '<legend class="sr-only">Choose an item</legend>';
  for (const option of cartSelect.options) {
    if (!option.value) continue;
    const serum = option.value === "P1";
    const label = document.createElement("label");
    label.innerHTML = `<img alt="Illustrative packaging" aria-hidden="true"
      src="/media/glass/${serum ? 'serum' : 'powder'}-640.webp">
      <span>${serum ? "Copper Peptide Serum" : "GHK-Cu Powder"}<small></small></span>`;
    label.querySelector("small").textContent = serum ? "Daily skincare" : option.text.split("·")[1].trim() + " pack";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "sku";
    input.required = true;
    input.value = option.value;
    input.checked = option.value === params.get("item");
    label.append(input);
    group.append(label);
  }
  cartSelect.closest("label").replaceWith(group);
}

if (packForm) {
  packForm.querySelectorAll(".pack-link").forEach(link => {
    link.addEventListener("click", () => track("pack_record_click", { sku: link.dataset.pack }));
  });
  document.querySelector("#inquiry .button")?.addEventListener("click", () => {
    track("bulk_draft_click", { source: "pdp-powder" });
  });
}
function syncBagLinks() {
  if (live) return;
  const sku = pack?.value || (path === "/shop/serum" || path === "/launch" ? "P1" : "");
  if (sku) document.querySelectorAll('a[href^="/cart"]').forEach(link => link.href = "/cart?item=" + sku);
}
syncBagLinks();
packForm?.addEventListener("change", syncBagLinks);
window.addEventListener("pageshow", syncBagLinks);

if (path.startsWith("/shop/")) track("pdp_view", { path });

for (const form of document.querySelectorAll(".order")) {
  if (path === "/shop/serum" && params.get("source") === "home") form.elements.source.value = "home";
  if (!live) bindNotify(form);
  else form.querySelector("button").disabled = true;
}

async function start() {
  const response = await fetch("/pricebook.json");
  if (!response.ok) throw Error("Price book unavailable");
  const book = validateBook(await response.json());
  const products = new Map(book.products.map(item => [item.sku, item]));

  function readBag() {
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    const bag = quantities(saved, live, currentLots, products);
    return { bag, changed: Object.keys(saved || {}).length !== Object.keys(bag).length };
  }
  function changeBag(id, change) {
    const update = () => {
      const { bag } = readBag();
      const qty = change(bag[id] || 0);
      if (qty > 0) bag[id] = qty;
      else delete bag[id];
      const lines = Object.entries(bag).map(([sku, qty]) => [sku, savedLine(qty, currentLots[sku], products.get(sku))]);
      localStorage.setItem(key, JSON.stringify(Object.fromEntries(lines)));
    };
    return navigator.locks ? navigator.locks.request(key, update) : update();
  }
  function price(node) {
    const item = products.get(node.dataset.price);
    const amount = node.querySelector('[aria-live="polite"]');
    const reviewed = reviewedCents(item) !== null;
    amount.textContent = reviewed || debug ? money(item.targetPrice) : "Price pending";
    for (const sibling of [...node.children]) {
      if (sibling !== amount) sibling.remove();
    }
    function detail(text, className) {
      const span = document.createElement("span");
      span.className = className;
      span.textContent = text;
      node.append(span);
    }
    if (!reviewed && !debug) return;
    if (item.grams > 1) detail(money(item.targetPrice / item.grams, 2) + "/g", "unit-price");
    if (!reviewed) detail("Planning only", "price-chip");
    if (debug) detail("Planning GM " + (evaluatePrice(book, item).margin * 100).toFixed(2) + "%", "debug-margin");
  }
  // The visitor can change packs while the price book is loading.
  if (pack) {
    const slot = packForm.querySelector("[data-price]");
    slot.dataset.price = pack.value;
    packForm.addEventListener("change", event => {
      if (event.target.name !== "sku") return;
      slot.dataset.price = pack.value;
      price(slot);
      track("pack_select", { sku: pack.value });
    });
  }
  document.querySelectorAll("[data-price]").forEach(price);

  for (const form of document.querySelectorAll(".order")) {
    if (!live) continue;
    form.elements.email.disabled = true;
    const ack = form.querySelector("[data-ack]");
    const button = form.querySelector("button");
    const sync = () => {
      const available = eligible(live, currentLots, products, form.elements.sku.value);
      button.disabled = !available || Boolean(ack && !ack.checked);
      form.querySelector('[role="status"]').textContent = available ? "" : "Ordering is unavailable for this item.";
    };
    form.addEventListener("change", event => { if (event.target.name === "sku") sync(); });
    if (ack) {
      ack.required = true;
      ack.addEventListener("change", () => {
        sync();
        track("ack_toggle", { sku: form.elements.sku.value, accepted: ack.checked });
      });
    }
    sync();
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!eligible(live, currentLots, products, form.elements.sku.value) || button.disabled || (ack && !ack.checked)) return;
      button.disabled = true;
      try {
        await changeBag(form.elements.sku.value, qty => qty + 1);
        location.assign("/cart");
      } catch {
        sync();
        form.querySelector('[role="status"]').textContent = "Your bag could not be saved. Please try again.";
      }
    });
  }

  const cart = document.querySelector("#cart");
  const badge = document.createElement("span");
  badge.className = "bag-count";
  document.querySelector(".bag").append(badge);
  function renderCart() {
    const { bag, changed } = live ? readBag() : { bag: {} };
    const count = Object.values(bag).reduce((sum, qty) => sum + qty, 0);
    badge.textContent = count ? String(count) : "";
    badge.parentElement.setAttribute("aria-label", `Bag, ${count} items`);
    if (!cart || !live) return;
    const lines = Object.entries(bag);
    cart.replaceChildren();
    if (changed) {
      const notice = document.createElement("p");
      notice.className = "notice";
      notice.textContent = "Some saved items have changed or are unavailable. Review the shop before adding them again.";
      cart.append(notice);
    }
    if (!lines.length) {
      cart.insertAdjacentHTML("beforeend", '<p>Your bag is empty.</p><a class="button" href="/shop">Explore the shop</a>');
      return;
    }
    const raw = lines.some(([id]) => products.get(id).grams);
    const cosmetic = lines.some(([id]) => !products.get(id).grams);
    let totalCents = 0;
    for (const [id, qty] of lines) {
      const item = products.get(id);
      const lineCents = reviewedCents(item) * qty;
      totalCents += lineCents;
      const row = document.createElement("div");
      row.className = "actions";
      const label = document.createElement("p");
      label.textContent = `${item.name} · ${currentLots[id].size} × ${qty} · ${money(lineCents / 100)}`;
      const remove = document.createElement("button");
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", "Remove " + item.name + ", " + item.size);
      remove.onclick = async () => { await changeBag(id, () => 0); renderCart(); };
      row.append(label, remove);
      cart.append(row);
    }
    const summary = document.createElement("div");
    summary.innerHTML = `<h2>Subtotal · ${money(totalCents / 100)}</h2>
      ${cosmetic ? '<label><input type="checkbox" name="cosmetic"><span>I have read the <a href="/legal/cosmetic-disclaimer">cosmetic disclaimer</a>.</span></label>' : ''}
      ${raw ? '<label><input type="checkbox" name="raw"><span>I am buying GHK-Cu as a cosmetic ingredient to formulate. It is not a finished product to swallow, inject, or apply as sold. <a href="/legal/raw-material-notice">Raw material notice</a></span></label>' : ''}
      <button disabled>Checkout</button><p>Checkout is not connected yet.</p>`;
    summary.addEventListener("change", event => {
      if (event.target.matches("input")) track("ack_toggle", {
        source: "cart", notice: event.target.name, accepted: event.target.checked
      });
    });
    cart.append(summary);
  }
  renderCart();
  window.addEventListener("storage", event => { if (event.key === key || !event.key) renderCart(); });
  window.addEventListener("pageshow", renderCart);

  if (path.startsWith("/shop/")) {
    const serum = path.endsWith("/serum");
    const variants = book.products.filter(item => serum === !item.grams);
    const confirmed = variants.filter(item => reviewedCents(item) !== null);

    const data = document.createElement("script");
    data.type = "application/ld+json";
    data.textContent = JSON.stringify({
      "@context": "https://schema.org", "@type": "Product", name: variants[0].name,
      image: document.querySelector('meta[property="og:image"]').content,
      description: document.querySelector('meta[name="description"]').content,
      brand: { "@type": "Brand", name: "GHK Labs" },
      offers: !confirmed.length ? undefined : confirmed.map(item => ({
        "@type": "Offer", sku: item.sku, name: currentLots[item.sku]?.size ?? item.size, price: item.targetPrice,
        url: "https://ghklabs.com" + path, priceCurrency: "USD",
        availability: "https://schema.org/OutOfStock"
      }))
    });
    document.head.append(data);
  }
}
start().catch(error => {
  console.error("Storefront initialization failed", error);
  for (const node of document.querySelectorAll("[data-price]")) node.textContent = "Price unavailable";
});
