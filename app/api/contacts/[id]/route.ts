import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { normalizePhoneToE164 } from "@/lib/phone";

const bodySchema = z.object({
  name: z.string().max(120).optional(),
  email: z.string().email().max(200).nullable().optional(),
  phone: z.string().max(60).optional(),
  tags: z.array(z.string().max(40)).optional(),
  whatsappOptIn: z.boolean().optional(),
});

export async function PATCH(req: Request, ctx: any) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  // robustly handle context params which can be a plain object or a promise
  let id: string | undefined;
  if (ctx?.params) {
    if (typeof ctx.params === "object" && "id" in ctx.params) id = ctx.params.id;
    else if (typeof ctx.params.then === "function") {
      const p = await ctx.params;
      id = p?.id;
    }
  }
  if (!id) return NextResponse.json({ error: "Missing contact id" }, { status: 400 });
  const data = parsed.data;

  const update: any = {};
  if (data.name !== undefined) update.name = data.name;
  if (data.email !== undefined) update.email = data.email;
  if (data.whatsappOptIn !== undefined) update.whatsappOptIn = data.whatsappOptIn;
  if (data.tags !== undefined) update.tags = data.tags;

  if (data.phone) {
    const normalized = normalizePhoneToE164(data.phone);
    // ensure no duplicate phone within org
    const existing = await prisma.contact.findFirst({
      where: { phone: normalized, organizationId: auth.session.user.organizationId, id: { not: id } },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json({ error: "Phone already exists for another contact" }, { status: 409 });
    }
    update.phone = normalized;
  }

  const updated = await prisma.contact.updateMany({ where: { id, organizationId: auth.session.user.organizationId }, data: update });

  if (updated.count === 0) return NextResponse.json({ error: "Contact not found" }, { status: 404 });

  const contact = await prisma.contact.findUnique({ where: { id } });
  return NextResponse.json({ contact });
}
