"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { CampaignStatus } from "@prisma/client";
import { Pause, Play, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";

type CampaignRow = {
  id: string;
  name: string;
  status: CampaignStatus;
  channel: string;
  createdAt: string;
  template: { name: string; status: string } | null;
  channelConnection: { id: string; name: string; twilioWhatsappNumber: string | null } | null;
  _count: { messages: number };
};

const createSchema = z.object({
  name: z.string().min(2),
  templateId: z.string().min(1),
  channelConnectionId: z.string().min(1),
  scheduledAt: z.string().optional(),
});

type CreateValues = z.infer<typeof createSchema>;

function statusVariant(status: CampaignStatus) {
  switch (status) {
    case "RUNNING":
      return "success" as const;
    case "FAILED":
    case "PAUSED":
      return "warning" as const;
    case "COMPLETED":
      return "default" as const;
    default:
      return "secondary" as const;
  }
}

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [templates, setTemplates] = useState<{ id: string; name: string }[]>([]);
  const [channels, setChannels] = useState<
    { id: string; name: string; twilioWhatsappNumber: string | null; verifiedAt: string | null }[]
  >([]);
  const [contacts, setContacts] = useState<
    { id: string; name: string | null; phone: string; whatsappOptIn: boolean }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [starting, setStarting] = useState<Record<string, boolean>>({});
  const [pausing, setPausing] = useState<Record<string, boolean>>({});
  const [selectedContacts, setSelectedContacts] = useState<Record<string, boolean>>({});

  const form = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: "", templateId: "", channelConnectionId: "", scheduledAt: "" },
  });

  const selectedIds = useMemo(
    () => Object.entries(selectedContacts).filter(([, v]) => v).map(([id]) => id),
    [selectedContacts]
  );

  async function refresh() {
    setLoading(true);
    try {
      const [cRes, tRes, chRes, ctRes] = await Promise.all([
        fetch("/api/campaigns"),
        fetch("/api/templates"),
        fetch("/api/channels"),
        fetch("/api/contacts?limit=500"),
      ]);
      const cJson = await cRes.json();
      const tJson = await tRes.json();
      const chJson = await chRes.json();
      const ctJson = await ctRes.json();
      if (cRes.ok) setCampaigns(cJson.campaigns);
      if (tRes.ok) setTemplates(tJson.templates);
      if (chRes.ok) setChannels(chJson.channels ?? []);
      if (ctRes.ok) setContacts(ctJson.contacts);
    } catch {
      toast.error("Unable to load campaigns");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      try {
        const ctRes = await fetch("/api/contacts?limit=500");
        const ctJson = await ctRes.json();
        if (ctRes.ok && Array.isArray(ctJson.contacts)) {
          setContacts(ctJson.contacts);
        } else {
          toast.error("Could not load contacts");
        }
      } catch {
        toast.error("Could not load contacts");
      }
    })();
  }, [open]);

  async function onCreate(values: CreateValues) {
    if (!selectedIds.length) {
      toast.error("Select at least one contact");
      return;
    }
    if (!values.channelConnectionId) {
      toast.error("Choose a WhatsApp channel");
      return;
    }
    const payload = {
      name: values.name,
      templateId: values.templateId,
      channelConnectionId: values.channelConnectionId,
      contactIds: selectedIds,
      scheduledAt: values.scheduledAt ? new Date(values.scheduledAt).toISOString() : null,
    };
    try {
      setCreating(true);
      const res = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(typeof data.error === "string" ? data.error : "Unable to create campaign");
      return;
    }
    toast.success("Campaign queued");
    setOpen(false);
    form.reset();
    setSelectedContacts({});
    await refresh();
    } finally {
      setCreating(false);
    }
  }

  async function startCampaign(id: string) {
    setStarting((s) => ({ ...s, [id]: true }));
    try {
      const res = await fetch("/api/campaigns/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campaignId: id }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? "Unable to start");
      return;
    }
    toast.success("Queued for sending");
    await refresh();
    } finally {
      setStarting((s) => ({ ...s, [id]: false }));
    }
  }

  async function pauseCampaign(id: string) {
    setPausing((s) => ({ ...s, [id]: true }));
    try {
      const res = await fetch("/api/campaigns/pause", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campaignId: id }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? "Unable to pause");
      return;
    }
    toast.success("Campaign paused");
    await refresh();
    } finally {
      setPausing((s) => ({ ...s, [id]: false }));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-semibold text-white">Campaigns</h2>
          <p className="text-sm text-muted-foreground">
            Campaigns enqueue through BullMQ; nothing sends inline from API routes.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="rounded-xl">
              <Plus className="mr-2 h-4 w-4" />
              New campaign
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create campaign</DialogTitle>
              <DialogDescription>
                Pick a template, audience, and optional schedule. Sending starts after the campaign
                is created.
              </DialogDescription>
            </DialogHeader>
            <form className="space-y-4" onSubmit={form.handleSubmit(onCreate)}>
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" {...form.register("name")} />
              </div>
              <div className="space-y-2">
                <Label>Template</Label>
                <Select onValueChange={(v) => form.setValue("templateId", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose template" />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>WhatsApp channel</Label>
                <Select onValueChange={(v) => form.setValue("channelConnectionId", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose channel" />
                  </SelectTrigger>
                  <SelectContent>
                    {channels.map((channel) => (
                      <SelectItem key={channel.id} value={channel.id}>
                        {channel.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="scheduledAt">Schedule (optional)</Label>
                <Input id="scheduledAt" type="datetime-local" {...form.register("scheduledAt")} />
              </div>
              <div className="space-y-2">
                <Label>Contacts</Label>
                <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-white/10 bg-black/20 p-3 text-sm">
                  {contacts.length === 0 ? (
                    <p className="text-muted-foreground">No contacts yet — upload a CSV first.</p>
                  ) : (
                    contacts.map((c) => (
                      <label key={c.id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          className="accent-indigo-500"
                          disabled={!c.whatsappOptIn}
                          checked={Boolean(selectedContacts[c.id])}
                          onChange={(e) =>
                            setSelectedContacts((prev) => ({
                              ...prev,
                              [c.id]: e.target.checked,
                            }))
                          }
                        />
                        <span className="text-white">{c.name ?? "Unnamed"}</span>
                        <span className="text-xs text-muted-foreground">{c.phone}</span>
                        {!c.whatsappOptIn && (
                          <span className="text-xs text-amber-300">No opt-in</span>
                        )}
                      </label>
                    ))
                  )}
                </div>
              </div>
              <Button type="submit" className="w-full rounded-xl">
                Create and queue
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Active programs</CardTitle>
          <CardDescription>
            Statuses update as workers process the queue and Twilio webhooks arrive.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : campaigns.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-10 text-center text-sm text-muted-foreground">
              No campaigns yet. Create a template and upload contacts to get started.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Template</TableHead>
                  <TableHead>Channel</TableHead>
                  <TableHead>Messages</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {campaigns.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium text-white">{c.name}</TableCell>
                    <TableCell className="text-muted-foreground">{c.template?.name ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {c.channelConnection?.name ?? "n/a"}
                    </TableCell>
                    <TableCell>{c._count.messages}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(c.status)}>{c.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          className="rounded-lg"
                          disabled={
                            c.status === "RUNNING" ||
                            c.status === "SCHEDULED" ||
                            c.status === "COMPLETED"
                          }
                          loading={Boolean(starting[c.id])}
                          onClick={() => void startCampaign(c.id)}
                        >
                          <Play className="mr-1 h-3.5 w-3.5" />
                          Start
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-lg"
                          disabled={c.status !== "RUNNING" && c.status !== "SCHEDULED"}
                          loading={Boolean(pausing[c.id])}
                          onClick={() => void pauseCampaign(c.id)}
                        >
                          <Pause className="mr-1 h-3.5 w-3.5" />
                          Pause
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
