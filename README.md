# ORBI App

> **Save what you see. Find it when you need it.**  
> ORBI is a mobile-first personal knowledge and visual-memory workspace built with **Expo / React Native** (`orbi-ui`) and **Express + MongoDB** (`orbi-backend`).

---

## Repository Structure

```text
Orbi-app/
├── orbi-backend/          # Express 5 + TypeScript + Mongoose REST API
│   ├── src/
│   │   ├── config/        # Env validation (Zod), MongoDB, email service config, uploads path
│   │   ├── middlewares/   # JWT auth, rate limiting, Zod validation, error handler
│   │   ├── modules/
│   │   │   ├── auth/      # Signup, OTP verification, login, Google SSO, token rotation
│   │   │   ├── health/    # GET /api/v1/health
│   │   │   ├── file/      # Media & file upload, listing, signed content tickets
│   │   │   └── user/      # User schema & public DTO mapper
│   │   └── utils/         # JWT helpers, deterministic hash, sendEmail, ApiError/ApiResponse
│   └── .env.example
├── orbi-ui/               # Expo Router + NativeWind + Zustand client (Android / iOS / Web)
│   ├── app/
│   │   ├── index.tsx      # Starter slides & auth session redirect
│   │   ├── login.tsx      # Email/password & Google login
│   │   ├── signup.tsx     # Signup + 6-digit OTP verification + resend flow
│   │   ├── permissions.tsx# Camera, media library, and microphone permissions
│   │   ├── gallery.tsx    # Saved Vault (images, PDFs, documents, voice notes)
│   │   └── user/          # Authenticated tab navigator (Home, Search, Capture, Collections, Profile)
│   ├── components/        # Common UI + memory/collection/preview modals
│   ├── config/            # Axios client (LAN host detection + token rotation), error handler, toast config
│   ├── stores/            # Persisted Zustand stores (AsyncStorage)
│   └── .env.example
└── TODO-GOOGLE-AUTH.md    # Checklist for native Google OAuth dev-build setup
```

---

## Prerequisites

- **Node.js** `>= 20`
- **MongoDB** running locally (`mongodb://127.0.0.1:27017/orbi`) or a MongoDB Atlas URI
- **Expo Go** (on Android/iOS on the same Wi-Fi network) or an Android/iOS emulator / Web browser

---

## Setup & Running Locally

### 1. Backend (`orbi-backend`)

```powershell
cd orbi-backend
npm install
copy .env.example .env
```

Update `orbi-backend/.env` as needed:
- `MONGODB_URI`: MongoDB connection string (default `mongodb://127.0.0.1:27017/orbi`)
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `HASH_SECRET`: 32+ char secrets
- **Email (for real OTP emails)**: OTP emails are sent through the centralized HTTPS email service (`https://orbi-email.vercel.app/api/send-email`). Set `EMAIL_SERVICE_SECRET` (optionally `PROJECT_NAME=Orbi`, `EMAIL_SERVICE_URL`) in `orbi-backend/.env` / Render env. No SMTP/nodemailer needed.
- **Google Sign-In**: Set `GOOGLE_CLIENT_ID` to your Google OAuth 2.0 Web Client ID.

Start the backend:

```powershell
npm run dev
```

`npm run dev` starts the API server **and** the RabbitMQ worker in the same terminal (logs are prefixed `[API]` and `[WORKER]`). A second terminal for `npm run worker` is no longer needed. Set `WORKER_ENABLED=false` in `orbi-backend/.env` to run API-only and keep `npm run worker` available for dedicated/scaled workers. See `docs/WORKER_AUTO_START_TEST.md`.

Verify health endpoint:

```text
GET http://localhost:3000/api/v1/health
```

Typecheck, lint, and production build:

```powershell
npm run typecheck
npm run lint
npm run build
```

---

### 2. Mobile / Web Client (`orbi-ui`)

```powershell
cd orbi-ui
npm install
copy .env.example .env
```

