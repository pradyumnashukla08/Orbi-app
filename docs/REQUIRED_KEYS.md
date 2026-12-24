# REQUIRED KEYS (ORBI)

> Ye file auto-audit ke baad banayi gayi hai. **Koi real secret hardcode nahi hai.** `.env.example` aur `.env` me placeholders/missing keys append ki gayi hain (existing values overwrite nahi ki).

## TUMHE YE KEYS DALNI HAI

| Key | Kahan se milegi | Kya kaam karegi | Bina iske kya nahi chalega |
|---|---|---|---|
| `GOOGLE_GENAI_API_KEY` | Google AI Studio  Get API key: https://aistudio.google.com/apikey | Image/file extraction (Gemini) + embedding generate karke semantic vector search. | Real AI extraction/embeddings nahi; local fallback metadata chalega, semantic search quality weak rahegi. |
| `REDIS_URL` | Local: `docker compose up -d` (repo root `docker-compose.yml`)  `redis://localhost:6379`. Cloud: Upstash/Redis Cloud. | BullMQ queue backend + search cache + upload rate-limit. | BullMQ worker/queue start nahi hoga; jobs DB me `QUEUED` rahenge aur fallback DB poller chalega (safe mode). |
| `GOOGLE_CLIENT_ID` (backend `orbi-backend/.env` + UI `orbi-ui/.env`) | Google Cloud Console  APIs & Services  Credentials  OAuth 2.0 Client ID (Web). | Google Sign-In verify (backend) + Google login button (UI). | Google login fail hoga; email/password + OTP login chalega. |
| `EMAIL_SERVICE_SECRET` (+ optional `EMAIL_SERVICE_URL`, `PROJECT_NAME`) | Centralized email service API key (accepted by https://orbi-email.vercel.app/api/send-email). | OTP verification email delivery (HTTPS). | Real OTP email nahi jayega. |
| `MONGODB_URI` | MongoDB Atlas ya local Mongo. | Main database (users/files/jobs). | Backend data store/start properly nahi hoga. |
| `ATLAS_VECTOR_INDEX` (+ Atlas index) | MongoDB Atlas  Search/Vector Search index on `images.embedding` (dims 1536, filter `userId`), name `file_vector_index`. | `$vectorSearch` semantic retrieval. | Vector search unavailable; text/regex search fallback chalega. |

## Queue (BullMQ)
- Queue: `orbi-extract` (BullMQ + Redis only). RabbitMQ removed.
- Worker auto-starts with API (`npm run dev`), `WORKER_ENABLED=true` default.
- Retry: 3 attempts, exponential backoff; final failure marks job `FAILED`.
- Redis down/missing: API still starts, jobs stay `QUEUED` in DB, fallback poller processes; Redis wapas aane par auto retry/flush.

## Already set / local defaults (check before prod)
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `HASH_SECRET` - already present in local `.env`; prod me rotate/strong values use karo.
- `MONGODB_URI=mongodb://127.0.0.1:27017/orbi` - local default.
- `REDIS_URL=redis://localhost:6379` - local docker default.

## Quick start (local)
```bash
# repo root
docker compose up -d

# backend
cd orbi-backend
npm install
npm run dev      # API + BullMQ worker in one terminal
```

## Repeat reminder
- `GOOGLE_GENAI_API_KEY` missing hai to Gemini extraction+embedding nahi chalega.
- `REDIS_URL` missing hai to BullMQ queue nahi chalega (jobs DB me QUEUED, fallback poller).
- `EMAIL_SERVICE_SECRET` missing hai to real OTP email nahi jayega.
- `GOOGLE_CLIENT_ID` missing/placeholder hai to Google login nahi chalega.
