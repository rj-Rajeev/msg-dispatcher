import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { UserRole } from "@prisma/client";
import { rateLimit, getRateLimitPerMinute } from "@/lib/ratelimit";
import { normalizePhoneToE164 } from "@/lib/phone";

const schema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  phone: z.string().min(8).max(40),
  password: z.string().min(8).max(128),
  organizationName: z.string().min(2).max(120),
});

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const rl = await rateLimit(`register:${ip}`, getRateLimitPerMinute());
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();
  const phone = normalizePhoneToE164(parsed.data.phone);
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    return NextResponse.json({ error: "Email already registered" }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  const user = await prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: { name: parsed.data.organizationName },
    });
    return tx.user.create({
      data: {
        name: parsed.data.name,
        email,
        phone,
        password: passwordHash,
        role: UserRole.ADMIN,
        organizationId: org.id,
      },
    });
  });

  return NextResponse.json({
    id: user.id,
    email: user.email,
    organizationId: user.organizationId,
  });
}
