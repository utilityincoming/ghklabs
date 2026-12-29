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
for (const link of document.querySelectorAll("[data-hero-alert]")) {
  link.addEventListener("click", () => {
    track("hero_alert_click", { source: "home", format: link.dataset.format });
  });
}
for (const form of document.querySelectorAll("[data-material-alert]")) bindNotify(form);
const packForm = document.querySelector(".pack-choice")?.form;
const pack = packForm?.elements.sku;
if (pack && ["R1", "R2"].includes(params.get("pack"))) {
  pack.value = params.get("pack");
}
// /alerts and /cart share the glass drawer. Legacy preview links still open alerts.
const drawer = document.getElementById("cart");
const showingAlerts = drawer && (!live || location.pathname === "/alerts");
const cart = showingAlerts ? null : drawer;
if (cart) {
  document.title = "Your bag · GHK Labs";
  document.querySelector(".drawer-label").textContent = "GHK Labs";
  document.querySelector(".sheet h1").innerHTML = "Your <em>bag.</em>";
  cart.textContent = "Checking your items…";
}
// Enhance the native select without preselecting an item on a direct visit.
const cartSelect = drawer?.querySelector('select[name="sku"]');
if (cartSelect) {
  const group = document.createElement("fieldset");
  group.className = "picks";
  group.innerHTML = '<legend class="sr-only">Choose an item</legend>';
  for (const option of cartSelect.options) {
    if (!option.value) continue;
    const serum = option.value === "P1";
    const label = document.createElement("label");
    label.innerHTML = `<img alt="Illustrative packaging" aria-hidden="true"
      src="/media/glass/${serum ? 'pump-thumb-640' : 'lab-powder-thumb-640'}.webp">
      <span>${serum ? "Copper Peptide Serum" : "GHK-Cu Powder"}<small></small></span>`;
    label.querySelector("small").textContent = serum ? "Daily skincare" : option.text.split("·")[1].trim() + " · For formulators";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "sku";
    input.required = true;
    input.value = option.value;
    input.checked = option.value === params.get("item");
    label.append(input);
    group.append(label);
  }
  const form = cartSelect.form;
  if (params.get("source") === "home") form.elements.source.value = "home";
  cartSelect.closest("label").replaceWith(group);
  const confirmation = drawer.querySelector(".alert-confirmation");
  const intro = drawer.querySelector("p");
  form.addEventListener("notify-success", event => {
    confirmation.querySelector("strong").textContent = event.detail.item;
    intro.hidden = form.hidden = true;
    confirmation.hidden = false;
    confirmation.querySelector("h2").focus();
  });
  confirmation.querySelector("button").addEventListener("click", () => {
    confirmation.hidden = true;
    form.reset();
    const status = form.querySelector('[role="status"]');
    status.textContent = "";
    delete status.dataset.state;
    intro.hidden = form.hidden = false;
    group.querySelector("input").focus();
  });
}

if (packForm) {
  packForm.querySelectorAll(".pack-link").forEach(link => {
    link.addEventListener("click", () => track("pack_record_click", { sku: link.dataset.pack }));
  });
  document.querySelector("#inquiry .button")?.addEventListener("click", () => {
    track("bulk_draft_click", { source: "pdp-powder" });
  });
}
function syncAlertLinks() {
  const sku = pack?.value || (path === "/shop/serum" || path === "/launch" ? "P1" : "");
  if (sku) document.querySelectorAll('a[data-alert]').forEach(link => link.href = "/alerts?item=" + sku);
}
syncAlertLinks();
packForm?.addEventListener("change", syncAlertLinks);
window.addEventListener("pageshow", syncAlertLinks);

if (path.startsWith("/shop/")) track("pdp_view", { path });

for (const form of document.querySelectorAll(".order")) {
  if (path === "/shop/serum" && params.get("source") === "home") form.elements.source.value = "home";
  if (!live || showingAlerts) bindNotify(form);
  else form.querySelector("button").disabled = true;
}

