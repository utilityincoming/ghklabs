// Use "live" to enable the local bag once commercial gates have cleared.
window.storefront = Object.freeze({ mode: "preview", notifyEndpoint: "" });
document.documentElement.dataset.mode = window.storefront.mode;
