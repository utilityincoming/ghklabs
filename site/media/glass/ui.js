(() => {
  const get = (id) => document.getElementById(id),
    all = (s) => document.querySelectorAll(s);
  const options = [
    {
      title: "Copper Peptide Serum",
      heading: "Copper <br>Peptide<br><em>Serum.</em>",
      tag: "GHK-Cu &nbsp; / &nbsp; Daily skincare",
      intro:
        "A daily copper peptide serum for softer-looking texture and skin that feels moisturized.",
      label: "serum",
      for: "Daily skincare",
      note: "Finished cosmetic. Patch-test before use. Apply a few drops to clean, unbroken skin.",
      size: "30 mL target, pending confirmation",
    },
    {
      title: "GHK-Cu Powder",
      heading: "GHK-Cu<br><em>Powder.</em>",
      tag: "Ingredient &nbsp; / &nbsp; Cosmetic formulation",
      intro:
        "A raw copper peptide ingredient for cosmetic formulators, available in two pack sizes.",
      label: "powder",
      for: "Cosmetic formulators",
      note: "For formulation only. Do not use directly on skin, swallow or inject. Check the manufacturer’s certificate for the supplied form.",
      size: "1 g or 5 g",
    },
  ];
  let index = 0;
  const dialog = document.querySelector("dialog"),
    arrow = '<svg><use href="#arrow"/></svg>';

  const menu = get("menu"),
    links = get("links");
  const shopButton = document.querySelector(".openShop"),
    lineup = get("lineup");
  function closeShop() {
    if (!lineup) return;
    lineup.hidden = true;
    shopButton.setAttribute("aria-expanded", "false");
  }
  function menus(open = false) {
    closeShop();
    links.hidden = !open;
    menu.setAttribute("aria-expanded", String(open));
  }
  menu.onclick = () => {
    menus(links.hidden);
    if (!links.hidden) links.querySelector("a").focus({ preventScroll: true });
  };
  if (shopButton)
    shopButton.onclick = () => {
      const opening = lineup.hidden;
      menus();
      lineup.hidden = !opening;
      shopButton.setAttribute("aria-expanded", String(opening));
      if (opening) lineup.querySelector("a").focus({ preventScroll: true });
    };
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!links.hidden) {
      e.preventDefault();
      menus();
      menu.focus();
    } else if (lineup && !lineup.hidden) {
      e.preventDefault();
      closeShop();
      shopButton.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#menu,.openShop")) menus();
  });
  document.addEventListener("focusin", (e) => {
    if (!links.hidden && !e.target.closest("#links,#menu")) menus();
    if (lineup && !lineup.hidden && !e.target.closest(".openShop,#lineup"))
      closeShop();
  });
  window
    .matchMedia("(max-width: 900px)")
    .addEventListener("change", () => menus());
  window.addEventListener("pageshow", () => menus());
  if (get("hero")) {
    const formats = all("#hero .formats button");
    function select(i) {
      index = i;
      menus();
      const o = options[i];
      get("hero").classList.toggle("powder", !!i);
      all(".photos img").forEach((img, j) =>
        img.setAttribute("aria-hidden", String(i !== j)),
      );
      get("tag").innerHTML = o.tag;
      get("title").innerHTML = o.heading;
      get("intro").textContent = o.intro;
      get("action").textContent = "Explore " + o.label;
      formats.forEach((button, j) => button.setAttribute("aria-pressed", String(i === j)));

      get("explore").href = i ? "/shop/powder" : "/shop/serum?source=home";
      updateAlertLinks(i ? "R1" : "P1");
    }
    formats.forEach((button, i) => button.onclick = () => select(i));
    let start;
    get("hero").addEventListener("touchstart", (e) => (start = e.touches[0]), {
      passive: true,
    });
    get("hero").addEventListener("touchend", (e) => {
      const t = e.changedTouches[0];
      if (
        start &&
        Math.abs(t.clientX - start.clientX) > 65 &&
        Math.abs(t.clientY - start.clientY) < 50
      )
        select(1 - index);
      start = null;
    });
  }
  function updateAlertLinks(item) {
    all('a[data-alert]').forEach((a) => (a.href = "/alerts?item=" + item));
  }

  const comparison = `<table><thead><tr><th>Format</th><th>Serum</th><th>Powder</th></tr></thead><tbody><tr><th>For</th><td>Daily skincare</td><td>Cosmetic formulators</td></tr><tr><th>Use</th><td>Apply to unbroken skin after patch testing.</td><td>Formulation only. Never apply directly to skin.</td></tr><tr><th>Size</th><td>30 mL target, pending confirmation</td><td>1 g or 5 g</td></tr></tbody></table>`;
  function show(mode) {
    const o = options[index];
    const pic = (item) =>
      '<img src="/media/glass/' + item.label + '-640.webp" alt="">';
    if (mode === "details") {
      get("panel").innerHTML =
        `<div class="photo">${pic(o)}</div><div class="body"><div class="eyebrow"><i></i>${o.for}</div><h2 id="heading">${o.title}</h2><p>${o.note}</p><div class="row">Size <strong>${o.size}</strong></div><div class="row">Ordering <strong>Coming soon</strong></div><a class="cta" href="/shop/${o.label}">Explore ${o.label} ${arrow}</a><small>Concept packaging · Final details pending.</small></div>`;
    } else {
      get("panel").innerHTML =
        `<div class="body choose"><div class="eyebrow"><i></i>GHK Labs</div><h2 id="heading">Compare formats</h2>${comparison}` +
        options
          .map(
            (item) =>
              `<a class="pick" href="/shop/${item.label}">${pic(item)}<div><strong>${item.title}</strong><br>${item.for}</div>${arrow}</a>`,
          )
          .join("") +
        "</div>";
    }
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  all("[data-show]").forEach(
    (b) =>
      (b.onclick = () => {
        menus();
        show(b.dataset.show);
      }),
  );
  if (dialog) get("close").onclick = () => dialog.close();
  if (dialog)
    dialog.onclick = (e) => {
      if (e.target === dialog) dialog.close();
    };
  const thumbnails = [...document.querySelectorAll("[data-image]")];
  const mainPhoto = document.querySelector(".focus");
  const closeUp = document.querySelector(".detail-shot");

  function selectPhoto(index) {
    // Keep the packaging and texture side by side when the close-up is selected.
    const secondary = index === 1 ? 0 : 1;
    mainPhoto.replaceChildren(
      thumbnails[index].querySelector("img").cloneNode(),
    );
    closeUp.replaceChildren(
      thumbnails[secondary].querySelector("img").cloneNode(),
    );
    thumbnails.forEach((button, i) => {
      button.setAttribute("aria-pressed", String(i === index));
    });
  }

  thumbnails.forEach((button, index) => {
    button.addEventListener("click", () => selectPhoto(index));
  });

  if (document.body.dataset.route === "/cart") {
    const dismiss = document.querySelector(".dismiss");
    if (document.referrer) {
      const from = new URL(document.referrer);

      if (from.origin === location.origin && from.pathname !== location.pathname) {
        dismiss.href = from.href;
        if (history.length > 1)
          dismiss.addEventListener("click", (event) => {
            event.preventDefault();
            history.back();
          });
      }
    }
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) dismiss.click();
    });
  }
})();
