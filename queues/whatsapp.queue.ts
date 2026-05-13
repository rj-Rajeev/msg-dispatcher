import { Queue } from "bullmq";
import { getRedis } from "@/lib/redis";

export const QUEUE_PREFIX = "bulkwh";
export const WHATSAPP_QUEUE_NAME = "whatsappQueue";

type JobPayload = { messageId: string };

let queue: Queue<JobPayload> | null = null;

function getQueue(): Queue<JobPayload> {
  if (!queue) {
    queue = new Queue<JobPayload>(WHATSAPP_QUEUE_NAME, {
      connection: getRedis(),
      prefix: QUEUE_PREFIX,
      defaultJobOptions: {
        attempts: 4,
        backoff: { type: "exponential", delay: 4000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    });
  }
  return queue;
}

/** Lazy BullMQ queue — avoids opening Redis connections during `next build` imports. */
export const whatsappQueue = new Proxy({} as Queue<JobPayload>, {
  get(_target, prop) {
    const q = getQueue();
    const value = Reflect.get(q, prop, q);
    if (typeof value === "function") {
      return (value as (...args: unknown[]) => unknown).bind(q);
    }
    return value;
  },
});
