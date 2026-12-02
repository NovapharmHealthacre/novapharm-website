// Filter only approved public catalogue cards; prices and availability remain server-authoritative.
const normalize = value => String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("en-GB").replace(/\s+/g," ").trim();
export function matchesCollectionProduct(description, query) {
  const words = normalize(query).split(" ").filter(Boolean);
  const haystack = normalize(description);
  return words.every(word => haystack.includes(word));
}
// Exact catalogue-brand matching, independent of display capitalization and ordering.
const brandKey = value => normalize(value).replace(/[\s-]+/g,"-");
export function matchesCollectionBrand(brand, selectedBrand) {
  return !selectedBrand || brandKey(brand) === brandKey(selectedBrand);
}
export function initializeCollection(doc = document, search = window.location.search) {
  const input=doc.querySelector("[data-npr-collection-query]");
  const status=doc.querySelector("[data-npr-collection-status]");
  const empty=doc.querySelector("[data-npr-collection-empty]");
  const sections=[...doc.querySelectorAll("[data-npr-collection-section]")];
  if(!input || !status || !sections.length) return;
  const selectedBrand=new URLSearchParams(search).get("brand") || "";
  const groups=sections.map(section=>({
    section,
    cards:[...section.querySelectorAll(".npr-card")].map(card=>({
      card,
      // Product title, manufacturer, pack and category are static allowlisted data.
      description:card.querySelector(".npr-card-copy")?.textContent || "",
      brand:card.querySelector(".npr-card-copy .npr-kicker")?.textContent || ""
    }))
  }));
  const total=groups.reduce((count,group)=>count+group.cards.length,0);
  const matchingCards=groups.flatMap(group=>group.cards).filter(item=>matchesCollectionBrand(item.brand,selectedBrand));
  if(selectedBrand){
    const labels={"biogaia":"BioGaia","bioglan":"Bioglan","centrum":"Centrum","salus":"Salus","seven-seas":"Seven Seas","vicks":"Vicks","vitabiotics":"Vitabiotics"};
    const label=Object.hasOwn(labels,brandKey(selectedBrand))?labels[brandKey(selectedBrand)]:matchingCards[0]?.brand;
    const heading=doc.querySelector(".npr-main h1");
    if(heading) heading.textContent=label ? label+" products." : "Brand products.";
    for(const item of doc.querySelectorAll(".npr-main .npr-categories, .npr-main [data-npr-vicks-spotlight]")) item.hidden=true;
    const reset=doc.createElement("a");
    reset.href="/products/health-and-wellbeing/";
    reset.textContent="View all brands";
    reset.className="npr-card-action";
    status.insertAdjacentElement("afterend",reset);
  }
  function update(){
    let visible=0;
    for(const group of groups){
      let inGroup=0;
      for(const item of group.cards){
        const match=matchesCollectionBrand(item.brand,selectedBrand) && matchesCollectionProduct(item.description,input.value);
        item.card.hidden=!match;
        if(match){inGroup++;visible++;}
      }
      group.section.hidden=inGroup===0;
      if(selectedBrand || input.value.trim()) {
        const count=group.section.querySelector(".npr-collection-heading span");
        if(count) count.textContent=`${inGroup} products`;
      } else {
        const count=group.section.querySelector(".npr-collection-heading span");
        if(count) count.textContent=`${group.cards.length} products`;
      }
    }
    status.textContent=input.value.trim()? `Showing ${visible} of ${selectedBrand?matchingCards.length:total} matching products` : `Showing ${visible} products`;
    if(empty) empty.hidden=visible!==0;
  }
  input.addEventListener("input",update);
  update();
}
if(typeof document!=="undefined"){
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>initializeCollection(),{once:true});
  else initializeCollection();
}
