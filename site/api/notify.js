// Vercel Edge handler. The transport contract is shared by native HTML and fetch.
export const config = { runtime: "edge" };

const sources = new Set(["home", "pdp-serum", "pdp-powder", "cart"]);
const skus = new Set(["P1", "R1", "R2"]);

export default async function notify(request) {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  const type = request.headers.get("content-type")?.split(";")[0].trim();
  const json = type === "application/json";
  if (!json && type !== "application/x-www-form-urlencoded" && type !== "multipart/form-data") {
    return new Response(null, { status: 415 });
  }
  let valid = false;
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
    valid = email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      && skus.has(sku) && sources.has(source);
    // TODO: persist { email, sku, source } with Resend Contacts after provider approval.
  } catch {
    // Malformed JSON or form data follows the same validation failure path.
  }
  if (json) return Response.json({ ok: valid }, { status: valid ? 200 : 422 });
  return Response.redirect(new URL(valid ? "/thank-you" : "/thank-you?error=1", request.url), 303);
}
