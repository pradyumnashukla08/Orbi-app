import type { Channel, ChannelModel, ConfirmChannel, ConsumeMessage } from "amqplib";

export const rabbitConfig = {
  url: process.env.RABBITMQ_URL?.trim() || "",
  dlx: process.env.RABBITMQ_DLX?.trim() || "orbi.dlx",
  dlq: process.env.RABBITMQ_DLQ?.trim() || "orbi.extract.dlq",
  exchange: process.env.RABBITMQ_EXCHANGE?.trim() || "orbi.events",
  queue: process.env.RABBITMQ_QUEUE?.trim() || "orbi.extract",
  prefetch: Math.max(1, Number(process.env.RABBITMQ_PREFETCH) || 5),
};

let connection: ChannelModel | null = null;
let channel: ConfirmChannel | null = null;
let connecting: Promise<ConfirmChannel | null> | null = null;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hasRabbit = () => Boolean(rabbitConfig.url);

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
        connection = await amqp.connect(rabbitConfig.url);
        connection.on("error", (err) => console.error("[rabbitmq] connection error:", err));
        connection.on("close", () => {
          console.warn("[rabbitmq] connection closed");
          channel = null; connection = null; connecting = null;
        });
        const ch = await connection.createConfirmChannel();
        channel = ch;
        ch.on("error", (err) => console.error("[rabbitmq] channel error:", err));
        ch.on("close", () => { channel = null; });

        await ch.assertExchange(rabbitConfig.dlx, "direct", { durable: true });
        await ch.assertQueue(rabbitConfig.dlq, { durable: true });
        await ch.bindQueue(rabbitConfig.dlq, rabbitConfig.dlx, rabbitConfig.queue);

        await ch.assertExchange(rabbitConfig.exchange, "direct", { durable: true });
        await ch.assertQueue(rabbitConfig.queue, {
          durable: true,
          deadLetterExchange: rabbitConfig.dlx,
          deadLetterRoutingKey: rabbitConfig.queue,
        });
        for (const key of ["image.uploaded", "note.created", "event.created"]) {
          await ch.bindQueue(rabbitConfig.queue, rabbitConfig.exchange, key);
        }
        await ch.prefetch(rabbitConfig.prefetch);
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
  const messageId =
    typeof message === "object" &&
    message !== null &&
    "jobId" in message &&
    typeof (message as { jobId?: unknown }).jobId === "string"
      ? (message as { jobId: string }).jobId
      : undefined;
  ch.publish(rabbitConfig.exchange, routingKey, body, {
    contentType: "application/json",
    persistent: true,
    messageId,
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
  await ch.consume(rabbitConfig.queue, async (msg) => {
    if (!msg) return;
    try {
      await onMessage(msg, ch);
    } catch (err) {
      console.error("[rabbitmq] consumer handler error:", err);
      try {
        ch.nack(msg, false, false);
      } catch (nackErr) {
        console.error("[rabbitmq] failed to nack message:", nackErr);
      }
    }
  }, { noAck: false });
  console.log(`[rabbitmq] consuming ${rabbitConfig.queue}`);
}

export async function closeRabbit(): Promise<void> {
  try {
    await channel?.close();
  } catch (err) {
    console.warn("[rabbitmq] failed to close channel:", err);
  }
  try {
    await connection?.close();
  } catch (err) {
    console.warn("[rabbitmq] failed to close connection:", err);
  }
  channel = null; connection = null;
}
