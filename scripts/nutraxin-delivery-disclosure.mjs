import { readFileSync } from "node:fs";

const retail = JSON.parse(readFileSync(new URL("../assets/data/nutraxin-retail-catalogue.json", import.meta.url), "utf8"));
const deliveryPence = retail.provisional_uk_delivery_charge_pence;

// Do not advertise a charge from an unapproved or unavailable retail revision.
export const nutraxinDeliveryDisclosure =
  retail.currency === "GBP" && retail.price_authority === "approved_consumer_retail" &&
  retail.delivery_verified === true && Number.isSafeInteger(deliveryPence) && deliveryPence > 0
    ? "Standard UK delivery for Nutraxin is £" + (deliveryPence / 100).toFixed(2) + " per eligible order."
    : "Check the Nutraxin delivery policy and Bag for current UK delivery terms.";
