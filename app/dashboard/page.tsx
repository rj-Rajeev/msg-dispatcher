import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getOrgMessagingStats } from "@/services/orgStats";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DeliveryChart } from "@/components/dashboard/delivery-chart";
import { prisma } from "@/lib/prisma";
import { whatsappQueue } from "@/queues/whatsapp.queue";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.organizationId) redirect("/auth/signin");

  let queueCounts: Record<string, number> = {
    waiting: 0,
    active: 0,
    delayed: 0,
    completed: 0,
    failed: 0,
    paused: 0,
  };
  if (process.env.REDIS_URL) {
    try {
      queueCounts = await whatsappQueue.getJobCounts();
    } catch {
      // Redis may be unavailable locally.
    }
  }

  const [stats, connection] = await Promise.all([
    getOrgMessagingStats(session.user.organizationId),
    prisma.channelConnection.findFirst({
      where: { organizationId: session.user.organizationId },
      select: { twilioWhatsappNumber: true, verifiedAt: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Campaigns"
          value={stats.totals.campaigns}
          hint="All-time campaigns"
        />
        <MetricCard
          label="Messages sent"
          value={stats.totals.messagesSent}
          hint="Sent, delivered, or read"
        />
        <MetricCard
          label="Delivery rate"
          value={`${stats.totals.deliveryRate}%`}
          hint="Delivered / (sent + failed)"
        />
        <MetricCard label="Failed" value={stats.totals.failed} hint="Across all campaigns" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Delivery trend</CardTitle>
              <p className="text-sm text-muted-foreground">Last 14 days by day</p>
            </div>
            <Badge variant="secondary">Live</Badge>
          </CardHeader>
          <CardContent className="h-[320px]">
            <DeliveryChart data={stats.series} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Queue health</CardTitle>
            <p className="text-sm text-muted-foreground">BullMQ · whatsappQueue</p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <QueueRow label="Waiting" value={queueCounts.waiting ?? 0} />
            <QueueRow label="Active" value={queueCounts.active ?? 0} />
            <QueueRow label="Delayed" value={queueCounts.delayed ?? 0} />
            <QueueRow label="Completed" value={queueCounts.completed ?? 0} />
            <QueueRow label="Failed" value={queueCounts.failed ?? 0} />
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-muted-foreground">
              Workers are rate limited to ~2 msg/sec with exponential backoff and up to three retries
              after the first attempt.
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent campaigns</CardTitle>
            <p className="text-sm text-muted-foreground">Latest activity in your workspace</p>
          </div>
          <Badge variant="outline">
            {connection?.twilioWhatsappNumber ? "WhatsApp connected" : "Connect Twilio"}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-3">
          {stats.recentCampaigns.length === 0 ? (
            <EmptyState
              title="No campaigns yet"
              body="Create a template, import contacts, then launch your first WhatsApp campaign."
            />
          ) : (
            stats.recentCampaigns.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3"
              >
                <div>
                  <div className="font-medium text-white">{c.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {c._count.messages} messages · {c.status}
                  </div>
                </div>
                <Badge variant="secondary">{c.status}</Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-semibold text-white">{value}</div>
        <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

function QueueRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-white/5 px-3 py-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono text-sm text-white">{value}</span>
    </div>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-8 text-center">
      <div className="text-sm font-semibold text-white">{title}</div>
      <p className="mt-2 text-sm text-muted-foreground">{body}</p>
    </div>
  );
}