Update `orbi-ui/.env` if needed:
- `EXPO_PUBLIC_API_URL`: Optional override. When empty, `config/api.ts` automatically resolves the Metro host IP on port `3000` (and maps `localhost` to `10.0.2.2` on Android emulator).
- `EXPO_PUBLIC_GOOGLE_CLIENT_ID`: Google OAuth Web Client ID (and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` for iOS).

Start Expo:

```powershell
npx expo start -c
```

Typecheck & bundle verification:

```powershell
npx tsc --noEmit
npx expo export --platform android
npx expo export --platform web
```

---

## What Was Fixed & Updated

### 1. Authentication, OTP & Email Delivery
- **Dev & SMTP mail handling** ([orbi-backend/src/utils/sendEmail.ts](orbi-backend/src/utils/sendEmail.ts), [orbi-backend/src/config/env.ts](orbi-backend/src/config/env.ts)): Restored non-production dev fallback logging when email is unconfigured and added SMTP `Accepted`/`Rejected`/`messageId` logging. OTP emails are sent via the centralized HTTPS email service (`EMAIL_SERVICE_URL` default `https://orbi-email.vercel.app/api/send-email`, `EMAIL_SERVICE_SECRET`).
- **Unverified account resend & lockout fix** ([orbi-backend/src/modules/auth/auth.service.ts](orbi-backend/src/modules/auth/auth.service.ts), [orbi-ui/app/signup.tsx](orbi-ui/app/signup.tsx)): Re-submitting signup for an existing unverified (`isVerified: false`) local account now issues a fresh OTP instead of failing with `409 Conflict`. Added OTP format validation, **"Change email"**, and **"Resend code"** actions on the signup screen.
- **Login & Google Sign-In UX** ([orbi-ui/app/login.tsx](orbi-ui/app/login.tsx), [orbi-ui/components/common/GoogleLogin.tsx](orbi-ui/components/common/GoogleLogin.tsx)): Surfaced real server/network errors via `clientCatchError`, styled the native Google button, and handled Expo Go missing native module / placeholder client IDs gracefully.

### 2. Expo Router, NativeWind & Reanimated Stability
- **Fixed `Couldn't find a LinkingContext context.` render crashes & Reanimated warnings** ([orbi-ui/components/common/InputField.tsx](orbi-ui/components/common/InputField.tsx), [orbi-ui/app/index.tsx](orbi-ui/app/index.tsx), [orbi-ui/app/signup.tsx](orbi-ui/app/signup.tsx), [orbi-ui/app/onboarding.tsx](orbi-ui/app/onboarding.tsx), [orbi-ui/app/user/index.tsx](orbi-ui/app/user/index.tsx), [orbi-ui/components/common/SearchBar.tsx](orbi-ui/components/common/SearchBar.tsx)):
  - Removed dynamic `shadow-*`, `transition-*`, `animate-pulse`, and `active:scale-95` classes that triggered `react-native-css-interop` runtime upgrades and Reanimated `.value` render warnings.
  - Added explicit React `key`s across conditional screen/step branches (`splash`/`slides`, `otp-form`/`signup-form`, onboarding steps) so fibers are not reused across mismatched style trees.
  - Replaced `<View focus:...>` in `SearchBar` with `TextInput` focus state.
- **Permissions screen non-blocking flow** ([orbi-ui/app/permissions.tsx](orbi-ui/app/permissions.tsx)): Guarded platform permission requests cleanly so web/partial-permission environments can still continue to the workspace.

### 3. Networking & Error Reporting
- **Reliable API host detection & timeouts** ([orbi-ui/config/api.ts](orbi-ui/config/api.ts), [orbi-ui/config/clientCatchError.ts](orbi-ui/config/clientCatchError.ts)): Resolved Metro host from `Constants.expoConfig.hostUri`, `expoGoConfig.debuggerHost`, and `NativeModules.SourceCode.scriptURL` with Android emulator `10.0.2.2` fallback, added a default `12s` request timeout (`60s` for file uploads), and replaced generic `"Server error"` network failures with clear connection/timeout messages showing the target URL.

### 4. Capture, File Upload, Saved Vault (Gallery) & Collections
  - **File & media reading + upload fixes** ([orbi-ui/app/user/capture.tsx](orbi-ui/app/user/capture.tsx), [orbi-backend/src/modules/file/file.service.ts](orbi-backend/src/modules/file/file.service.ts)):
  - Added multi-layer native file reading (`new File(uri).base64()` → `expo-file-system/legacy` `readAsStringAsync` → `fetch(uri)`), MIME sanitization, 8 MB size guard, auto-filled titles, one-tap capture/upload, and whitespace stripping in backend base64 decoding.
  - **Saved Vault visibility & Gallery routing fix** ([orbi-ui/app/gallery.tsx](orbi-ui/app/gallery.tsx), [orbi-ui/app/user/_layout.tsx](orbi-ui/app/user/_layout.tsx), [orbi-ui/components/user/FilePreviewModal.tsx](orbi-ui/components/user/FilePreviewModal.tsx), [orbi-backend/src/modules/file/file.service.ts](orbi-backend/src/modules/file/file.service.ts), [orbi-backend/src/modules/file/file.controller.ts](orbi-backend/src/modules/file/file.controller.ts)):
  - Moved Gallery out of `<Tabs>` (`href: null` in Expo Router v58 redirects hidden tabs back to Home) into a root `<Stack>` route at `/gallery`.
  - Updated `listImages` to return all saved uploads (images, PDFs, documents, voice notes) and added safe attachment filenames with proper extensions on downloads.
  - Added `All`, `Images`, `Files`, and `Voice` filters in Saved Vault plus file cards and **Open / Download File** support in `ImagePreviewModal`.
- **Collections live sync & counts** ([orbi-ui/app/user/collections.tsx](orbi-ui/app/user/collections.tsx), [orbi-ui/stores/user/useUserStore.ts](orbi-ui/stores/user/useUserStore.ts)):
  - Updated `addItem`, `editItem`, and `deleteItem` to maintain collection counts.
  - Synced `GET /api/v1/images` on Collections focus, computed live deduplicated counts per collection, and enabled opening uploaded files/images directly from Collections via `ImagePreviewModal`.


### 5. Images ? Files Naming
- Renamed the media module and client types from \image\ to \ile\ so it reflects that images, PDFs, documents, and voice notes are all supported: \orbi-backend/src/modules/file/*\, \orbi-ui/types/file.ts\, and \orbi-ui/components/user/FilePreviewModal.tsx\.
- New canonical API route is \/api/v1/files\ (\POST /\, \GET /\, \GET /:id/content\). The legacy \/api/v1/images\ route still works as an alias, and the Mongoose model keeps the existing \images\ collection name so previously stored uploads remain available.
