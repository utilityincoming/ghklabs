// Static shell shared by every public page. Refresh with node scripts/layout.mjs --write.
function layout(path) {
  const link = (href, label) =>
    `<a href="${href}"${path === href ? ' aria-current="page"' : ""}>${label}</a>`;
  const arrow = '<svg aria-hidden="true"><use href="#arrow"/></svg>';
  // Use display dimensions so older or missing styles cannot expose the SVG artboard.
  const brand = (name, width, height) =>
    `<a href="/" class="identity" aria-label="GHK Labs home"><img src="/brand/${name}.svg" width="${width}" height="${height}" alt="GHK Labs"></a>`;
  const links = [["/shop/serum", "Serum"], ["/shop/powder", "Powder"], ["/science", "Science"], ["/quality", "Quality"]]
    .map(([href, label]) => link(href, label)).join("\n  ");
  const audience = path === "/formulators" || path.startsWith("/materials") || path === "/shop/powder"
    ? "Copper peptides for cosmetic formulators" : "Copper Tripeptide-1 for the look and feel of skin";
  const header = `<div class="bar" role="navigation" aria-label="Main">
  ${brand("logo-small", 120, 28)}
  <div class="direct">${links}</div>
  <a class="basket" hidden aria-label="Bag" href="/cart"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5h16l1 14H3l1-14ZM8.5 10V6a3.5 3.5 0 117 0v4" stroke-linejoin="round"/></svg><span class="bag-count"></span></a>
</div>`;
  const footer = `<section class="footer-grid">
  <section class="colophon">${brand("logo-light", 171, 40)}<p>${audience}</p><a class="fbutton" href="/alerts" data-alert>Get updates ${arrow}</a></section>
  <section class="footer-links">
    <section class="cluster"><h2>Collection</h2>${link("/shop","Shop")}${link("/shop/serum","Serum")}${link("/shop/powder","Powder")}${link("/materials","Materials")}</section>
    <section class="cluster"><h2>The lab</h2>${link("/science","Science")}${link("/quality","Quality")}${link("/about","About")}${link("/#faq","FAQ")}</section>
    <section class="cluster"><h2>Help</h2>${link("/launch","Launch")}${link("/support","Support")}${link("/legal/shipping","Shipping")}</section>
  </section>
</section>
<section class="fineprint">
  ${link("/legal/returns","Returns")}${link("/legal/cosmetic-disclaimer","Cosmetic disclaimer")}${link("/legal/raw-material-notice","Raw material notice")}
  ${link("/legal/privacy","Privacy")}${link("/legal/terms","Terms")}
</section>
<section class="fineprint"><span>© GHK Labs · Illustrative imagery</span><a href="#page-start" class="totop">Back to top ${arrow}</a></section>`;
  return {header, footer};
}
