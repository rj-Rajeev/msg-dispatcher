import { NextResponse } from "next/server";
import { z } from "zod";
import { ChannelProvider } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth, forbidden } from "@/lib/api-auth";
import { encryptSecret } from "@/lib/encryption";
import { exchangeEmbeddedSignupCode } from "@/lib/meta-whatsapp";

const schema = z.object({
  code: z.string().min(10),
  wabaId: z.string().min(2),
  phoneNumberId: z.string().min(2),
  phoneNumber: z.string().max(40).optional().nullable(),
  name: z.string().min(2).max(80).optional(),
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

  try {
    const accessToken = await exchangeEmbeddedSignupCode(parsed.data.code);
    const connection = await prisma.channelConnection.create({
      data: {
        organizationId: auth.session.user.organizationId,
        provider: ChannelProvider.META,
        name: parsed.data.name ?? "Meta WhatsApp",
        metaWabaId: parsed.data.wabaId,
        metaPhoneNumberId: parsed.data.phoneNumberId,
        metaAccessToken: encryptSecret(accessToken),
        twilioWhatsappNumber: parsed.data.phoneNumber ?? null,
        verifiedAt: new Date(),
      },
    });

    return NextResponse.json({
      connection: {
        id: connection.id,
        provider: connection.provider,
        name: connection.name,
        metaWabaId: connection.metaWabaId,
        metaPhoneNumberId: connection.metaPhoneNumberId,
        twilioWhatsappNumber: connection.twilioWhatsappNumber,
        verifiedAt: connection.verifiedAt,
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unable to connect Meta WhatsApp";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
