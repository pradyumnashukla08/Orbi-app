# Worker Auto-Start - Manual Test

1. Start local services (one time): `docker compose up -d` from repo root.
2. In `orbi-backend`, confirm `.env` has `WORKER_ENABLED=true` and `RABBITMQ_URL=amqp://guest:guest@localhost:5672`.
3. Open **one** terminal only and run:

   ```powershell
   cd orbi-backend
   npm run dev
   ```

4. Expected logs in the same terminal:

   ```text
   [API] Server started on port 3000
   [rabbitmq] connected and topology ready
   [rabbitmq] consuming orbi.extract.queue
   [WORKER] Worker started, connected to RabbitMQ.
   ```

5. Do **not** run `npm run worker`.
6. Upload one image from the app (or call the upload endpoint). Confirm response is `202` with a `jobId`.
7. Without restarting anything, poll `GET /api/v1/jobs/<jobId>` or watch the mobile RecentItemCard:
   - job moves `QUEUED` → `PROCESSING` → `DONE`;
   - file processingStatus becomes done and extraction/embedding fields are filled.
8. Stop with `Ctrl+C`; expected shutdown order is worker consumer/cancel → RabbitMQ close → Redis close → API server close. In-flight messages stay unacked and are requeued by RabbitMQ.

Fallback check:

1. Set `RABBITMQ_URL=` (empty) or stop RabbitMQ, then run `npm run dev`.
2. API still starts. Expected warning: `[WORKER] RABBITMQ_URL missing, running in fallback poller mode.` (or RabbitMQ connection retry logs when URL is set but broker is down).
3. Upload still processes via the DB fallback poller.
4. If `RABBITMQ_URL` is configured but the broker was down, start RabbitMQ again; worker retries and logs `[WORKER] Worker started, connected to RabbitMQ.` without manual process restart.

Disable embedded worker (optional scaling setup):

- Set `WORKER_ENABLED=false` in `.env`, then run `npm run dev` for API only; run `npm run worker` separately when you want a dedicated worker process.
