import type { PortalUser } from "./gateway";

export const marketingRoute = "/admin/marketing/";
export const marketingModules = [
  ["Campaign Manager", "Prepare a campaign brief and proposed UTC schedule."],
  ["Email Studio", "Compose and preview branded plain-text content."],
  ["Audience Manager", "Requires a verified, consent-only audience source."],
  ["Consent Registry", "Requires persistent evidence and withdrawal history."],
  ["Marketing Automation", "Requires a separately authorised scheduler and worker."],
  ["Product Integration", "Requires checkout-eligible catalogue and current price evidence."],
  ["Stripe Integration", "Requires reconciled payment attribution, not estimated revenue."],
  ["Coupon Management", "Requires verified active promotion rules."],
  ["Subscription Management", "Requires unauthenticated signed opt-out and immediate suppression."],
  ["Deliverability Centre", "Requires SES event ingestion and suppression reconciliation."],
  ["Marketing Analytics", "Requires verified event and order data."],
  ["Approval Centre", "Prepare a review package; no live approval or release authority."],
] as const;

export function marketingAccess(user: PortalUser | null): "deny" | "change-password" | "allow" {
  if (!user || !Array.isArray(user.accessScopes) || !user.accessScopes.includes("admin") || user.accessType === "customer") return "deny";
  return user.mustChangePassword ? "change-password" : "allow";
}

export type MarketingDraft = Readonly<{
  title: string;
  subject: string;
  body: string;
  scheduledUtc: string;
  audience: "explicit-opt-in";
}>;

export const initialDraft: MarketingDraft = {
  title: "Nutraxin welcome collection",
  subject: "Discover Nutraxin at NovaPharm Healthcare",
  body: "Discover our range of health and wellbeing products at https://novapharmhealthcare.com. Explore our collection and check current offers on our website.",
  scheduledUtc: "",
  audience: "explicit-opt-in",
};

export function validateDraft(draft: MarketingDraft): string[] {
  const errors: string[] = [];
  if (!draft.title.trim() || draft.title.length > 120) errors.push("Enter a campaign title of 1–120 characters.");
  if (!draft.subject.trim() || draft.subject.length > 150 || /[\r\n]/u.test(draft.subject)) errors.push("Enter a single-line subject of 1–150 characters.");
  if (!draft.body.trim() || draft.body.length > 10000) errors.push("Enter campaign body text of 1–10,000 characters.");
  if (draft.audience !== "explicit-opt-in") errors.push("Only explicit marketing opt-in is eligible.");
  if (draft.scheduledUtc && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u.test(draft.scheduledUtc) || !Number.isFinite(Date.parse(draft.scheduledUtc)))) errors.push("Use a UTC timestamp (YYYY-MM-DDTHH:MM:SSZ).");
  return errors;
}

/** Draft export is deliberately not a send request or an approval record. */
export function reviewPackage(draft: MarketingDraft) {
  if (validateDraft(draft).length) throw new Error("Invalid marketing draft");
  return {
    schema: "novapharm-marketing-review-v1",
    status: "draft_not_approved",
    liveSendingEnabled: false,
    draft: { ...draft },
    requiredEvidence: [
      "AWS marketing use-case approval",
      "Persistent consent and withdrawal records",
      "Working unsubscribe and complaint suppression",
      "Authorised independent campaign review",
      "Verified catalogue, pricing and promotional claims",
      "Tested dedicated SES configuration and quota controls",
    ],
  } as const;
}

/** No worker or delivery API may be connected to this foundation. */
export function marketingReleaseState() {
  return { allowed: false, reason: "Marketing delivery not implemented; AWS approval and operational acceptance required." } as const;
}
