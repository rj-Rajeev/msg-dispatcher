import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { CampaignStatus, Channel } from "@prisma/client";
import { startCampaignForOrg } from "@/services/campaign.service";

const createSchema = z.object({
  name: z.string().min(2).max(120),
  templateId: z.string().cuid(),
  channelConnectionId: z.string().cuid(),
  contactIds: z.array(z.string().cuid()).min(1).max(5000),
  channel: z.nativeEnum(Channel).default(Channel.WHATSAPP),
  scheduledAt: z.string().max(40).optional().nullable(),
});

export async function GET() {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const campaigns = await prisma.campaign.findMany({
    where: { organizationId: auth.session.user.organizationId },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      template: { select: { name: true, status: true } },
      channelConnection: { select: { id: true, name: true, twilioWhatsappNumber: true } },
      _count: { select: { messages: true } },
    },
  });

  return NextResponse.json({ campaigns });
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const orgId = auth.session.user.organizationId;

  const template = await prisma.template.findFirst({
    where: { id: parsed.data.templateId, organizationId: orgId },
  });
  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  const channelConnection = await prisma.channelConnection.findFirst({
    where: {
      id: parsed.data.channelConnectionId,
      organizationId: orgId,
    },
  });
  if (!channelConnection) {
    return NextResponse.json({ error: "WhatsApp channel not found" }, { status: 404 });
  }
  if (
    !channelConnection.verifiedAt ||
    !channelConnection.twilioSid ||
    !channelConnection.twilioAuthToken ||
    !channelConnection.twilioWhatsappNumber
  ) {
    return NextResponse.json(
      { error: "Selected WhatsApp channel is not fully connected" },
      { status: 400 }
    );
  }

  const contacts = await prisma.contact.findMany({
    where: {
      id: { in: parsed.data.contactIds },
      organizationId: orgId,
    },
    select: { id: true, whatsappOptIn: true },
  });
  if (contacts.length !== parsed.data.contactIds.length) {
    return NextResponse.json({ error: "One or more contacts are invalid" }, { status: 400 });
  }
  if (
    parsed.data.channel === Channel.WHATSAPP &&
    contacts.some((contact) => !contact.whatsappOptIn)
  ) {
    return NextResponse.json(
      { error: "All WhatsApp contacts must be opted in before sending" },
      { status: 400 }
    );
  }

  const scheduledAt = parsed.data.scheduledAt
    ? new Date(parsed.data.scheduledAt)
    : null;
  if (scheduledAt && Number.isNaN(scheduledAt.getTime())) {
    return NextResponse.json({ error: "Invalid scheduledAt" }, { status: 400 });
  }

  const campaign = await prisma.$transaction(async (tx) => {
    const c = await tx.campaign.create({
      data: {
        organizationId: orgId,
        name: parsed.data.name,
        channel: parsed.data.channel,
        channelConnectionId: channelConnection.id,
        status: CampaignStatus.DRAFT,
        templateId: template.id,
        scheduledAt,
      },
    });
    await tx.campaignContact.createMany({
      data: contacts.map((co) => ({
        campaignId: c.id,
        contactId: co.id,
      })),
      skipDuplicates: true,
    });
    return c;
  });

  try {
    await startCampaignForOrg({
      organizationId: orgId,
      campaignId: campaign.id,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unable to enqueue campaign";
    return NextResponse.json(
      { error: msg, campaign },
      { status: msg.startsWith("Unable to enqueue") ? 503 : 400 }
    );
  }

  const queuedCampaign = await prisma.campaign.findUnique({
    where: { id: campaign.id },
  });

  return NextResponse.json({ campaign: queuedCampaign ?? campaign });
}
