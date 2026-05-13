import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { getOrgMessagingStats } from "@/services/orgStats";

export async function GET() {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const stats = await getOrgMessagingStats(auth.session.user.organizationId);
  return NextResponse.json(stats);
}
