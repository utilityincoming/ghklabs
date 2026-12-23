// Use "live" to enable the local bag once commercial gates have cleared.
window.storefront = Object.freeze({ mode: "preview", notifyEndpoint: "/api/notify", supportEmail: "support@ghklabs.com" });
document.documentElement.dataset.mode = window.storefront.mode;
// Queue events until Vercel Analytics loads.
window.va ||= function (...args) { (window.vaq ||= []).push(args); };
