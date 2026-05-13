import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-auth";
import { TemplateStatus } from "@prisma/client";

const createSchema = z.object({
  name: z.string().min(2).max(120),
  content: z.string().min(1).max(4000),
  providerTemplateId: z.string().max(120).optional().nullable(),
  status: z.nativeEnum(TemplateStatus).optional(),
});

export async function GET() {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const templates = await prisma.template.findMany({
    where: { organizationId: auth.session.user.organizationId },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return NextResponse.json({ templates });
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const template = await prisma.template.create({
    data: {
      organizationId: auth.session.user.organizationId,
      name: parsed.data.name,
      content: parsed.data.content,
      providerTemplateId: parsed.data.providerTemplateId ?? null,
      status: parsed.data.status ?? TemplateStatus.DRAFT,
    },
  });

  return NextResponse.json({ template });
}
