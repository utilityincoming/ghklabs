// Static shell shared by every public page. Refresh with node scripts/layout.mjs --write.
function layout(path) {
  const link = (href, label, cls = "") =>
    `<a href="${href}"${cls ? ` class="${cls}"` : ""}${path === href ? ' aria-current="page"' : ""}>${label}</a>`;
  const arrow = '<svg aria-hidden="true"><use href="#arrow"/></svg>';
  // Use display dimensions so older or missing styles cannot expose the SVG artboard.
  const brand = (name, width, height) =>
    `<a href="/" class="identity" aria-label="GHK Labs home"><img src="/brand/${name}.svg" width="${width}" height="${height}" alt="GHK Labs"></a>`;
  const shop = path === "/shop" || path.startsWith("/shop/");
  const photo = id => path === "/" ? `atelier-${id}-480` : `${id}-640`;
  const product = (id, name) => link("/shop/" + id,
    `<img src="/media/glass/${photo(id)}.webp" alt="Illustrative ${name.toLowerCase()} packaging" loading="lazy" aria-hidden="true"><span>${name}</span><svg class="diag" aria-hidden="true"><use href="#arrow"/></svg>`,
    "preview-product");
  const cards = product("serum", "Serum") + product("powder", "Powder");
  const links = [link("/materials", "Materials"), link("/science", "Science"), link("/quality", "Quality"), link("/about", "About"), link("/launch", "Launch")].join("\n");
  const audience = path.startsWith("/materials") || path === "/shop/powder"
    ? "Copper peptides for cosmetic formulators" : "Copper Tripeptide-1 for the look and feel of skin";
  const header = `<div class="bar" role="navigation" aria-label="Main">
  ${brand("logo-small", 120, 28)}
  <div class="direct"><button class="openShop${shop ? " in-shop" : ""}" aria-expanded="false" aria-controls="lineup">Shop<svg aria-hidden="true"><use href="#chev"/></svg></button>
  ${links}</div>
  <a class="basket" hidden aria-label="Bag" href="/cart"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5h16l1 14H3l1-14ZM8.5 10V6a3.5 3.5 0 117 0v4" stroke-linejoin="round"/></svg><span class="bag-count"></span></a>
  <button id="menu" aria-controls="links" aria-expanded="false" aria-label="Menu"><span class="hamb" aria-hidden="true"><b></b><b></b></span></button>
  <div class="lineup" id="lineup" hidden>${cards}${link("/shop", "Shop all " + arrow)}</div>
  <div class="panelnav" id="links" hidden><div class="menucards">${cards}</div><div class="large-links">${link("/shop", "Shop")}${links}</div></div>
</div>`;
  const footer = `<section class="orb">${brand("logo-light", 171, 40)}<span class="sr-only">${audience}</span></section>
<section class="halo-info">
  <section class="invite-row"><a class="headline" href="/launch">First to <em>know.</em></a><a class="fbutton" href="/alerts" data-alert>Get updates ${arrow}</a></section>
  <section class="orbgrid">
    <section class="cluster"><h2>Collection</h2>${link("/shop","Shop")}${link("/shop/serum","Serum")}${link("/shop/powder","Powder")}${link("/materials","Materials")}</section>
    <section class="cluster"><h2>The lab</h2>${link("/science","Science")}${link("/quality","Quality")}${link("/about","About")}${link("/#faq","FAQ")}</section>
    <section class="cluster"><h2>Help</h2>${link("/launch","Launch")}${link("/support","Support")}${link("/legal/shipping","Shipping")}</section>
  </section>
</section>
<section class="fineprint">
  ${link("/legal/returns","Returns")}${link("/legal/cosmetic-disclaimer","Cosmetic disclaimer")}${link("/legal/raw-material-notice","Raw material notice")}
  ${link("/legal/privacy","Privacy")}${link("/legal/terms","Terms")}
</section>
<section class="fineprint"><span>© GHK Labs · Illustrative imagery</span><a href="#page-start" class="totop" aria-label="Back to top">Back to top <svg aria-hidden="true"><use href="#arrow"/></svg></a></section>`;
  return {header, footer};
}
