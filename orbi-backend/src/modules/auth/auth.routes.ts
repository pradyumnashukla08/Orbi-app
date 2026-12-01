// TODO (PRODUCTION - Native Redirect Support):
// Currently only Web GIS idToken is verified here.
// For Native App production, support this flow:
// Mobile App -> Browser -> Google Account Choose -> Redirect to App (pointright://auth/callback) with auth code
// App will exchange code OR send Google idToken to this same endpoint.
// Later: Accept { idToken } OR { authCode } in req.body. If authCode comes, exchange it for idToken using Google OAuth2Client.getToken(authCode) then verify same way.
// Also add Android Client ID + iOS Client ID in .env (GOOGLE_ANDROID_CLIENT_ID, GOOGLE_IOS_CLIENT_ID) and verify audience accordingly.
// Keep single endpoint /api/auth/google for both Web + Native to avoid duplicate logic.

import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { authRateLimiter } from '../../middlewares/rateLimit.middleware.js';
import { validateBody } from '../../middlewares/validate.middleware.js';
import {
  forgotPassword,
  getMe,
  googleLogin,
  login,
  logout,
  resetPassword,
  rotateToken,
  signup,
  verifyOtp,
} from './auth.controller.js';
import {
  forgotPasswordSchema,
  googleLoginSchema,
  loginSchema,
  resetPasswordSchema,
  rotateTokenSchema,
  signupSchema,
  verifyOtpSchema,
} from './auth.validation.js';

export const authRoutes = Router();

authRoutes.post('/signup', authRateLimiter, validateBody(signupSchema), signup);
authRoutes.post('/verify-otp', authRateLimiter, validateBody(verifyOtpSchema), verifyOtp);
authRoutes.post('/login', authRateLimiter, validateBody(loginSchema), login);
authRoutes.post('/google', authRateLimiter, validateBody(googleLoginSchema), googleLogin);
authRoutes.post('/forgot-password', authRateLimiter, validateBody(forgotPasswordSchema), forgotPassword);
authRoutes.post('/reset-password', authRateLimiter, validateBody(resetPasswordSchema), resetPassword);
authRoutes.post('/rotate-token', authRateLimiter, validateBody(rotateTokenSchema), rotateToken);
authRoutes.get('/me', authenticate, getMe);
authRoutes.post('/logout', authenticate, logout);
