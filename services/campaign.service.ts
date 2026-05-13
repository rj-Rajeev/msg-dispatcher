import { CampaignStatus, MessageStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { whatsappQueue } from "@/queues/whatsapp.queue";

export async function startCampaignForOrg(params: {
  organizationId: string;
  campaignId: string;
}) {
  const campaign = await prisma.campaign.findFirst({
    where: {
      id: params.campaignId,
      organizationId: params.organizationId,
    },
    include: {
      template: true,
      contacts: { include: { contact: true } },
    },
  });

  if (!campaign) throw new Error("Campaign not found");
  if (campaign.status === CampaignStatus.COMPLETED) {
    throw new Error("Campaign is already completed");
  }
  if (!campaign.templateId || !campaign.template) {
    throw new Error("Campaign needs a template");
  }
  if (campaign.contacts.length === 0) {
    throw new Error("Campaign has no contacts");
  }
  if (!campaign.channelConnectionId) {
    throw new Error("Campaign needs a WhatsApp channel");
  }

  const now = new Date();
  const isScheduled = Boolean(campaign.scheduledAt && campaign.scheduledAt > now);
  const delayMs =
    isScheduled && campaign.scheduledAt
      ? Math.max(0, campaign.scheduledAt.getTime() - now.getTime())
      : 0;
  const nextCampaignStatus = isScheduled
    ? CampaignStatus.SCHEDULED
    : CampaignStatus.RUNNING;

  await prisma.$transaction(async (tx) => {
    await tx.campaign.update({ where: { id: campaign.id }, data: { status: nextCampaignStatus } });

    const contactIds = campaign.contacts.map((c) => c.contactId);
    const existing = await tx.message.findMany({
      where: { campaignId: campaign.id, contactId: { in: contactIds } },
      select: { contactId: true },
    });
    const existingSet = new Set(existing.map((e) => e.contactId));
    const toCreate = campaign.contacts.filter((c) => !existingSet.has(c.contactId));

    if (toCreate.length > 0) {
      await tx.message.createMany({
        data: toCreate.map((row) => ({
          campaignId: campaign.id,
          contactId: row.contactId,
          organizationId: params.organizationId,
          channel: campaign.channel,
          status: MessageStatus.QUEUED,
        })),
        skipDuplicates: true,
      });

      const created = await tx.message.findMany({
        where: { campaignId: campaign.id, contactId: { in: toCreate.map((r) => r.contactId) } },
        select: { id: true },
      });

      if (created.length > 0) {
        await tx.log.createMany({
          data: created.map((m) => ({
            messageId: m.id,
            event: "queued",
            payload: { campaignId: campaign.id } as Prisma.InputJsonValue,
          })),
        });
      }
    }

    if (campaign.status === CampaignStatus.PAUSED || campaign.status === CampaignStatus.FAILED) {
      await tx.message.updateMany({
        where: {
          campaignId: campaign.id,
          status: { in: [MessageStatus.PENDING, MessageStatus.FAILED] },
          sentAt: null,
          providerMessageId: null,
        },
        data: { status: MessageStatus.QUEUED, error: null },
      });
    }
  });

  const toEnqueue = await prisma.message.findMany({
    where: {
      campaignId: campaign.id,
      status: MessageStatus.QUEUED,
      sentAt: null,
      providerMessageId: null,
    },
    select: { id: true },
  });

  if (toEnqueue.length === 0) {
    const [remaining, failed] = await Promise.all([
      prisma.message.count({
        where: {
          campaignId: campaign.id,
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
        where: { campaignId: campaign.id, status: MessageStatus.FAILED },
      }),
    ]);

    if (remaining === 0) {
      await prisma.campaign.update({
        where: { id: campaign.id },
        data: { status: failed > 0 ? CampaignStatus.FAILED : CampaignStatus.COMPLETED },
      });
    }
    return;
  }

  try {
    await Promise.all(
      toEnqueue.map((m) =>
        whatsappQueue.add(
          "send",
          { messageId: m.id },
          {
            jobId: `msg-${m.id}`,
            delay: delayMs,
          }
        )
      )
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await prisma.$transaction([
      prisma.campaign.update({
        where: { id: campaign.id },
        data: { status: CampaignStatus.FAILED },
      }),
      prisma.message.updateMany({
        where: {
          campaignId: campaign.id,
          status: MessageStatus.QUEUED,
          providerMessageId: null,
          sentAt: null,
        },
        data: {
          status: MessageStatus.PENDING,
          error: `Queue enqueue failed: ${msg}`.slice(0, 900),
        },
      }),
    ]);
    throw new Error(`Unable to enqueue campaign messages: ${msg}`);
  }
}

export async function pauseCampaignForOrg(params: {
  organizationId: string;
  campaignId: string;
}) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: params.campaignId, organizationId: params.organizationId },
  });
  if (!campaign) throw new Error("Campaign not found");
  if (
    campaign.status !== CampaignStatus.RUNNING &&
    campaign.status !== CampaignStatus.SCHEDULED
  ) {
    throw new Error("Campaign cannot be paused from this state");
  }

  await prisma.campaign.update({
    where: { id: campaign.id },
    data: { status: CampaignStatus.PAUSED },
  });

  const waiting = await whatsappQueue.getJobs(["waiting", "delayed"], 0, 5000);
  for (const job of waiting) {
    const data = job.data as { messageId?: string };
    if (!data.messageId) continue;
    const msg = await prisma.message.findUnique({
      where: { id: data.messageId },
      select: { campaignId: true, status: true },
    });
    if (msg?.campaignId === campaign.id && msg.status === MessageStatus.QUEUED) {
      try {
        await job.remove();
      } catch {
        // Already removed or active.
      }
      await prisma.message.update({
        where: { id: data.messageId },
        data: { status: MessageStatus.PENDING },
      });
    }
  }
}
