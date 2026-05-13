import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/api-auth";
import { startCampaignForOrg } from "@/services/campaign.service";

const schema = z.object({
  campaignId: z.string().cuid(),
});

export async function POST(req: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    await startCampaignForOrg({
      organizationId: auth.session.user.organizationId,
      campaignId: parsed.data.campaignId,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unable to start campaign";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
