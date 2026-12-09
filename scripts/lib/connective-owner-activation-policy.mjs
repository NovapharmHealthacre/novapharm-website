// Standing internal commercial instruction, confirmed 9 December 2026.
// This policy is a ceiling on otherwise qualified evidence, not evidence itself.
export const CONNECTIVE_OWNER_POLICY=Object.freeze({
 agreementId:"NPH-CP-MSA-2026-001",
 ownerPrincipal:"NovapharmHealthacre",
 catalogueScope:395,
 paymentActivationScope:376,
 territory:"UK",
 contractualApprovalExpiry:1859327999, // 2028-12-01T23:59:59Z
 maxSupplierBackedOrderCapacity:1000,
 targetDispatchBusinessDays:3,
 standardVatBasisPoints:2000,
 statutoryVatExceptionsRequireVerification:true,
 fullRefundIfUnfulfillable:true,
 medicinesExcluded:true,
 ownerAttestsSupplierCommitment:true,
 ownerApprovesProposedRetailPrices:true,
 ownerAttestsCommercialImageRights:true,
 externalSupplierAuthenticationProvided:false,
 productionAuthorizedByPolicyAlone:false
});

// Owner scope reduction, 9 December 2026. These references remain held even
// if an authenticated batch later includes them. Re-entry needs a separate reviewed decision.
export const CONNECTIVE_PAYMENT_SCOPE_EXCLUSIONS=Object.freeze(["4004148013157","4030300023108","4030300573016","5000174012620","5000174929591","5011321311664","5011321365353","5013965704666","8006540616048","8700216181655","8700216433242","8700216433280","8700216433303","8700216436342","8700216455152","8700216480444","8700216487009","8700216909273","8700216909488"]);
export const isConnectivePaymentExcluded=gtin=>CONNECTIVE_PAYMENT_SCOPE_EXCLUSIONS.includes(gtin);
