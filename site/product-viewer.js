// Keep the inline plates and thumbnail navigation usable without a modal.
(() => {
  if (!window.HTMLDialogElement?.prototype.showModal) return;
  const powder = document.querySelector(".detail .visual");
  const sources = [...document.querySelectorAll(powder
    ? ".samples [data-image] img"
    : ".gallery .plate img, .opened .plate img")];
  if (!sources.length) return;

  const viewer = document.createElement("dialog");
  viewer.className = "product-viewer";
  viewer.setAttribute("aria-label", "Product illustrations");
  viewer.innerHTML = `
    <header><span>Illustrative rendering</span><button type="button" autofocus>Close</button></header>
    <div class="product-frame"></div>
    <div class="product-controls">
      <button type="button" aria-label="Previous image">←</button>
      <span aria-live="polite" aria-atomic="true"></span>
      <button type="button" aria-label="Next image">→</button>
    </div>`;
  const [close, previous, next] = viewer.querySelectorAll("button");
  const frame = viewer.querySelector(".product-frame");
  const caption = viewer.querySelector(".product-controls span");
  let index = 0;

  function show(position) {
    index = (position + sources.length) % sources.length;
    const source = sources[index];
    const image = new Image();
    image.alt = source.alt;
    image.sizes = "(max-width: 1200px) 94vw, 1120px";
    image.srcset = source.srcset;
    image.src = source.src;
    frame.replaceChildren(image);
    caption.textContent = (index + 1) + " / " + sources.length + " · " + source.alt;
  }

  previous.onclick = () => show(index - 1);
  next.onclick = () => show(index + 1);
  close.onclick = () => viewer.close();
  viewer.onkeydown = event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      show(index + (event.key === "ArrowLeft" ? -1 : 1));
    }
  };

  function addControl(container, position, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "product-expand";
    button.setAttribute("aria-label", "Enlarge " + label);
    button.setAttribute("aria-haspopup", "dialog");
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>';
    button.onclick = () => {
      const selected = powder ? sources.findIndex(image =>
        image.closest("button").getAttribute("aria-pressed") === "true") : position;
      if (!viewer.isConnected) document.body.append(viewer);
      show(Math.max(selected, 0));
      viewer.showModal();
    };
    container.append(button);
  }

  if (powder) addControl(powder, 0, "selected powder image");
  else sources.forEach((image, i) => addControl(image.parentElement, i, image.alt));
})();
