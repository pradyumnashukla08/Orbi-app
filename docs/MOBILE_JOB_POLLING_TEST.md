# Mobile Job Polling - Manual Test

1. Backend chalao (RabbitMQ configured ho): `cd orbi-backend; npm run dev`. Worker ab isi command se auto-start hota hai; alag `npm run worker` ki zarurat nahi.
2. Mobile app open karo aur login karo.
3. Capture screen se ek screenshot/image upload karo.
4. Upload response me jobId aata hai; `sync/upload.ts` us jobId ke liye poller start karta hai.
5. **Bina refresh kiye** Home/Recent list dekho: RecentItemCard me status live update hona chahiye:
   - pehle `Queued` (spinner),
   - phir `Processing` (spinner),
   - phir green tick ke saath `Saved`.
6. Multiple files upload karo: har file ka apna status independently update hona chahiye.
7. App background karo: polling pause; foreground aane par resume aur final status update.
8. 60s se zyada lage to card me `Still Processing` + `Refresh` dikhega.
9. 401 aaye to polling quietly stop; crash/failed store overwrite nahi.

Expected: TIMEOUT message/text = "still processing, will update on refresh" (UI label: Still Processing + Refresh).
