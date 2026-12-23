(() => {
  const get = (id) => document.getElementById(id),
    all = (s) => document.querySelectorAll(s);
  const options = [
    {
      title: "Copper Peptide <em>Serum.</em>",
      label: "serum",
      photo: "lab-bottle-900",
      for: "Daily skincare",
      note: "Finished cosmetic. For external use only. Patch-test before use. Apply a few drops to clean, unbroken skin.",
      size: "3 × 7 mL target, pending confirmation",
    },
    {
      title: "GHK-Cu <em>Powder.</em>",
      label: "powder",
      photo: "atelier-powder-800",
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
      for (const element of all("#hero [data-format]")) {
        const inactive = element.dataset.format !== o.label;
        // Reserve the space for both headlines and descriptions on a switch.
        if (element.matches("img, h1 > span, p > span"))
          element.setAttribute("aria-hidden", String(inactive));
        else element.hidden = inactive;
      }
      get("action").textContent = "Explore " + o.label;
      formats.forEach((button, j) => button.setAttribute("aria-pressed", String(i === j)));

      get("explore").href = i ? "/shop/powder" : "/shop/serum?source=home";
      updateAlertLinks(i ? "R1" : "P1");
    }
    formats.forEach((button, i) => {
      button.onclick = () => select(i);
      button.onkeydown = (event) => {
        if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        select(1 - i);
        formats[index].focus({ preventScroll: true });
      };
    });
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

  function show(button) {
    const mode = button.dataset.show;
    const o = options[index];
    if (mode === "detail-photo") {
      const image = button.parentElement.querySelector('img[data-format="' + o.label + '"]').cloneNode();
      const detail = document.createElement("div");
      detail.className = "enlargement";
      const title = document.createElement("h2");
      title.id = "heading";
      title.textContent = image.alt;
      detail.append(image, title);
      get("panel").replaceChildren(detail);
    } else if (mode === "details") {
      get("panel").innerHTML = `
        <div class="quick-view" data-format="${o.label}">
          <div class="quick-image">
            <img src="/media/glass/${o.photo}.webp" alt="Concept packaging for the ${o.label}">
          </div>
          <div class="body">
            <div class="eyebrow"><i></i>${o.for}</div>
            <h2 id="heading">${o.title}</h2>
            <p>${o.note}</p>
            <dl>
              <div><dt>Size</dt><dd>${o.size}</dd></div>
              <div><dt>Ordering</dt><dd>Coming soon</dd></div>
            </dl>
            <a class="cta" href="/shop/${o.label}">Explore ${o.label} ${arrow}</a>
            <small>Concept packaging · Final details pending.</small>
          </div>
        </div>`;
    } else {
      get("panel").innerHTML =
        '<div class="body choose"><div class="eyebrow"><i></i>GHK Labs</div><h2 id="heading">Compare <em>formats.</em></h2></div>';
      const cards = get("comparison")?.content ?? document.querySelector(".matrix .format-cards");
      dialog.querySelector(".choose").append(cards.cloneNode(true));
    }
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  all("[data-show]").forEach(
    (b) =>
      (b.onclick = () => {
        menus();
        show(b);
      }),
  );
  const expand = document.querySelector(".expand-photo");
  if (expand && dialog?.classList.contains("photo-view") && dialog.showModal) {
    expand.hidden = false;
    expand.onclick = () => {
      if (!dialog.querySelector("img")) {
        const photo = document.querySelector(".editorial-photo").cloneNode();
        photo.removeAttribute("class");
        photo.loading = "eager";
        photo.sizes = "100vw";
        dialog.append(photo);
      }
      dialog.showModal();
    };
  }
  if (dialog) get("close").onclick = () => dialog.close();
  if (dialog)
    dialog.onclick = (e) => {
      if (e.target === dialog) dialog.close();
    };
  // Links from receipts, policies and lot records should reveal the relevant answer.
  const answers = document.querySelector(".support-page .answers");
  if (answers) {
    function revealTopic() {
      const topic = get(location.hash.slice(1));
      if (topic?.parentElement === answers && topic.matches("details")) {
        topic.open = true;
        topic.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    }
    revealTopic();
    window.addEventListener("hashchange", revealTopic);
  }

  // Build controls from the complete, readable guide already in the page.
  for (const guide of all(".explainer")) {
    const keys = guide.querySelector(".reading-keys");
    const entries = [...guide.querySelectorAll("dl > div")];
    const marks = [".hl", ".num", ".num-t"].map((s) => guide.querySelectorAll(s));

    function choose(index) {
      entries.forEach((entry, i) => {
        keys.children[i].setAttribute("aria-pressed", String(i === index));
        entry.setAttribute("aria-hidden", String(i !== index));
        for (const group of marks) group[i]?.classList.toggle("selected", i === index);
      });
    }

    entries.forEach((entry, i) => {
      const button = document.createElement("button");
      const name = entry.querySelector("dt").textContent;
      const symbol = entry.dataset.symbol;
      button.type = "button";
      if (symbol) {
        button.textContent = symbol;
        button.setAttribute("aria-label", symbol + " · " + name);
      } else {
        const number = document.createElement("span");
        number.textContent = String(i + 1).padStart(2, "0");
        button.append(number, name);
      }
      button.onclick = () => choose(i);
      button.onkeydown = (event) => {
        if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const step = event.key === "ArrowRight" ? 1 : -1;
        const next = (i + step + entries.length) % entries.length;
        choose(next);
        keys.children[next].focus();
      };
      keys.append(button);
    });
    choose(0);
    keys.hidden = false;
  }

  // Keep the current chapter in view without moving the document or keyboard focus.
  const chapters = document.querySelector(".chapters ol");
  if (chapters) {
    const links = [...chapters.querySelectorAll("a")];
    const targets = links.map((link) => get(link.hash.slice(1)));
    let current;
    let thresholds;
    function measureChapters() {
      // Match native fragment navigation, including fractional scroll offsets.
      const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
      thresholds = targets.map(
        (target) => padding + parseFloat(getComputedStyle(target).scrollMarginTop) + 1,
      );
      markChapter();
    }
    function markChapter() {
      const index = targets.findLastIndex(
        (target, i) => target.getBoundingClientRect().top <= thresholds[i],
      );
      const link = links[Math.max(0, index)];
      if (link === current) return;
      current?.removeAttribute("aria-current");
      current = link;
      link.setAttribute("aria-current", "location");
      if (chapters.scrollWidth > chapters.clientWidth && !chapters.matches(":focus-within")) {
        const delta = link.getBoundingClientRect().left - chapters.getBoundingClientRect().left;
        chapters.scrollLeft += delta - (chapters.clientWidth - link.offsetWidth) / 2;
      }
    }
    measureChapters();
    window.addEventListener("scroll", markChapter, { passive: true });
    window.addEventListener("resize", measureChapters);
  }

  const gallery = document.querySelector(".detail .visual");
  if (gallery) {
    const tray = gallery.querySelector(".samples");
    const buttons = [...tray.querySelectorAll("[data-image]")];
    const count = gallery.querySelector(".photo-count");
    const panels = [gallery.querySelector(".focus"), gallery.querySelector(".detail-shot")];
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    let selected = 0;
    let request = 0;

    function prepare(button, panel) {
      const source = button.querySelector("img");
      if (panel.lastElementChild.src === source.src) return null;
      const photo = new Image();
      photo.className = source.className;
      photo.alt = source.alt;
      photo.sizes = panel.lastElementChild.sizes;
      photo.srcset = source.srcset;
      photo.src = source.src;
      return photo;
    }

    function reveal(panel, photo) {
      if (!photo) return;
      const previous = panel.lastElementChild;
      if (!motion.matches || !photo.animate) {
        panel.replaceChildren(photo);
        return;
      }
      // Keep the old image fully opaque until the new one covers it.
      previous.getAnimations().forEach((animation) => animation.cancel());
      previous.setAttribute("aria-hidden", "true");
      panel.replaceChildren(previous, photo);
      const fade = photo.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 320,
        easing: "cubic-bezier(.24,.6,.24,1)",
      });
      fade.onfinish = () => previous.remove();
    }

    async function selectPhoto(index) {
      const ticket = ++request;
      selected = (index + buttons.length) % buttons.length;
      const primary = buttons[selected];
      const secondary = buttons[primary.dataset.detail];
      const photos = [prepare(primary, panels[0]), prepare(secondary, panels[1])];
      // Decode both before painting. A newer swipe takes precedence on slow connections.
      try {
        await Promise.all(photos.map((photo) => photo?.decode()));
      } catch {
        if (ticket !== request) return;
        selected = buttons.findIndex((b) => b.getAttribute("aria-pressed") === "true");
        count.textContent = "Image unavailable";
        return;
      }
      if (ticket !== request) return;
      panels.forEach((panel, i) => reveal(panel, photos[i]));
      buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === selected)));
      const number = (n) => String(n).padStart(2, "0");
      count.textContent = number(selected + 1) + " / " + number(buttons.length) + " · Illustrative";
    }

    buttons.forEach((button, i) => {
      button.addEventListener("click", () => selectPhoto(i));
      button.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        selectPhoto(i + (event.key === "ArrowRight" ? 1 : -1));
        buttons[selected].focus({ preventScroll: true });
      });
    });

    let start;
    gallery.addEventListener("touchstart", (event) => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    gallery.addEventListener("touchcancel", () => { start = null; });
    gallery.addEventListener("touchend", (event) => {
      if (!start) return;
      const end = event.changedTouches[0];
      const dx = end.clientX - start.clientX;
      const dy = end.clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.5)) {
        selectPhoto(selected + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });
    tray.hidden = false;
  }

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
