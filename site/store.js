import { bindNotify, track } from "/site/notify.js";
import { evaluatePrice, validateBook } from "./pricing.js";
import { currentLot, mountLots, skuProduct } from "./lots.js";

const live = window.storefront.mode === "live";
const key = "ghklabs.bag.v1";
const money = (value, digits = 0) => value.toLocaleString("en-US", {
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
if (path.startsWith("/shop/")) track("pdp_view", { path });

for (const form of document.querySelectorAll(".order")) {
  if (path === "/shop/serum" && params.get("source") === "home") form.elements.source.value = "home";
  if (!live) bindNotify(form);
  else form.querySelector("button").disabled = true;
}

// Lot slots load independently of the price book. Until the register has a
// released lot for a product, live mode keeps that product off the bag.
const lotsReady = mountLots();
const released = sku => lotsReady.then(lots => Boolean(currentLot(lots, skuProduct(sku))));

async function start() {
  const response = await fetch("/pricebook.json");
  if (!response.ok) throw Error("Price book unavailable");
  const book = validateBook(await response.json());
  const products = new Map(book.products.map(item => [item.sku, item]));

  function readBag() {
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    return Object.fromEntries(Object.entries(saved || {}).filter(([id, qty]) =>
      products.has(id) && Number.isSafeInteger(qty) && qty > 0));
  }
  function changeBag(id, change) {
    const update = () => {
      const bag = readBag();
      const qty = change(bag[id] || 0);
      if (qty > 0) bag[id] = qty;
      else delete bag[id];
      localStorage.setItem(key, JSON.stringify(bag));
    };
    return navigator.locks ? navigator.locks.request(key, update) : update();
  }
  function price(node) {
    const item = products.get(node.dataset.price);
    const amount = node.querySelector('[aria-live="polite"]');
    amount.textContent = money(item.targetPrice);
    for (const sibling of [...node.children]) {
      if (sibling !== amount) sibling.remove();
    }
    function detail(text, className) {
      const span = document.createElement("span");
      span.className = className;
      span.textContent = text;
      node.append(span);
    }
    if (item.grams > 1) detail(money(item.targetPrice / item.grams, 2) + "/g", "unit-price");
    if (item.status === "suggested") detail("Launch price", "price-chip");
    if (debug) detail("Planning GM " + (evaluatePrice(book, item).margin * 100).toFixed(2) + "%", "debug-margin");
  }
  document.querySelectorAll("[data-price]").forEach(price);
  document.querySelector("#pack")?.addEventListener("change", event => {
    const form = event.target.closest(".order");
    const slot = form.querySelector("[data-price]");
    slot.dataset.price = event.target.value;
    price(slot);
    track("pack_select", { sku: event.target.value });
  });

  for (const form of document.querySelectorAll(".order")) {
    if (!live) continue;
    form.elements.email.disabled = true;
    const ack = form.querySelector("[data-ack]");
    const button = form.querySelector("button");
    let hasLot = false;
    const sync = () => { button.disabled = !hasLot || Boolean(ack && !ack.checked); };
    const checkLot = async () => {
      hasLot = await released(form.elements.sku.value);
      form.querySelector('[role="status"]').textContent = hasLot ? "" : "Available when this lot’s certificate is released.";
      sync();
    };
    form.elements.sku.addEventListener("change", checkLot);
    checkLot();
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
      if (button.disabled || !hasLot || (ack && !ack.checked)) return;
      button.disabled = true;
      try {
        await changeBag(form.elements.sku.value, qty => qty + 1);
        location.assign("/cart");
      } catch {
        form.querySelector('[role="status"]').textContent = "Your bag could not be saved. Please try again.";
        sync();
      }
    });
  }

  const cart = document.querySelector("#cart");
  const badge = document.createElement("span");
  badge.className = "bag-count";
  document.querySelector(".bag").append(badge);
  function renderCart() {
    const count = live ? Object.values(readBag()).reduce((sum, qty) => sum + qty, 0) : 0;
    badge.textContent = String(count);
    badge.parentElement.setAttribute("aria-label", `Bag, ${count} items`);
    if (!cart || !live) return;
    const lines = Object.entries(readBag());
    if (!lines.length) {
      cart.innerHTML = '<p>Your bag is empty.</p><a class="button" href="/shop">Explore the shop</a>';
      return;
    }
    const raw = lines.some(([id]) => products.get(id).grams);
    const cosmetic = lines.some(([id]) => !products.get(id).grams);
    let total = 0;
    cart.innerHTML = "";
    for (const [id, qty] of lines) {
      const item = products.get(id);
      total += item.targetPrice * qty;
      const row = document.createElement("div");
      row.className = "actions";
      const label = document.createElement("p");
      label.textContent = `${item.name} · ${item.size} × ${qty} · ${money(item.targetPrice * qty)}`;
      const remove = document.createElement("button");
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", "Remove " + item.name + ", " + item.size);
      remove.onclick = async () => { await changeBag(id, () => 0); renderCart(); };
      row.append(label, remove);
      cart.append(row);
    }
    const summary = document.createElement("div");
    summary.innerHTML = `<h2>Subtotal · ${money(total)}</h2>
      ${cosmetic ? '<p>Cosmetic for appearance and feel. Not a drug.</p>' : ''}
      <label><input type="checkbox"> ${raw ? 'I am buying GHK-Cu as a cosmetic ingredient to formulate. It is not a finished product to swallow, inject, or apply as sold.' : 'I have read the cosmetic disclaimer.'}</label>
      <button disabled>Checkout</button><p role="status"></p>`;
    const checkout = summary.querySelector("button");
    summary.querySelector("input").onchange = event => { checkout.disabled = !event.target.checked; track("ack_toggle", { source: "cart", accepted: event.target.checked }); };
    checkout.onclick = () => { summary.querySelector('[role="status"]').textContent = "Checkout is not connected yet."; };
    cart.append(summary);
  }
  renderCart();
  window.addEventListener("storage", event => { if (event.key === key || !event.key) renderCart(); });
  window.addEventListener("pageshow", renderCart);

  if (path.startsWith("/shop/")) {
    const serum = path.endsWith("/serum");
    const variants = book.products.filter(item => serum === !item.grams);
    const inStock = live && await released(variants[0].sku);
    const data = document.createElement("script");
    data.type = "application/ld+json";
    data.textContent = JSON.stringify({
      "@context": "https://schema.org", "@type": "Product", name: variants[0].name,
      image: document.querySelector('meta[property="og:image"]').content,
      // Same claim-checked text as the page's meta description.
      description: document.querySelector('meta[name="description"]').content,
      brand: { "@type": "Brand", name: "GHK Labs" },
      offers: variants.map(item => ({
        "@type": "Offer", sku: item.sku, name: item.size, price: item.targetPrice,
        url: "https://ghklabs.com" + path, priceCurrency: "USD",
        availability: "https://schema.org/" + (inStock ? "InStock" : "PreOrder")
      }))
    });
    document.head.append(data);
  }
}
start().catch(error => {
  console.error("Storefront initialization failed", error);
  for (const node of document.querySelectorAll("[data-price]")) node.textContent = "Price unavailable";
});
