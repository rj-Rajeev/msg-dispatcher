import Twilio from "twilio";
import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/encryption";
import { sendMetaWhatsAppMessage } from "@/lib/meta-whatsapp";
import { ChannelProvider } from "@prisma/client";

export type SendWhatsAppParams = {
  organizationId: string;
  channelConnectionId?: string | null;
  /** E.164 without whatsapp: prefix, e.g. +15551234567 */
  toPhoneE164: string;
  body: string;
};

function formatWhatsAppAddress(num: string): string {
  const trimmed = num.trim();
  if (trimmed.startsWith("whatsapp:")) return trimmed;
  return `whatsapp:${trimmed}`;
}

function getTwilioErrorCode(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === "number" ? code : undefined;
}

/**
 * Sends a WhatsApp session message using the organization's Twilio credentials.
 * Returns the Twilio message SID on success.
 */
export async function sendWhatsAppMessage(
  params: SendWhatsAppParams
): Promise<{ sid: string }> {
  const connection = await prisma.channelConnection.findFirst({
    where: params.channelConnectionId
      ? { id: params.channelConnectionId, organizationId: params.organizationId }
      : { organizationId: params.organizationId, provider: ChannelProvider.TWILIO },
    orderBy: params.channelConnectionId ? undefined : { createdAt: "asc" },
    select: {
      id: true,
      provider: true,
      twilioSid: true,
      twilioAuthToken: true,
      twilioWhatsappNumber: true,
      metaPhoneNumberId: true,
      metaAccessToken: true,
    },
  });

  if (!connection) throw new Error("WhatsApp channel is not connected for this organization");

  if (connection.provider === ChannelProvider.META) {
    if (!params.channelConnectionId && !connection.metaPhoneNumberId) {
      throw new Error("Meta WhatsApp requires a selected channel");
    }
    try {
      if (!connection.metaAccessToken) throw new Error("Missing Meta credentials");
      // ensure credentials can be read early
      decryptSecret(connection.metaAccessToken);
    } catch {
      throw new Error("Failed to read Meta WhatsApp credentials");
    }
    return sendMetaWhatsAppMessage({
      organizationId: params.organizationId,
      channelConnectionId: params.channelConnectionId ?? connection.id,
      toPhoneE164: params.toPhoneE164,
      body: params.body,
    });
  }

  if (!connection.twilioSid || !connection.twilioAuthToken || !connection.twilioWhatsappNumber) {
    console.error("[whatsapp] NO_CHANNEL", { organizationId: params.organizationId });
    throw new Error("Twilio WhatsApp is not connected for this organization");
  }

  let authToken: string;
  try {
    authToken = decryptSecret(connection.twilioAuthToken);
  } catch (e) {
    console.error("[whatsapp] decrypt failed", { organizationId: params.organizationId, e });
    throw new Error("Failed to read Twilio credentials");
  }

  const client = Twilio(connection.twilioSid, authToken);
  const from = formatWhatsAppAddress(connection.twilioWhatsappNumber);
  const to = formatWhatsAppAddress(params.toPhoneE164);

  try {
    const message = await client.messages.create({ from, to, body: params.body });
    console.info("[whatsapp] sent", { organizationId: params.organizationId, from, sid: message.sid, status: message.status });
    return { sid: message.sid };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (getTwilioErrorCode(e) === 63007) {
      throw new Error(
        `Twilio rejected the selected WhatsApp channel ${from}. Add and approve this number as a WhatsApp sender in Twilio, then try the campaign again.`
      );
    }
    console.error("[whatsapp] twilio error", { organizationId: params.organizationId, from, error: msg });
    throw e instanceof Error ? e : new Error(msg);
  }
}

export async function verifyTwilioCredentials(input: {
  accountSid: string;
  authToken: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const client = Twilio(input.accountSid, input.authToken);
    try {
      await client.api.v2010.accounts(input.accountSid).fetch();
    } catch {
      await client.messages.list({ limit: 1 });
    }
    return { ok: true };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Invalid Twilio credentials";
    return { ok: false, error: msg };
  }
}
