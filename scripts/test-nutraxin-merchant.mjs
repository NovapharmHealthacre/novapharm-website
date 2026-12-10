import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {merchantSaleReady,nutraxinDeliveredTotal} from "../assets/js/nutraxin-retail-store.js";
import {sourceWithdrawal} from "./lib/verify-nutraxin-withdrawal.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const facts=sourceWithdrawal(root);
test("nineteen unique governed SKU and GTIN records remain disabled; merchant feed has zero offers",()=>{
  assert.equal(facts.disabledSkus,19);
  assert.equal(facts.merchantRows,0);
  for(const p of facts.catalogue.products){
    assert.equal(merchantSaleReady(p,facts.catalogue),false);
    assert.equal(nutraxinDeliveredTotal(p,1,facts.catalogue),null);
  }
});
test("withdrawal does not remove the shared bag, account, or published customer return rights",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  assert.match(read("products/nutraxin/bag/index.html"),/data-nx-public-bag/);
  assert.match(read("products/nutraxin/account/index.html"),/data-nx-account-orders/);
  assert.match(read("legal/returns/index.html"),/refund|return/i);
  assert.equal(facts.routes.length,27);
});
