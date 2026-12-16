import type { Channel, ChannelModel, ConfirmChannel, ConsumeMessage } from "amqplib";
import { env } from "../config/env.js";

let connection: ChannelModel | null = null;
let channel: ConfirmChannel | null = null;
let connecting: Promise<ConfirmChannel | null> | null = null;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hasRabbit = () => Boolean(env.RABBITMQ_URL && env.RABBITMQ_URL.trim());

export const isRabbitChannelReady = (): boolean => Boolean(channel);

export const getReadyRabbitChannel = (): ConfirmChannel | null => channel;

export async function getRabbitChannel(): Promise<ConfirmChannel | null> {
  if (!hasRabbit()) {
    console.warn("[rabbitmq] RABBITMQ_URL missing; queue disabled (fallback mode).");
    return null;
  }
  if (channel) return channel;
  if (connecting) return connecting;

  connecting = (async () => {
    let attempt = 0;
    while (!channel) {
      attempt += 1;
      try {
        const amqp = await import("amqplib");
        connection = await amqp.connect(env.RABBITMQ_URL!);
        connection.on("error", (err) => console.error("[rabbitmq] connection error:", err));
        connection.on("close", () => {
          console.warn("[rabbitmq] connection closed");
          channel = null; connection = null; connecting = null;
        });
        const ch = await connection.createConfirmChannel();
        channel = ch;
        ch.on("error", (err) => console.error("[rabbitmq] channel error:", err));
        ch.on("close", () => { channel = null; });

        await ch.assertExchange(env.RABBITMQ_DLX, "direct", { durable: true });
        await ch.assertQueue(env.RABBITMQ_DLQ, { durable: true });
        await ch.bindQueue(env.RABBITMQ_DLQ, env.RABBITMQ_DLX, env.RABBITMQ_QUEUE);

        await ch.assertExchange(env.RABBITMQ_EXCHANGE, "direct", { durable: true });
        await ch.assertQueue(env.RABBITMQ_QUEUE, {
          durable: true,
          deadLetterExchange: env.RABBITMQ_DLX,
          deadLetterRoutingKey: env.RABBITMQ_QUEUE,
        });
        for (const key of ["image.uploaded", "note.created", "event.created"]) {
          await ch.bindQueue(env.RABBITMQ_QUEUE, env.RABBITMQ_EXCHANGE, key);
        }
        await ch.prefetch(env.RABBITMQ_PREFETCH);
        console.log("[rabbitmq] connected and topology ready");
        return ch;
      } catch (err) {
        const delay = Math.min(30000, 1000 * attempt);
        console.error(`[rabbitmq] connect failed (attempt ${attempt}), retrying in ${delay}ms:`, err);
        channel = null; connection = null;
        await sleep(delay);
      }
    }
    return channel;
  })();

  try { return await connecting; } finally { connecting = null; }
}

export async function publishJson(routingKey: string, message: unknown, opts?: { headers?: Record<string, unknown> }): Promise<boolean> {
  const ch = await getRabbitChannel();
  if (!ch) return false;
  const body = Buffer.from(JSON.stringify(message));
  ch.publish(env.RABBITMQ_EXCHANGE, routingKey, body, {
    contentType: "application/json",
    persistent: true,
    messageId: (message as any)?.jobId,
    timestamp: Date.now(),
    headers: opts?.headers,
  });
  await ch.waitForConfirms();
  return true;
}

export async function consumeQueue(
  onMessage: (msg: ConsumeMessage, ch: Channel) => Promise<void>,
): Promise<void> {
  const ch = await getRabbitChannel();
  if (!ch) return;
  await ch.consume(env.RABBITMQ_QUEUE, async (msg) => {
    if (!msg) return;
    try {
      await onMessage(msg, ch);
    } catch (err) {
      console.error("[rabbitmq] consumer handler error:", err);
      try { ch.nack(msg, false, false); } catch {}
    }
  }, { noAck: false });
  console.log(`[rabbitmq] consuming ${env.RABBITMQ_QUEUE}`);
}

export async function closeRabbit(): Promise<void> {
  try { await channel?.close(); } catch {}
  try { await (connection as any)?.close?.(); } catch {}
  channel = null; connection = null;
}
