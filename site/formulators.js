import { materials } from "./material-catalog.js";

const documents = new Map([
  ["coa", "Certificate of analysis"],
  ["spec", "Material specification"],
  ["sds", "Safety data sheet"]
]);

export function buildInquiry(fields, inbox) {
  const material = materials.find(item => item.id === fields.get("material"));
  const name = material ? material.name + (material.alias ? " (" + material.alias + ")" : "")
    : fields.get("material") === "unsure" ? "Please help me identify the form" : null;
  const weight = Number(fields.get("weight"));
  const unit = fields.get("unit");
  const country = fields.get("country")?.trim();
  const docs = fields.getAll("docs").map(key => documents.get(key));
  if (!name || !["g", "kg"].includes(unit) || !(weight > 0) || !Number.isFinite(weight) ||
      !country || country.length > 70 || /[\p{Cc}\p{Cf}]/u.test(country) || docs.some(d => !d))
    throw Error("Check the material, weight and delivery country.");
  const subject = "Cosmetic material inquiry · " + (material?.name ?? "Identity check");
  const body = [
    "Hello GHK Labs,", "",
    "Could you confirm availability and pricing for this request?", "",
    "Material: " + name,
    "Total weight: " + weight + " " + unit,
    "Delivery country: " + country,
    "Documents requested: " + (docs.join(", ") || "None specified"),
    "", "Please include any minimum quantity and estimated lead time."
  ].join("\r\n");
  return { body, url: "mailto:" + inbox + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body) };
}

function setup(form) {
  const draft = form.querySelector("#draft");
  const message = draft.querySelector("textarea");
  const status = draft.querySelector('[role="status"]');
  const country = form.elements.country;
  let url;
  function invalidate() {
    url = "";
    draft.hidden = true;
    message.value = status.textContent = "";
    country.setCustomValidity("");
  }
  form.addEventListener("input", invalidate);
  window.addEventListener("pageshow", invalidate);
  form.addEventListener("submit", event => {
    event.preventDefault();
    invalidate();
    try {
      const result = buildInquiry(new FormData(form), window.storefront.supportEmail);
      message.value = result.body;
      url = result.url;
      draft.hidden = false;
      message.focus();
    } catch {
      country.setCustomValidity("Enter a delivery country without control characters.");
      country.reportValidity();
    }
  });
  draft.querySelector("[data-open]").onclick = () => {
    if (url) window.location.href = url;
  };
  draft.querySelector("[data-copy]").onclick = async () => {
    try {
      await navigator.clipboard.writeText(message.value);
      status.textContent = "Message copied.";
    } catch {
      message.select();
      status.textContent = "Message selected. Use your device’s copy command.";
    }
  };
  for (const button of document.querySelectorAll("[data-choose]")) {
    button.onclick = () => {
      invalidate();
      form.elements.material.value = button.dataset.choose;
      form.scrollIntoView({ block: "start" });
      form.elements.weight.focus({ preventScroll: true });
    };
    button.hidden = false;
  }
  form.hidden = false;
}
if (typeof document !== "undefined") setup(document.getElementById("request"));
