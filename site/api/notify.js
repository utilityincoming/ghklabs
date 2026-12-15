import { materials, interestProperty } from "../material-catalog.js";
// Vercel Edge handler. The transport contract is shared by native HTML and fetch.
export const config = { runtime: "edge" };

const sources = new Set(["home", "pdp-serum", "pdp-powder", "cart"]);
const skus = new Set(["P1", "R1", "R2"]);

// Only these locally constructed diagnostics are safe to log. Fetch errors can
// contain the contact URL, and Resend error messages can echo the submitted data.
class ContactWriteError extends Error {}

async function saveContact({ email, property, source }) {
  const token = process.env.RESEND_API_KEY;
  if (!token) throw new ContactWriteError("missing_api_key");

  // Patch only the explicitly requested interest.
  const properties = { [property]: source };
  const contacts = "https://api.resend.com/contacts";
  const byEmail = contacts + "/" + encodeURIComponent(email);
  const signal = AbortSignal.timeout(8000);
  const write = (method, url, body) => fetch(url, {
    method, signal, redirect: "error",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  let operation = "update";
  let response = await write("PATCH", byEmail, { properties });
  if (response.status === 404) {
    operation = "create";
    response = await write("POST", contacts, { email, properties });
    // Another request may have created the contact between these two writes.
    const validation = response.status === 422 ? await response.clone().json().catch(() => ({})) : {};
    if (response.status === 409 || /already exists/i.test(validation?.message ?? "")) {
      operation = "update_after_conflict";
      response = await write("PATCH", byEmail, { properties });
    }
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const propertyIssue = /propert/i.test(body?.message ?? "") ? " contact_property" : "";
    throw new ContactWriteError(`${operation} HTTP ${response.status}${propertyIssue}`);
  }
  const contact = await response.json().catch(() => null);
  if (!contact?.id) throw new ContactWriteError(operation + " missing_receipt");
}

export default async function notify(request) {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  const type = request.headers.get("content-type")?.split(";")[0].trim();
  const json = type === "application/json";
  if (!json && type !== "application/x-www-form-urlencoded" && type !== "multipart/form-data") {
    return new Response(null, { status: 415 });
  }
  let capture;
  try {
    const form = json ? null : await request.formData();
    if (form && new Set(form.keys()).size !== [...form.keys()].length) throw Error("Repeated fields");
    const data = json ? await request.json() : Object.fromEntries(form);
    const email = typeof data.email === "string" ? data.email.trim() : "";
    const { sku } = data;
    let { source = sku === "P1" ? "pdp-serum" : "pdp-powder" } = data;
    // Native forms retain the home CTA attribution in the same-origin referrer.
    const referrer = request.headers.get("referer");
    if (!json && source === "pdp-serum" && referrer) {
      const from = new URL(referrer);
      if (from.origin === new URL(request.url).origin && from.pathname === "/shop/serum" && from.searchParams.get("source") === "home") source = "home";
    }
    const valid = email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (valid && Object.hasOwn(data, "material")) {
      const match = materials.find(m => m.id === data.material && m.capture);
      if (match && source === "material" && !Object.hasOwn(data, "sku")) {
        capture = { email, property: interestProperty(match.id), source };
      }
    } else if (valid && skus.has(sku) && sources.has(source)) {
      capture = { email, property: `ghk_notify_${sku.toLowerCase()}_source`, source };
    }
  } catch {
    // Malformed JSON or form data follows the same validation failure path.
  }
  let status = 422;
  if (capture) {
    try {
      await saveContact(capture);
      status = 200;
    } catch (error) {
      const reason = error instanceof ContactWriteError ? error.message
        : error?.name === "TimeoutError" ? "timeout" : "request_failed";
      console.error("notify.contact_write_failed", reason);
      status = 503;
    }
  }
  const ok = status === 200;
  if (json) return Response.json({ ok }, { status });
  return Response.redirect(new URL(ok ? "/thank-you" : "/thank-you?error=1", request.url), 303);
}
