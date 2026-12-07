import { validateBook } from "./pricing.js";

const live = window.storefront.mode === "live";
const key = "ghklabs.bag.v1";
const money = (value, digits = 0) => value.toLocaleString("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits
});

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
  function prices() {
    for (const node of document.querySelectorAll("[data-price]")) {
      const item = products.get(node.dataset.price);
      const parts = [money(item.targetPrice)];
      if (item.grams) parts.push(money(item.targetPrice / item.grams, 2) + "/g");
      if (item.status === "suggested") parts.push("launch price");
      node.textContent = parts.join(" · ");
    }
  }
  prices();
  document.querySelector("#pack")?.addEventListener("change", event => {
    document.querySelector("[data-price]").dataset.price = event.target.value;
    document.querySelector(".order").dataset.sku = event.target.value;
    prices();
  });

  for (const form of document.querySelectorAll(".order")) {
    const email = form.elements.email;
    email.disabled = live;
    const ack = form.querySelector("[data-ack]");
    const button = form.querySelector("button");
    const status = form.querySelector('[role="status"]');
    const sync = () => { button.disabled = Boolean(ack && !ack.checked); };
    sync();
    ack?.addEventListener("change", sync);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (button.disabled || (ack && !ack.checked)) return;
      button.disabled = true;
      try {
        if (live) {
          await changeBag(form.dataset.sku, qty => qty + 1);
          location.assign("/cart");
        } else if (window.storefront.notifyEndpoint) {
          const result = await fetch(window.storefront.notifyEndpoint, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: email.value.trim(), sku: form.dataset.sku })
          });
          if (!result.ok) throw Error("Submission failed");
          status.textContent = "Your notification request was received.";
          email.value = "";
        } else {
          status.textContent = "The notification list is not open yet. Your email has not been sent.";
        }
      } catch {
        status.textContent = "Your request could not be saved. Please try again.";
      } finally { sync(); }
    });
  }

  const cart = document.querySelector("#cart");
  function renderCart() {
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
    summary.querySelector("input").onchange = event => { checkout.disabled = !event.target.checked; };
    checkout.onclick = () => { summary.querySelector('[role="status"]').textContent = "Checkout is not connected yet."; };
    cart.append(summary);
  }
  renderCart();
  window.addEventListener("storage", event => { if (event.key === key || !event.key) renderCart(); });
  window.addEventListener("pageshow", renderCart);

  const path = document.body.dataset.route;
  if (path.startsWith("/shop/")) {
    const serum = path.endsWith("/serum");
    const variants = book.products.filter(item => serum === !item.grams);
    const data = document.createElement("script");
    data.type = "application/ld+json";
    data.textContent = JSON.stringify({
      "@context": "https://schema.org", "@type": "Product", name: variants[0].name,
      image: document.querySelector("main img").src,
      offers: variants.map(item => ({
        "@type": "Offer", sku: item.sku, name: item.size, price: item.targetPrice,
        url: "https://ghklabs.com" + path, priceCurrency: "USD",
        availability: "https://schema.org/" + (live ? "InStock" : "PreOrder")
      }))
    });
    document.head.append(data);
  }
}
start().catch(() => {
  for (const node of document.querySelectorAll("[data-price]")) node.textContent = "Price unavailable";
});