async function start() {
  const response = await fetch("/pricebook.json");
  if (!response.ok) throw Error("Price book unavailable");
  const book = validateBook(await response.json());
  const products = new Map(book.products.map(item => [item.sku, item]));

  function readBag() {
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(key) || "{}");
    } catch (error) {
      if (error instanceof SyntaxError) return { bag: {}, changed: true };
      throw error;
    }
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
    if (!live || showingAlerts) continue;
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

  const basket = document.querySelector("#top .basket");
  function renderCart() {
    // The prelaunch experience never reads or advertises a saved shopping bag.
    if (!live) return;
    const { bag, changed } = readBag();
    const count = Object.values(bag).reduce((sum, qty) => sum + qty, 0);
    if (basket) {
      basket.hidden = count === 0;
      basket.querySelector(".bag-count").textContent = count > 99 ? "99+" : String(count);
      basket.setAttribute("aria-label", `Bag, ${count} ${count === 1 ? "item" : "items"}`);
    }
    if (!cart) return;
    document.querySelector(".drawer-label").textContent = count === 1 ? "1 item" : count + " items";
    const lines = Object.entries(bag);
    const noticesOpen = cart.querySelector("details")?.open;
    // Carry consent across quantity edits only for the same set of products.
    // It never leaves this page or transfers to a different pack.
    const accepted = new Set(
      [...cart.querySelectorAll("details input:checked")].map(input => input.dataset.items)
    );
    cart.replaceChildren();
    if (changed) {
      const notice = document.createElement("p");
      notice.className = "notice";
      notice.textContent = "Some saved items have changed or are unavailable. Review the shop before adding them again.";
      cart.append(notice);
    }
    if (!lines.length) {
      cart.insertAdjacentHTML("beforeend", `<div class="empty-bag">
        <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 13h24l2 22H6ZM14 17V10a6 6 0 1 1 12 0v7"/></svg>
        <p>Your bag is empty.</p>
        <a class="button" href="/shop">Explore the shop <svg aria-hidden="true"><use href="#arrow"/></svg></a>
      </div>`);
      return;
    }
    const raw = lines.some(([id]) => products.get(id).grams);
    const cosmetic = lines.some(([id]) => !products.get(id).grams);
    const gallery = document.createElement("div");
    gallery.className = "bag-tiles";
    cart.append(gallery);
    let totalCents = 0;
    for (const [id, qty] of lines) {
      const item = products.get(id);
      const lineCents = reviewedCents(item) * qty;
      totalCents += lineCents;
      const row = document.createElement("div");
      row.className = "bag-line";
      const name = item.name + ", " + currentLots[id].size;
      row.innerHTML = `<img src="/media/glass/${item.grams ? "lab-powder-thumb-640" : "pump-thumb-640"}.webp" alt="">
        <button class="remove" data-op="remove"><svg aria-hidden="true"><use href="#plus"/></svg></button>
        <div class="tile-caption"><strong></strong><span class="amount"></span></div>
        <small></small>
        <div class="stepper"><button data-op="less">−</button><span>${qty}</span><button data-op="more">+</button></div>`;
      row.querySelector("strong").textContent = item.grams ? "Powder" : "Serum";
      row.querySelector("small").textContent = currentLots[id].size + (item.grams ? " · GHK-Cu" : " · Copper peptide");
      row.querySelector(".amount").textContent = money(lineCents / 100);
      const labels = { less: "Decrease quantity of ", more: "Increase quantity of ", remove: "Remove " };
      for (const button of row.querySelectorAll("button")) {
        const op = button.dataset.op;
        button.id = `bag-${id}-${op}`;
        button.setAttribute("aria-label", labels[op] + name);
        button.disabled = op === "less" && qty === 1;
        button.onclick = async () => {
          try {
            await changeBag(id, current => {
              if (!current || op === "remove") return 0;
              return op === "more" ? current + 1 : Math.max(1, current - 1);
            });
            if (op === "remove" && row.isConnected && row.animate &&
                matchMedia("(prefers-reduced-motion: no-preference)").matches) {
              row.inert = true;
              await row.animate(
                [{ opacity: 1 }, { opacity: 0, transform: "translateY(6px) scale(.96)" }],
                { duration: 160, easing: "ease-out", fill: "forwards" }
              ).finished.catch(() => {});
              if (!row.isConnected) return;
            }
            renderCart();
            const next = document.getElementById(button.id);
            const fallback = document.getElementById(`bag-${id}-more`) || cart.querySelector(".stepper button:enabled, a");
            (next && !next.disabled ? next : fallback || cart).focus({ preventScroll: true });
          } catch {
            cart.querySelector("[role=status]").textContent = "Couldn’t update your bag. Please try again.";
          }
        };
      }
      gallery.append(row);
    }
    const summary = document.createElement("div");
    summary.className = "bag-summary";
    summary.innerHTML = `<h2 aria-live="polite">Subtotal <span>${money(totalCents / 100)}</span></h2>
      <div role="status"></div>
      <details><summary>Product notices</summary>
      ${cosmetic ? '<label><input type="checkbox" name="cosmetic"><span>I have read the <a href="/legal/cosmetic-disclaimer">cosmetic disclaimer</a>.</span></label>' : ''}
      ${raw ? '<label><input type="checkbox" name="raw"><span>I am buying GHK-Cu as a cosmetic ingredient to formulate. It is not a finished product to swallow, inject, or apply as sold. <a href="/legal/raw-material-notice">Raw material notice</a></span></label>' : ''}
      </details>
      <button disabled>Checkout</button>
      <p>Ordering is currently unavailable.</p>
      <a href="/shop">Continue shopping</a>`;
    summary.querySelector("details").open = Boolean(noticesOpen);
    for (const input of summary.querySelectorAll("details input")) {
      const ids = lines.filter(([id]) => Boolean(products.get(id).grams) === (input.name === "raw"))
        .map(([id]) => id).sort();
      input.dataset.items = ids.join(",");
      input.checked = accepted.has(input.dataset.items);
    }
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
  if (cart) cart.textContent = "Your bag couldn’t load. Refresh to try again.";
  for (const node of document.querySelectorAll("[data-price]")) node.textContent = "Price unavailable";
});
