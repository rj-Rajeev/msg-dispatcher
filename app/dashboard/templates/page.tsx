"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { TemplateStatus } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { extractTemplateVariables } from "@/services/templateRenderer";

const schema = z.object({
  name: z.string().min(2),
  content: z.string().min(1),
  providerTemplateId: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

type Template = {
  id: string;
  name: string;
  content: string;
  status: TemplateStatus;
  providerTemplateId: string | null;
  createdAt: string;
};

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [saving, setSaving] = useState(false);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", content: "", providerTemplateId: "" },
  });

  async function refresh() {
    const res = await fetch("/api/templates");
    const data = await res.json();
    if (res.ok) setTemplates(data.templates);
  }

  useEffect(() => {
    void refresh();
  }, []);

  const contentWatch = form.watch("content");
  const vars = extractTemplateVariables(contentWatch ?? "");

  async function onSubmit(values: FormValues) {
    try {
      setSaving(true);
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          content: values.content,
          providerTemplateId: values.providerTemplateId || null,
          status: TemplateStatus.APPROVED,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Unable to save template");
        return;
      }
      toast.success("Template saved");
      form.reset();
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Template library</CardTitle>
          <CardDescription>
            Approved templates can include variables like {"{{name}}"} for personalization previews.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {templates.length === 0 ? (
            <div className="md:col-span-2 rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-10 text-center text-sm text-muted-foreground">
              No templates yet — create your first message on the right.
            </div>
          ) : (
            templates.map((t) => (
              <div
                key={t.id}
                className="rounded-xl border border-white/10 bg-white/[0.02] p-4 shadow-inner transition hover:border-indigo-500/30"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-white">{t.name}</div>
                  <Badge variant="secondary">{t.status}</Badge>
                </div>
                <p className="mt-3 line-clamp-4 text-sm text-muted-foreground">{t.content}</p>
                <div className="mt-3 text-xs text-muted-foreground">
                  Variables:{" "}
                  {extractTemplateVariables(t.content).length
                    ? extractTemplateVariables(t.content).join(", ")
                    : "none"}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Create template</CardTitle>
          <CardDescription>Example: Hi {"{{name}}"}, your order is ready.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
            <div className="space-y-2">
              <Label htmlFor="tname">Name</Label>
              <Input id="tname" {...form.register("name")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="content">Content</Label>
              <Textarea id="content" rows={8} {...form.register("content")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="providerTemplateId">Twilio Content SID (optional)</Label>
              <Input id="providerTemplateId" {...form.register("providerTemplateId")} />
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-muted-foreground">
              <div className="font-semibold text-white">Variable preview</div>
              <div className="mt-2">
                {vars.length ? vars.join(", ") : "Add variables with double curly braces."}
              </div>
            </div>
            <Button type="submit" className="w-full rounded-xl" loading={saving}>
              Save template
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
