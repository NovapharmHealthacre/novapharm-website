import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { stageNutraxinWithdrawal } from "./lib/nutraxin-public-withdrawal.mjs";
test("withdrawal removes 27 public catalogue and B2B surfaces, leaves unrelated services and rejects leaked branding",()=>{
 const temp=mkdtempSync(join(tmpdir(),"np-withdrawal-"));
 try{
  const root=join(temp,"source"),out=join(temp,"output");
  const write=(base,path,value)=>{const target=join(base,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,typeof value==="string"?value:JSON.stringify(value));};
  const products=Array.from({length:19},(_,i)=>({sku:"NUT-UK-"+i,slug:"item-"+i,available_to_sell:false,ordering_enabled:false,name:"Nutraxin",pack:"Original",image:"/assets/media/products/nutraxin/example.png"}));
  const categories=Array.from({length:5},(_,i)=>({slug:"category-"+i}));
  write(root,"assets/data/nutraxin-retail-catalogue.json",{products});
  write(root,"assets/data/nutraxin-uk-category-intents.json",{categories});
  write(out,"assets/data/nutraxin-retail-catalogue.json",{products,checkout_enabled:true});
  write(out,"assets/data/commerce-marketplace.json",{products:Array.from({length:373},(_,i)=>({brand:"ESCO",sku:"ESCO-"+i}))});
  write(out,"shopping/nutraxin-uk.tsv","id\ttitle\n");
  write(out,"assets/media/products/nutraxin/example.png","synthetic");
  write(out,"assets/media/brands/nutraxin.png","synthetic");
  const routes=["products/nutraxin","product-portfolio/nutraxin","products/nutraxin/order-request",...products.map(p=>"products/nutraxin/"+p.slug),...categories.map(c=>"products/nutraxin/"+c.slug)];
  for(const route of routes){write(out,route+"/index.html","Nutraxin old page");write(out,route+"/index.txt","old hydration");}
  for(const route of ["products/nutraxin/bag","products/nutraxin/account","products/track","products/health-and-wellbeing","products/esco"])write(out,route+"/index.html","Shared service");
  const other='<a href="https://novapharmhealthcare.com.example/products/nutraxin/">External</a>';
  write(out,"index.html",'<a href="/products/nutraxin/">Old brand</a><a href="/products/esco/">Retained</a>'+other);
  write(out,"sitemap.xml",'<urlset><url><loc>https://novapharmhealthcare.com/products/nutraxin/</loc></url><url><loc>https://novapharmhealthcare.com/products/esco/</loc></url></urlset>');
  const result=stageNutraxinWithdrawal(root,out,"a".repeat(40));
  assert.equal(result.withdrawnRoutes,27);
  for(const route of routes){const html=readFileSync(join(out,route,"index.html"),"utf8");assert.match(html,/noindex, nofollow/);assert.doesNotMatch(html,/Nutraxin/);assert(!existsSync(join(out,route,"index.txt")));}
  assert(!existsSync(join(out,"assets/media/products/nutraxin")));
  assert(!existsSync(join(out,"assets/media/brands/nutraxin.png")));
  assert.equal(readFileSync(join(out,"products/nutraxin/bag/index.html"),"utf8"),"Shared service");
  assert.equal(readFileSync(join(out,"index.html"),"utf8"),'<a href="/products/esco/">Retained</a>'+other);
  assert.match(readFileSync(join(out,"sitemap.xml"),"utf8"),/products\/esco/);
  assert.doesNotMatch(readFileSync(join(out,"sitemap.xml"),"utf8"),/products\/nutraxin/);
  assert.equal(JSON.parse(readFileSync(join(root,"assets/data/nutraxin-retail-catalogue.json"),"utf8")).products[0].name,"Nutraxin");
  assert(JSON.parse(readFileSync(join(out,"assets/data/nutraxin-retail-catalogue.json"),"utf8")).products.every(p=>p.image===""&&p.retail_price_pence===null));
  write(out,"index.html",'<img src="/assets/media/brands/nutraxin.png">');
  assert.throws(()=>stageNutraxinWithdrawal(root,out,"a".repeat(40)),/Unresolved withdrawn media/);
 } finally {rmSync(temp,{recursive:true,force:true});}
});
