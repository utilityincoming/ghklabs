// Run privately with a Contacts-capable RESEND_API_KEY. Reuses one QA contact.
const token = process.env.RESEND_API_KEY;
if (!token) throw new Error("Set RESEND_API_KEY in the private shell running this check.");
const email = "ghklabs-production-check@example.com";
const signup = await fetch("https://ghklabs.com/api/notify", {
  method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email, sku: "R2", source: "pdp-powder" })
});
if (!signup.ok || (await signup.json()).ok !== true) {
  throw new Error("Production did not confirm the signup. HTTP " + signup.status);
}
const read = await fetch("https://api.resend.com/contacts/" + encodeURIComponent(email), {
  headers: { Authorization: "Bearer " + token }, redirect: "error", signal: AbortSignal.timeout(8000)
});
if (!read.ok) throw new Error("Contact read-back failed. HTTP " + read.status);
const contact = await read.json();
const property = contact.properties?.ghk_notify_r2_source;
if (!contact.id || contact.email !== email || (property?.value ?? property) !== "pdp-powder") {
  throw new Error("Resend did not return the expected email, R2 property and powder-page source.");
}
console.log("Verified production signup and Resend read-back for the R2 powder-page test contact.");
