import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { ChannelProvider } from "@prisma/client";

export async function GET() {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const channels = await prisma.channelConnection.findMany({
    where: {
      organizationId: auth.session.user.organizationId,
      provider: { in: [ChannelProvider.TWILIO, ChannelProvider.META] },
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      provider: true,
      twilioSid: true,
      twilioWhatsappNumber: true,
      metaWabaId: true,
      metaPhoneNumberId: true,
      verifiedAt: true,
      createdAt: true,
    },
  });
  const admin = await prisma.user.findUnique({
    where: { id: auth.session.user.id },
    select: { phone: true },
  });

  return NextResponse.json({
    channels: channels.map((channel) => ({
      ...channel,
      adminWhatsappNumber: admin?.phone ?? null,
    })),
    connection: channels[0]
      ? { ...channels[0], adminWhatsappNumber: admin?.phone ?? null }
      : null,
  });
}
