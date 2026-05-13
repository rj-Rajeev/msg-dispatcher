import { Worker, UnrecoverableError } from "bullmq";
import {
  CampaignStatus,
  Channel,
  MessageStatus,
  Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getRedis } from "@/lib/redis";
import { sendWhatsAppMessage } from "@/lib/whatsapp";
import { renderTemplate } from "@/services/templateRenderer";
import { normalizePhoneToE164 } from "@/lib/phone";
import {
  QUEUE_PREFIX,
  WHATSAPP_QUEUE_NAME,
} from "@/queues/whatsapp.queue";


async function maybeCompleteCampaign(campaignId: string) {
  const [remaining, failed] = await Promise.all([
    prisma.message.count({
      where: {
        campaignId,
        status: {
          in: [
            MessageStatus.PENDING,
            MessageStatus.QUEUED,
            MessageStatus.SENDING,
          ],
        },
      },
    }),
    prisma.message.count({
      where: { campaignId, status: MessageStatus.FAILED },
    }),
  ]);
  if (remaining === 0) {
    await prisma.campaign.update({
      where: { id: campaignId },
      data: { status: failed > 0 ? CampaignStatus.FAILED : CampaignStatus.COMPLETED },
    });
  }
}

async function failMessage(params: {
  messageId: string;
  campaignId: string;
  error: string;
  payload?: Prisma.InputJsonValue;
}) {
  await prisma.$transaction([
    prisma.message.update({
      where: { id: params.messageId },
      data: {
        status: MessageStatus.FAILED,
        error: params.error.slice(0, 900),
      },
    }),
    prisma.log.create({
      data: {
        messageId: params.messageId,
        event: "failed",
        payload:
          params.payload ??
          ({ error: params.error } as Prisma.InputJsonValue),
      },
    }),
  ]);
  await maybeCompleteCampaign(params.campaignId);
}

const whatsappWorker = new Worker(
  WHATSAPP_QUEUE_NAME,
  async (job) => {
    const { messageId } = job.data as { messageId: string };
    const message = await prisma.message.findUnique({
      where: { id: messageId },
      include: {
        campaign: { include: { template: true } },
        contact: true,
      },
    });

    if (!message) {
      throw new UnrecoverableError("message_not_found");
    }

    if (message.providerMessageId) {
      return;
    }

    if (
      message.status !== MessageStatus.QUEUED &&
      message.status !== MessageStatus.SENDING
    ) {
      return;
    }

    const campaign = message.campaign;
    if (!campaign) {
      throw new UnrecoverableError("campaign_missing");
    }

    if (campaign.status === CampaignStatus.PAUSED) {
      await prisma.message.update({
        where: { id: messageId },
        data: { status: MessageStatus.PENDING },
      });
      return;
    }

    if (campaign.status === CampaignStatus.DRAFT) {
      throw new UnrecoverableError("campaign_not_started");
    }

    if (campaign.status === CampaignStatus.SCHEDULED) {
      await prisma.campaign.update({
        where: { id: campaign.id },
        data: { status: CampaignStatus.RUNNING },
      });
    }

    if (message.channel !== Channel.WHATSAPP) {
      const reason = "Channel not supported by worker yet";
      await failMessage({
        messageId,
        campaignId: campaign.id,
        error: reason,
      });
      throw new UnrecoverableError(reason);
    }

    if (!campaign.template) {
      const reason = "Missing template";
      await failMessage({
        messageId,
        campaignId: campaign.id,
        error: reason,
      });
      throw new UnrecoverableError(reason);
    }

    if (!message.contact.whatsappOptIn) {
      const reason = "Contact is not opted in for WhatsApp";
      await failMessage({
        messageId,
        campaignId: campaign.id,
        error: reason,
        payload: {
          error: reason,
          contactId: message.contactId,
          phone: message.contact.phone,
        } as Prisma.InputJsonValue,
      });
      throw new UnrecoverableError(reason);
    }

    await prisma.message.update({
      where: { id: messageId },
      data: { status: MessageStatus.SENDING },
    });

    const body = renderTemplate(campaign.template.content, {
      name: message.contact.name,
      email: message.contact.email,
      phone: message.contact.phone,
    });

    try {
      const to = normalizePhoneToE164(message.contact.phone);
      const { sid } = await sendWhatsAppMessage({
        organizationId: message.organizationId,
        channelConnectionId: campaign.channelConnectionId,
        toPhoneE164: to,
        body,
      });

      await prisma.$transaction([
        prisma.message.update({
          where: { id: messageId },
          data: {
            status: MessageStatus.SENT,
            providerMessageId: sid,
            sentAt: new Date(),
            error: null,
          },
        }),
        prisma.log.create({
          data: {
            messageId,
            event: "sent",
            payload: { sid } as Prisma.InputJsonValue,
          },
        }),
      ]);
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : String(e);
      const attempts = job.opts.attempts ?? 1;
      const isFinalAttempt = job.attemptsMade + 1 >= attempts;
      if (isFinalAttempt) {
        await failMessage({
          messageId,
          campaignId: campaign.id,
          error: errMsg,
          payload: { error: errMsg, attempts: attempts } as Prisma.InputJsonValue,
        });
      } else {
        await prisma.message.update({
          where: { id: messageId },
          data: {
            status: MessageStatus.QUEUED,
            error: errMsg.slice(0, 900),
          },
        });
      }
      throw e;
    }

    await maybeCompleteCampaign(campaign.id);
  },
  {
    connection: getRedis(),
    prefix: QUEUE_PREFIX,
    limiter: { max: 2, duration: 1000 },
  }
);

whatsappWorker.on("failed", (job, err) => {
  console.error("[worker] job failed", job?.id, err);
});

whatsappWorker.on("completed", (job) => {
  console.info("[worker] completed", job.id);
});

console.info("[worker] WhatsApp worker listening", WHATSAPP_QUEUE_NAME);
