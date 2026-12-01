import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MarketingWorkspace } from "../../../components/marketing-workspace";
import { marketingAccess } from "../../../lib/marketing-foundation";
import { verifiedPortalSession } from "../../../lib/server-session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Marketing | NovaPharm", robots: { index: false, follow: false } };

export default async function MarketingPage() {
  const session = await verifiedPortalSession({ cookieValue: (await cookies()).get("np_session")?.value ?? "" });
  const decision = marketingAccess(session);
  if (decision === "change-password") redirect("/portal/change-password/");
  if (decision !== "allow") redirect("/");
  return <MarketingWorkspace />;
}
