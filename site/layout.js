// The checked-in HTML contains the same navigation for readers without JavaScript.
const primaryLinks = [["/shop/serum", "Serum"], ["/shop/powder", "Powder"], ["/science", "Science"], ["/quality", "Quality"]];
const policyNames = ["Shipping", "Returns", "Cosmetic disclaimer", "Privacy", "Terms", "Raw material notice"];

function layout(path) {
  const link = ([href, label]) => `<a href="${href}"${path === href ? ' aria-current="page"' : ''}>${label}</a>`;
  const brand = '<a class="brand" href="/" aria-label="GHK Labs home"><svg class="brand-mark" width="21" height="21" aria-hidden="true"><use href="/brand/mark.svg#mark"/></svg>GHK<span>Labs</span></a>';
  const tagline = path === "/materials" || path.startsWith("/materials/") || path === "/shop/powder"
    ? "Copper peptides for cosmetic formulators"
    : "Copper Tripeptide-1 for the look and feel of skin";
  return {
    header: `${brand}<nav aria-label="Primary">${primaryLinks.map(link).join('\n')}</nav><a class="bag" href="/cart"${path === '/cart' ? ' aria-current="page"' : ''}>Bag</a>`,
    footer: `<div>${brand}<p>${tagline}</p></div><nav aria-label="Footer">${link(['/shop', 'Shop'])}${policyNames.map(name => link(['/legal/' + name.toLowerCase().replaceAll(' ', '-'), name])).join('\n')}</nav>`
  };
}
if (typeof document !== 'undefined') {
  const parts = layout(document.body.dataset.route);
  for (const [name, html] of Object.entries(parts)) {
    document.querySelector(`[data-site-${name}]`).innerHTML = html;
  }
}
