"use client";

import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const schema = z.object({
  name: z.string().min(2),
  twilioSid: z.string().min(10),
  twilioAuthToken: z.string().min(10),
  twilioWhatsappNumber: z.string().min(8),
  adminWhatsappNumber: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

type WhatsAppChannel = {
  id: string;
  name: string;
  provider: "TWILIO" | "META" | "SENDGRID" | "NONE";
  twilioSid: string | null;
  twilioWhatsappNumber: string | null;
  metaWabaId: string | null;
  metaPhoneNumberId: string | null;
  adminWhatsappNumber: string | null;
  verifiedAt: string | null;
};

type MetaSignupData = {
  wabaId?: string;
  phoneNumberId?: string;
  phoneNumber?: string;
};

declare global {
  interface Window {
    FB?: {
      init: (config: Record<string, unknown>) => void;
      login: (
        callback: (response: { authResponse?: { code?: string } }) => void,
        options: Record<string, unknown>
      ) => void;
    };
    fbAsyncInit?: () => void;
  }
}

export default function ChannelsPage() {
  const { data: session } = useSession();
  const [hookUrl, setHookUrl] = useState("");
  const [channels, setChannels] = useState<WhatsAppChannel[]>([]);
  const [metaConnecting, setMetaConnecting] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      twilioSid: "",
      twilioAuthToken: "",
      twilioWhatsappNumber: "",
      adminWhatsappNumber: "",
    },
  });

  useEffect(() => {
    const base =
      (process.env.NEXT_PUBLIC_APP_URL && process.env.NEXT_PUBLIC_APP_URL.trim()) ||
      window.location.origin;
    setHookUrl(`${base.replace(/\/$/, "")}/api/webhooks/twilio`);
  }, []);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/channels");
    const data = await res.json();
    if (res.ok) {
      setChannels(Array.isArray(data.channels) ? data.channels : []);
      if (data.connection?.adminWhatsappNumber) {
        form.setValue("adminWhatsappNumber", data.connection.adminWhatsappNumber);
      }
    }
  }, [form]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onSubmit(values: FormValues) {
    const payload = {
      ...values,
      adminWhatsappNumber: values.adminWhatsappNumber?.trim() || undefined,
    };
    const res = await fetch("/api/channels/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? "Unable to connect");
      return;
    }
    toast.success("WhatsApp channel verified and saved");
    form.reset({
      name: "",
      twilioSid: "",
      twilioAuthToken: "",
      twilioWhatsappNumber: "",
      adminWhatsappNumber: values.adminWhatsappNumber ?? "",
    });
    await refresh();
  }

  async function loadFacebookSdk() {
    if (window.FB) return;
    await new Promise<void>((resolve, reject) => {
      window.fbAsyncInit = () => {
        window.FB?.init({
          appId: process.env.NEXT_PUBLIC_META_APP_ID,
          autoLogAppEvents: true,
          xfbml: true,
          version: process.env.NEXT_PUBLIC_META_GRAPH_VERSION || "v22.0",
        });
        resolve();
      };
      const existing = document.getElementById("facebook-jssdk");
      if (existing) {
        window.setTimeout(() => {
          if (window.FB) resolve();
          else reject(new Error("Facebook SDK is still loading"));
        }, 1500);
        return;
      }
      const script = document.createElement("script");
      script.id = "facebook-jssdk";
      script.async = true;
      script.defer = true;
      script.crossOrigin = "anonymous";
      script.src = "https://connect.facebook.net/en_US/sdk.js";
      script.onerror = () => reject(new Error("Unable to load Facebook SDK"));
      document.body.appendChild(script);
    });
  }

  async function connectMetaWhatsApp() {
    const appId = process.env.NEXT_PUBLIC_META_APP_ID;
    const configId = process.env.NEXT_PUBLIC_META_CONFIG_ID;
    if (!appId || !configId) {
      toast.error("Meta Embedded Signup is not configured");
      return;
    }

    setMetaConnecting(true);
    let signupData: MetaSignupData = {};
    const listener = (event: MessageEvent) => {
      const hostname = new URL(event.origin).hostname;
      if (hostname !== "facebook.com" && !hostname.endsWith(".facebook.com")) return;
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (data?.type !== "WA_EMBEDDED_SIGNUP") return;
        if (data.event === "FINISH" || data.event === "FINISH_ONLY_WABA") {
          signupData = {
            wabaId: data.data?.waba_id,
            phoneNumberId: data.data?.phone_number_id,
            phoneNumber: data.data?.phone_number,
          };
        }
      } catch {
        // Ignore unrelated postMessage payloads.
      }
    };

    window.addEventListener("message", listener);
    try {
      await loadFacebookSdk();
      await new Promise<void>((resolve, reject) => {
        window.FB?.login(
          async (response) => {
            const code = response.authResponse?.code;
            if (!code || !signupData.wabaId || !signupData.phoneNumberId) {
              reject(new Error("Meta signup was not completed"));
              return;
            }

            const res = await fetch("/api/channels/meta/embedded-signup", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                code,
                wabaId: signupData.wabaId,
                phoneNumberId: signupData.phoneNumberId,
                phoneNumber: signupData.phoneNumber,
                name: "Meta WhatsApp",
              }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              reject(new Error(data.error ?? "Unable to connect Meta WhatsApp"));
              return;
            }
            resolve();
          },
          {
            config_id: configId,
            response_type: "code",
            override_default_response_type: true,
            extras: {
              setup: {},
              featureType: "whatsapp_embedded_signup",
            },
          }
        );
      });
      toast.success("Meta WhatsApp channel connected");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to connect Meta WhatsApp");
    } finally {
      window.removeEventListener("message", listener);
      setMetaConnecting(false);
    }
  }

  const isAdmin = session?.user?.role === "ADMIN";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-white">Channels</h2>
        <p className="text-sm text-muted-foreground">
          Connect WhatsApp through Meta Embedded Signup or add a Twilio-approved sender manually,
          then choose a channel per campaign.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Twilio WhatsApp</CardTitle>
            <CardDescription>Save multiple approved WhatsApp senders for this workspace.</CardDescription>
          </div>
          {channels.length > 0 ? (
            <Badge variant="success">{channels.length} channel{channels.length === 1 ? "" : "s"}</Badge>
          ) : (
            <Badge variant="warning">Not connected</Badge>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-sm text-muted-foreground">
            <div className="text-white">Webhook URL</div>
            <div className="mt-1 break-all font-mono text-xs">{hookUrl || "..."}</div>
            <p className="mt-2 text-xs">
              Configure this URL in Twilio console for message status callbacks. Set{" "}
              <span className="text-indigo-200">TWILIO_WEBHOOK_BASE_URL</span> in production so signature
              validation matches your public URL.
            </p>
          </div>

          {isAdmin ? (
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                <div>
                  <div className="font-medium text-white">Connect WhatsApp</div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Launch Meta Embedded Signup so admins can connect a WhatsApp Business phone
                    without copying API tokens.
                  </p>
                </div>
                <Button
                  type="button"
                  className="rounded-xl"
                  onClick={() => void connectMetaWhatsApp()}
                  disabled={metaConnecting}
                >
                  {metaConnecting ? "Connecting..." : "Connect WhatsApp"}
                </Button>
              </div>
            </div>
          ) : null}

          {channels.length > 0 ? (
            <div className="grid gap-3">
              {channels.map((channel) => (
                <div key={channel.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs uppercase tracking-wide text-muted-foreground">Channel</div>
                      <div className="mt-1 text-lg font-semibold text-white">{channel.name}</div>
                    </div>
                    <Badge variant={channel.verifiedAt ? "success" : "warning"}>
                      {channel.provider}
                    </Badge>
                  </div>
                  <div className="mt-2 text-xs text-muted-foreground">
                    Sender:{" "}
                    <span className="font-mono text-indigo-100">
                      {channel.twilioWhatsappNumber ?? channel.metaPhoneNumberId}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Provider ID:{" "}
                    <span className="font-mono text-indigo-100">
                      {channel.twilioSid ?? channel.metaWabaId ?? "n/a"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {!isAdmin ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-6 text-sm text-muted-foreground">
              Only organization admins can add WhatsApp channels.
            </div>
          ) : (
            <form className="grid gap-4 md:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)}>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="name">Channel name</Label>
                <Input id="name" placeholder="Admin WhatsApp" {...form.register("name")} />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="twilioSid">Account SID</Label>
                <Input id="twilioSid" {...form.register("twilioSid")} autoComplete="off" />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="twilioAuthToken">Auth token</Label>
                <Input id="twilioAuthToken" type="password" {...form.register("twilioAuthToken")} />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="twilioWhatsappNumber">Twilio-approved WhatsApp sender</Label>
                <Input
                  id="twilioWhatsappNumber"
                  placeholder="+14155238886 or whatsapp:+14155238886"
                  {...form.register("twilioWhatsappNumber")}
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="adminWhatsappNumber">Admin WhatsApp number (optional profile value)</Label>
                <Input
                  id="adminWhatsappNumber"
                  placeholder="+919876543210"
                  {...form.register("adminWhatsappNumber")}
                />
              </div>
              <div className="md:col-span-2">
                <Button type="submit" className="rounded-xl">
                  Add channel
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
