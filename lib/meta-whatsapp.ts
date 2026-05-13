import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/encryption";

const GRAPH_VERSION = process.env.META_GRAPH_VERSION || "v22.0";
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

type GraphError = {
  error?: {
    message?: string;
    code?: number;
    error_subcode?: number;
  };
};

async function readGraphJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & GraphError;
  if (!res.ok) {
    throw new Error(data.error?.message ?? `Meta Graph API error (${res.status})`);
  }
  return data;
}

export async function exchangeEmbeddedSignupCode(code: string): Promise<string> {
  const appId = process.env.NEXT_PUBLIC_META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  if (!appId || !appSecret) {
    throw new Error("Meta Embedded Signup is not configured");
  }

  const url = new URL(`${GRAPH_BASE}/oauth/access_token`);
  url.searchParams.set("client_id", appId);
  url.searchParams.set("client_secret", appSecret);
  url.searchParams.set("code", code);

  const data = await readGraphJson<{ access_token?: string }>(await fetch(url));
  if (!data.access_token) {
    throw new Error("Meta did not return an access token");
  }
  return data.access_token;
}

export async function sendMetaWhatsAppMessage(params: {
  organizationId: string;
  channelConnectionId: string;
  toPhoneE164: string;
  body: string;
}): Promise<{ sid: string }> {
  const connection = await prisma.channelConnection.findFirst({
    where: {
      id: params.channelConnectionId,
      organizationId: params.organizationId,
    },
  });

  if (!connection?.metaPhoneNumberId || !connection.metaAccessToken) {
    throw new Error("Selected Meta WhatsApp channel is not connected");
  }

  let accessToken: string;
  try {
    accessToken = decryptSecret(connection.metaAccessToken);
  } catch {
    throw new Error("Failed to read Meta WhatsApp credentials");
  }

  const to = params.toPhoneE164.replace(/^\+/, "");
  const res = await fetch(`${GRAPH_BASE}/${connection.metaPhoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: {
        preview_url: false,
        body: params.body,
      },
    }),
  });

  const data = await readGraphJson<{ messages?: { id: string }[] }>(res);
  const messageId = data.messages?.[0]?.id;
  if (!messageId) {
    throw new Error("Meta did not return a message id");
  }
  return { sid: messageId };
}
