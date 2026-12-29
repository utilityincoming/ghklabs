// Filter the index only. The original anchors and all evidence remain readable.
const normalize = value => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

export function matches(entry, group, query) {
  if (group && entry.group !== group) return false;
  const text = normalize(entry.text);
  return normalize(query).trim().split(/\s+/).every(word => text.includes(word));
}

function connect(root) {
  const search = root.querySelector("input");
  const output = root.querySelector("output");
  const buttons = root.querySelectorAll("[data-filter]");
  const entries = [...root.querySelectorAll("li[data-group]")].map(row => {
    const note = document.getElementById(row.querySelector("a").hash.slice(1));
    return { row, group: row.dataset.group, text: note.textContent + " " + row.dataset.group };
  });
  let group = "";
  function update() {
    let count = 0;
    for (const entry of entries) {
      entry.row.hidden = !matches(entry, group, search.value);
      if (!entry.row.hidden) count++;
    }
    for (const button of buttons)
      button.setAttribute("aria-pressed", String(button.dataset.filter === group));
    output.textContent = count ? count + " of " + entries.length + " studies" : "No matches. Try another term or clear filters.";
  }
  for (const button of buttons) button.onclick = () => {
    group = button.dataset.filter;
    update();
  };
  root.querySelector("[data-clear]").onclick = () => {
    group = search.value = "";
    update();
    search.focus();
  };
  search.addEventListener("input", update);
  window.addEventListener("pageshow", update);
  update();
  root.querySelector(".library-tools").hidden = false;
}

if (typeof document !== "undefined") connect(document.getElementById("library"));
