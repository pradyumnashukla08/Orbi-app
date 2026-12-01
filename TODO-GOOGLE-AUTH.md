# TODO — Google Auth (Web → Native)

Checklist for completing Google login across Web and Native. Web GIS is done; native flow is pending.

- [ ] Web GIS done (now)
- [ ] Dev Build setup: npx expo run:android
- [ ] SHA-1 fingerprint from Android keystore -> Add in Google Cloud Console
- [ ] Create Android OAuth Client ID + iOS OAuth Client ID
- [ ] Implement native redirect flow: App -> Browser -> Account Choose -> Redirect to App
- [ ] Test deep link: pointright://auth/callback

> Note: This app's actual scheme in `orbi-ui/app.json` is `orbi-ui`, so the real deep link
> will be `orbi-ui://auth/callback` (update the TODO blocks when implementing).
> Backend stays platform-agnostic — single endpoint `POST /api/v1/auth/google` accepts the
> Google idToken from both Web and Native (see TODO in `orbi-backend/src/modules/auth/auth.routes.ts`).
