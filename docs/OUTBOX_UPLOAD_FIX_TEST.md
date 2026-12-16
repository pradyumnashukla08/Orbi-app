# Outbox Upload Fix - Manual Test

## Cause fixed
- Android emulator par `http://localhost:3000` backend tak nahi pahunchta; API base URL ko env/Metro host se normalize kiya gaya (Android emulator localhost/127.0.0.1 => `10.0.2.2`).
- Upload logs add kiye: `[upload] Upload started for file: ...`, `[upload] Upload success jobId: ...`, `[upload] Upload failed: ...`
- Outbox ab app start/hydration/auth ready par auto-flush hota hai, naya item add hote hi turant upload attempt hota hai, aur fail hone par item `failed` mark hota hai (Uploading par stuck nahi).

## Setup
1. Backend: `cd orbi-backend; npm run dev` (worker auto-start same terminal me).
2. Mobile `.env`:
   - Android Emulator: `EXPO_PUBLIC_API_URL=` (empty, auto) ya `http://10.0.2.2:3000`
   - iOS Simulator: `http://localhost:3000`
   - Real phone (same Wi-Fi): `http://192.168.x.x:3000` (PC LAN IP)
3. App start karo: `cd orbi-ui; npx expo start`

## Test
1. Login karo.
2. Ek photo select/upload karo.
3. Metro logs me turant dikhe:
   - `[api] ...` warning sirf tab jab env missing ho (normal)
   - `[upload] Upload started for file: <name>`
   - `[upload] Upload success jobId: <jobId>`
4. Backend terminal me upload request ka naya log aana chahiye (`POST /api/v1/files` 202).
5. Recent list me same item: `Uploading` (short) -> `Queued/Processing` -> `Saved` (tick). Bina refresh.
6. Agar backend band ho / wrong URL ho: item `Upload failed` dikhega + error toast/log; `Retry` button se sirf wahi item dobara upload hoga.
7. 401 case: upload fail hoga, spinner band hoga, session expired message dikhega (silent stuck nahi).

## Expected
- Upload request normally 1-5 sec me backend tak pahunchta hai (network/file size par depend). Backend 202 + jobId turant deta hai; final `Saved` worker processing par depend karta hai.
