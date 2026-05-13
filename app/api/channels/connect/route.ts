import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth, forbidden } from "@/lib/api-auth";
import { encryptSecret } from "@/lib/encryption";
import { ChannelProvider } from "@prisma/client";
import { verifyTwilioCredentials } from "@/lib/whatsapp";
import { normalizePhoneToE164 } from "@/lib/phone";

const schema = z.object({
  name: z.string().min(2).max(80),
  twilioSid: z.string().min(10).max(64),
  twilioAuthToken: z.string().min(10).max(128),
  twilioWhatsappNumber: z.string().min(8).max(40),
  adminWhatsappNumber: z.string().min(8).max(40).optional(),
});

export async function POST(req: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;
  if (auth.session.user.role !== "ADMIN") return forbidden();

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

  const verify = await verifyTwilioCredentials({
    accountSid: parsed.data.twilioSid,
    authToken: parsed.data.twilioAuthToken,
  });
  if (!verify.ok) {
    return NextResponse.json({ error: verify.error }, { status: 400 });
  }

  const enc = encryptSecret(parsed.data.twilioAuthToken);
  const senderNumber = normalizePhoneToE164(parsed.data.twilioWhatsappNumber);
  const adminWhatsappNumber = parsed.data.adminWhatsappNumber
    ? normalizePhoneToE164(parsed.data.adminWhatsappNumber)
    : null;

  const connection = await prisma.$transaction(async (tx) => {
    const created = await tx.channelConnection.create({
      data: {
        organizationId: auth.session.user.organizationId,
        name: parsed.data.name,
        provider: ChannelProvider.TWILIO,
        twilioSid: parsed.data.twilioSid,
        twilioAuthToken: enc,
        twilioWhatsappNumber: senderNumber,
        verifiedAt: new Date(),
      },
    });
    if (adminWhatsappNumber) {
      await tx.user.update({
        where: { id: auth.session.user.id },
        data: { phone: adminWhatsappNumber },
      });
    }
    return created;
  });

  return NextResponse.json({
    connection: {
      id: connection.id,
      name: connection.name,
      twilioSid: connection.twilioSid,
      twilioWhatsappNumber: connection.twilioWhatsappNumber,
      adminWhatsappNumber,
      verifiedAt: connection.verifiedAt,
    },
  });
}
