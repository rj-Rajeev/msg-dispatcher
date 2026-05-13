import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { whatsappQueue } from "@/queues/whatsapp.queue";

export async function GET() {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  let counts: Record<string, number> = {
    waiting: 0,
    active: 0,
    delayed: 0,
    completed: 0,
    failed: 0,
    paused: 0,
  };
  if (process.env.REDIS_URL) {
    try {
      counts = await whatsappQueue.getJobCounts();
    } catch {
      counts = { waiting: 0, active: 0, delayed: 0, completed: 0, failed: 0, paused: 0 };
    }
  }

  return NextResponse.json({ queue: "whatsappQueue", counts });
}
