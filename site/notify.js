export function track(name, data) {
  window.va?.("event", { name, data });
}

const success = "You’re on the list for one email when ordering opens.";
function failure() {
  const address = window.storefront.supportEmail;
  return address ? `That did not save. Try again, or write ${address}.` : "That did not save. Try again.";
}

export function bindNotify(form) {
  const status = form.querySelector('[role="status"]');
  const button = form.querySelector('button[type="submit"]');
  form.addEventListener("change", event => {
    if (event.target.name === "sku") {
      status.textContent = "";
      delete status.dataset.state;
    }
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (button.disabled) return;
    const { email, sku, material, source } = Object.fromEntries(new FormData(form));
    const fields = material ? { material, source } : { sku, source };
    track("notify_submit", fields);
    button.disabled = true;
    // Keep the submitted selection and email stable until the request settles.
    const controls = [...form.querySelectorAll('input:enabled, select:enabled')];
    for (const control of controls) control.disabled = true;
    form.setAttribute("aria-busy", "true");
    status.dataset.state = "pending";
    status.textContent = "Saving your request…";
    try {
      const { notifyEndpoint, supportEmail } = window.storefront;
      if (!notifyEndpoint) {
        const query = new URLSearchParams({ subject: "Lot notification", body: `Email: ${email}\n${material ? 'Material: ' + material : 'SKU: ' + sku}\nSource: ${source}` });
        location.href = `mailto:${supportEmail || ""}?${query.toString().replaceAll("+", "%20")}`;
        status.textContent = "Send the draft in your email app to request a notification.";
        return;
      }
      const response = await fetch(notifyEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, ...fields }),
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok || !(await response.json()).ok) throw Error("Capture failed");
      const item = material ? document.querySelector("h1").textContent : { P1: "Serum", R1: "Powder · 1 g", R2: "Powder · 5 g" }[sku];
      status.dataset.state = "success";
      status.textContent = item + " — " + success;
      form.elements.email.value = "";
      form.dispatchEvent(new CustomEvent("notify-success", { detail: { item } }));
      track("notify_success", fields);
    } catch {
      status.dataset.state = "error";
      status.textContent = failure();
    } finally {
      form.removeAttribute("aria-busy");
      for (const control of controls) control.disabled = false;
      button.disabled = false;
    }
  });
}
