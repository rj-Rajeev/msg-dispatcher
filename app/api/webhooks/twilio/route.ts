import { NextResponse } from "next/server";
import twilio from "twilio";
import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/encryption";
import { ChannelProvider, MessageStatus, Prisma } from "@prisma/client";

function mapTwilioStatus(status: string | undefined): MessageStatus | null {
  switch ((status ?? "").toLowerCase()) {
    case "queued":
      return MessageStatus.QUEUED;
    case "sent":
      return MessageStatus.SENT;
    case "delivered":
      return MessageStatus.DELIVERED;
    case "read":
      return MessageStatus.READ;
    case "failed":
    case "undelivered":
      return MessageStatus.FAILED;
    default:
      return null;
  }
}

export async function POST(req: Request) {
  const signature = req.headers.get("x-twilio-signature");
  const rawBody = await req.text();
  const params = Object.fromEntries(new URLSearchParams(rawBody));

  const accountSid = params.AccountSid;
  if (!accountSid || !signature) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const connection = await prisma.channelConnection.findFirst({
    where: {
      provider: ChannelProvider.TWILIO,
      twilioSid: accountSid,
    },
  });

  if (!connection?.twilioAuthToken) {
    return NextResponse.json({ ok: true });
  }

  let authToken: string;
  try {
    authToken = decryptSecret(connection.twilioAuthToken);
  } catch {
    return NextResponse.json({ error: "Unable to read credentials" }, { status: 500 });
  }

  const publicBase =
    process.env.TWILIO_WEBHOOK_BASE_URL ?? process.env.AUTH_URL ?? "http://localhost:3000";
  const url = `${publicBase.replace(/\/$/, "")}/api/webhooks/twilio`;

  const valid = twilio.validateRequest(authToken, signature, url, params);
  if (!valid) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
  }

  const messageSid = params.MessageSid ?? params.SmsSid;
  const status = mapTwilioStatus(params.MessageStatus ?? params.SmsStatus);

  if (!messageSid) {
    return NextResponse.json({ ok: true });
  }

  const message = await prisma.message.findFirst({
    where: { providerMessageId: messageSid },
  });

  if (!message) {
    return NextResponse.json({ ok: true });
  }

  if (status) {
    await prisma.$transaction([
      prisma.message.update({
        where: { id: message.id },
        data: {
          status,
          error:
            status === MessageStatus.FAILED
              ? (params.ErrorMessage ?? params.ErrorCode ?? "delivery_failed").slice(0, 900)
              : null,
        },
      }),
      prisma.log.create({
        data: {
          messageId: message.id,
          event: `twilio:${(params.MessageStatus ?? params.SmsStatus ?? "unknown").toLowerCase()}`,
          payload: params as unknown as Prisma.InputJsonValue,
        },
      }),
    ]);
  }

  return NextResponse.json({ ok: true });
}
