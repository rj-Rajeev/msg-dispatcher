import { auth } from "@/auth";
import type { Session } from "next-auth";
import { NextResponse } from "next/server";

export type OrgSession = Session & {
  user: Session["user"] & {
    id: string;
    organizationId: string;
    role: "ADMIN" | "USER";
  };
};

export async function requireAuth(): Promise<
  { session: OrgSession } | { response: NextResponse }
> {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  return { session: session as OrgSession };
}

export function forbidden() {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
