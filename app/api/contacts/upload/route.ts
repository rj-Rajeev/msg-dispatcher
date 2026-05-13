import Papa from "papaparse";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { NextResponse } from "next/server";
import { normalizePhoneToE164 } from "@/lib/phone";

const rowSchema = z.object({
  phone: z.string().min(5),
  name: z.string().optional().nullable(),
  email: z.string().optional().nullable(),
  tags: z.string().optional().nullable(),
  whatsappOptIn: z.string().optional().nullable(),
});

function parseTags(raw?: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;|]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 20);
}

function parseOptIn(raw?: string | null): boolean {
  if (!raw) return false;
  const s = raw.trim().toLowerCase();
  return s === "true" || s === "1" || s === "yes" || s === "y";
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof Blob)) {
    return NextResponse.json({ error: "Missing file field" }, { status: 400 });
  }

  const text = await file.text();
  const parsedCsv = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim().toLowerCase(),
  });

  if (parsedCsv.errors.length) {
    return NextResponse.json({ error: parsedCsv.errors[0].message }, { status: 400 });
  }

  const orgId = auth.session.user.organizationId;
  const rows: {
    organizationId: string;
    phone: string;
    name: string | null;
    email: string | null;
    tags: string[];
    whatsappOptIn: boolean;
  }[] = [];

  for (const raw of parsedCsv.data) {
    const candidate = {
      phone: raw.phone ?? raw.mobile ?? raw.number ?? "",
      name: raw.name ?? raw.full_name ?? null,
      email: raw.email ?? null,
      tags: raw.tags ?? raw.tag ?? null,
      whatsappOptIn: raw.whatsappoptin ?? raw.opt_in ?? raw.optin ?? null,
    };
    const r = rowSchema.safeParse(candidate);
    if (!r.success) continue;
    const phone = normalizePhoneToE164(r.data.phone);
    rows.push({
      organizationId: orgId,
      phone,
      name: r.data.name ?? null,
      email: r.data.email || null,
      tags: parseTags(r.data.tags),
      whatsappOptIn: parseOptIn(r.data.whatsappOptIn),
    });
  }

  if (!rows.length) {
    return NextResponse.json({ error: "No valid rows found" }, { status: 400 });
  }

  let inserted = 0;
  let updated = 0;
  for (const row of rows) {
    const existing = await prisma.contact.findUnique({
      where: {
        organizationId_phone: {
          organizationId: row.organizationId,
          phone: row.phone,
        },
      },
      select: { id: true },
    });

    await prisma.contact.upsert({
      where: {
        organizationId_phone: {
          organizationId: row.organizationId,
          phone: row.phone,
        },
      },
      create: row,
      update: {
        name: row.name,
        email: row.email,
        tags: row.tags,
        whatsappOptIn: row.whatsappOptIn,
      },
    });

    if (existing) updated += 1;
    else inserted += 1;
  }

  return NextResponse.json({
    inserted,
    updated,
    attempted: rows.length,
  });
}
