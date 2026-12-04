/* No network, no protected data, no state mutations. Filter the generated canonical directory. */
for(const root of document.querySelectorAll("[data-npx-scope]")){
 const input=root.querySelector("[data-npx-filter]"),status=root.querySelector("[data-npx-result]"),rows=[...root.querySelectorAll("[data-npx-record]")];
 if(!input||!status)continue;
 const filter=()=>{const q=input.value.trim().toLowerCase();let n=0;for(const row of rows){row.hidden=!row.textContent.toLowerCase().includes(q);if(!row.hidden)n++}status.textContent=n+" of "+rows.length+" workspaces";};
 input.addEventListener("input",filter);filter();
}
