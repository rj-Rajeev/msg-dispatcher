import { prisma } from "@/lib/prisma";
import { MessageStatus, Prisma } from "@prisma/client";
import { subDays } from "date-fns";

export async function getOrgMessagingStats(organizationId: string) {
  const since = subDays(new Date(), 14);

  const [
    campaigns,
    messagesSent,
    delivered,
    failed,
    recentCampaigns,
    daily,
  ] = await Promise.all([
    prisma.campaign.count({ where: { organizationId } }),
    prisma.message.count({
      where: {
        organizationId,
        status: { in: [MessageStatus.SENT, MessageStatus.DELIVERED, MessageStatus.READ] },
      },
    }),
    prisma.message.count({
      where: {
        organizationId,
        status: { in: [MessageStatus.DELIVERED, MessageStatus.READ] },
      },
    }),
    prisma.message.count({
      where: { organizationId, status: MessageStatus.FAILED },
    }),
    prisma.campaign.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 6,
      include: { _count: { select: { messages: true } } },
    }),
    prisma.$queryRaw<
      { day: Date; delivered: bigint; failed: bigint; sent: bigint }[]
    >(Prisma.sql`
      select date_trunc('day', m."createdAt") as day,
        sum(case when m.status in ('DELIVERED','READ') then 1 else 0 end) as delivered,
        sum(case when m.status = 'FAILED' then 1 else 0 end) as failed,
        sum(case when m.status = 'SENT' then 1 else 0 end) as sent
      from "Message" m
      where m."organizationId" = ${organizationId}
        and m."createdAt" >= ${since}
      group by 1
      order by 1 asc
    `),
  ]);

  const denom = messagesSent + failed;
  const deliveryRate = denom === 0 ? 0 : Math.round((delivered / denom) * 1000) / 10;

  return {
    totals: {
      campaigns,
      messagesSent,
      delivered,
      failed,
      deliveryRate,
    },
    recentCampaigns,
    series: daily.map((d) => ({
      day: d.day,
      delivered: Number(d.delivered),
      failed: Number(d.failed),
      sent: Number(d.sent),
    })),
  };
}
