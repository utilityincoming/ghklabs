// Vercel Edge handler. The transport contract is shared by native HTML and fetch.
export const config = { runtime: "edge" };

const sources = new Set(["home", "pdp-serum", "pdp-powder", "cart"]);
const skus = new Set(["P1", "R1", "R2"]);

async function saveContact({ email, sku, source }) {
  const token = process.env.RESEND_API_KEY;
  if (!token) throw Error("Missing Resend configuration");

  // Each SKU has its own property so one signup cannot overwrite another SKU.
  const properties = { [`ghk_notify_${sku.toLowerCase()}_source`]: source };
  const contacts = "https://api.resend.com/contacts";
  const byEmail = contacts + "/" + encodeURIComponent(email);
  const signal = AbortSignal.timeout(8000);
  const write = (method, url, body) => fetch(url, {
    method, signal, redirect: "error",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  let response = await write("PATCH", byEmail, { properties });
  if (response.status === 404) {
    response = await write("POST", contacts, { email, properties });
    // Another request may have created the contact between these two writes.
    if ([409, 422].includes(response.status)) {
      response = await write("PATCH", byEmail, { properties });
    }
  }
  if (!response.ok) throw Error("Resend Contacts HTTP " + response.status);
  const contact = await response.json();
  if (!contact.id) throw Error("Missing contact receipt");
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
    const data = json ? await request.json() : Object.fromEntries(await request.formData());
    const email = typeof data.email === "string" ? data.email.trim() : "";
    const { sku } = data;
    let { source = sku === "P1" ? "pdp-serum" : "pdp-powder" } = data;
    // Native forms retain the home CTA attribution in the same-origin referrer.
    const referrer = request.headers.get("referer");
    if (!json && source === "pdp-serum" && referrer) {
      const from = new URL(referrer);
      if (from.origin === new URL(request.url).origin && from.pathname === "/shop/serum" && from.searchParams.get("source") === "home") source = "home";
    }
    const valid = email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      && skus.has(sku) && sources.has(source);
    if (valid) capture = { email, sku, source };
  } catch {
    // Malformed JSON or form data follows the same validation failure path.
  }
  let status = 422;
  if (capture) {
    try {
      await saveContact(capture);
      status = 200;
    } catch {
      // Provider details and the submitted address stay out of logs and responses.
      status = 503;
    }
  }
  const ok = status === 200;
  if (json) return Response.json({ ok }, { status });
  return Response.redirect(new URL(ok ? "/thank-you" : "/thank-you?error=1", request.url), 303);
}
