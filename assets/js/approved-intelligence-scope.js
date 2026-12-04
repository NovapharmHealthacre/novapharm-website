/* Public catalogue filtering only: no network, protected data or persistence. */
for (const root of document.querySelectorAll("[data-npx-scope]")) {
  const input = root.querySelector("[data-npx-filter]");
  const availability = root.querySelector("[data-npx-availability]");
  const group = root.querySelector("[data-npx-group-filter]");
  const reset = root.querySelector("[data-npx-reset]");
  const status = root.querySelector("[data-npx-result]");
  const empty = root.querySelector("[data-npx-empty]");
  const rows = [...root.querySelectorAll("[data-npx-record]")];
  if (!input || !availability || !group || !reset || !status || !empty) continue;
  const filter = () => {
    const terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    for (const row of rows) {
      const match = terms.every(term => row.textContent.toLowerCase().includes(term)) &&
        (!availability.value || row.dataset.npxState === availability.value) &&
        (!group.value || row.dataset.npxGroup === group.value);
      row.hidden = !match;
      if (match) count++;
    }
    status.textContent = count + " of " + rows.length + " workspaces";
    empty.hidden = count !== 0;
  };
  input.addEventListener("input", filter);
  availability.addEventListener("change", filter);
  group.addEventListener("change", filter);
  reset.addEventListener("click", () => {
    input.value = availability.value = group.value = "";
    filter();
    input.focus();
  });
  filter();
}
