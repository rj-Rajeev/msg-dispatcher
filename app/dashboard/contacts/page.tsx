"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

type Contact = {
  id: string;
  name: string | null;
  phone: string;
  email: string | null;
  tags: string[];
  whatsappOptIn: boolean;
  createdAt: string;
};

export default function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<Contact | null>(null);
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const [pagination, setPagination] = useState({ pages: 1, total: 0 });

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", "25");
    if (q) params.set("q", q);
    if (tag) params.set("tag", tag);
    return params.toString();
  }, [page, q, tag]);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`/api/contacts?${queryString}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error("Unable to load contacts");
        return;
      }
      setContacts(data.contacts);
      setPagination({ pages: data.pagination.pages, total: data.pagination.total });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryString]);

  async function onUpload(file: File) {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/contacts/upload", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? "Upload failed");
      return;
    }
    toast.success(
      `Imported ${data.inserted} and updated ${data.updated ?? 0} contacts (${data.attempted} rows)`
    );
    await load();
  }

  async function saveContact(ed: Partial<Contact> & { id: string }) {
    try {
      const res = await fetch(`/api/contacts/${ed.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ed),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? "Unable to save contact");
        return false;
      }
      toast.success("Contact updated");
      await load();
      return true;
    } catch (e) {
      toast.error("Unable to save contact");
      return false;
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-white">Contacts</h2>
        <p className="text-sm text-muted-foreground">
          CSV columns: phone (required), name, email, tags, whatsappOptIn. Duplicates per phone are
          ignored.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Import CSV</CardTitle>
          <CardDescription>We normalize numbers toward E.164 and enforce unique phones per org.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 md:flex-row md:items-end">
          <div className="flex-1 space-y-2">
            <Label htmlFor="csv">File</Label>
            <Input
              id="csv"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onUpload(f);
                e.target.value = "";
              }}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Directory</CardTitle>
          <CardDescription>Search, filter by tag, and paginate through your audience.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <Input
              placeholder="Search name, phone, email"
              value={q}
              onChange={(e) => {
                setPage(1);
                setQ(e.target.value);
              }}
            />
            <Input
              placeholder="Tag filter"
              value={tag}
              onChange={(e) => {
                setPage(1);
                setTag(e.target.value);
              }}
            />
            <div className="text-sm text-muted-foreground md:text-right">
              {pagination.total} contacts · page {page} / {pagination.pages}
            </div>
          </div>

          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : contacts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-10 text-center text-sm text-muted-foreground">
              No contacts match your filters.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <input
                      aria-label="select all"
                      type="checkbox"
                      checked={contacts.length > 0 && contacts.every((c) => selected[c.id])}
                      onChange={(e) => {
                        const next: Record<string, boolean> = {};
                        if (e.target.checked) contacts.forEach((c) => (next[c.id] = true));
                        setSelected(next);
                      }}
                    />
                  </TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Tags</TableHead>
                  <TableHead>Opt-in</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {contacts.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        checked={Boolean(selected[c.id])}
                        onChange={(e) => setSelected((s) => ({ ...s, [c.id]: e.target.checked }))}
                      />
                    </TableCell>
                    <TableCell className="text-white">{c.name ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{c.phone}</TableCell>
                    <TableCell className="text-muted-foreground">{c.email ?? "—"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {c.tags.length === 0 ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : (
                          c.tags.map((t) => (
                            <Badge key={t} variant="outline" className="text-[11px]">
                              {t}
                            </Badge>
                          ))
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={c.whatsappOptIn ? "success" : "secondary"}>
                        {c.whatsappOptIn ? "Yes" : "No"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" onClick={() => setEditing(c)}>
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              className="rounded-xl"
              disabled={page <= 1}
              loading={loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              className="rounded-xl"
              disabled={page >= pagination.pages}
              loading={loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </CardContent>
      </Card>

      {editing && (
        <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit contact</DialogTitle>
              <DialogDescription>Update phone, name, email, tags, and opt-in.</DialogDescription>
            </DialogHeader>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget as HTMLFormElement);
                const payload: any = { id: editing.id };
                payload.name = fd.get("name") as string;
                payload.email = fd.get("email") as string || null;
                payload.phone = fd.get("phone") as string;
                payload.tags = (fd.get("tags") as string)
                  ?.split(",")
                  .map((s) => s.trim())
                  .filter(Boolean);
                payload.whatsappOptIn = fd.get("whatsappOptIn") === "on";
                setSaving(true);
                try {
                  const ok = await saveContact(payload);
                  if (ok) setEditing(null);
                } finally {
                  setSaving(false);
                }
              }}
            >
              <div className="grid gap-2">
                <Label>Name</Label>
                <Input name="name" defaultValue={editing.name ?? ""} />
                <Label>Phone</Label>
                <Input name="phone" defaultValue={editing.phone} />
                <Label>Email</Label>
                <Input name="email" defaultValue={editing.email ?? ""} />
                <Label>Tags (comma separated)</Label>
                <Input name="tags" defaultValue={editing.tags.join(", ")} />
                <div className="flex items-center gap-2">
                  <input id="optin" name="whatsappOptIn" type="checkbox" defaultChecked={editing.whatsappOptIn} />
                  <Label htmlFor="optin">WhatsApp Opt-in</Label>
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" loading={saving}>
                    Save
                  </Button>
                </div>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
