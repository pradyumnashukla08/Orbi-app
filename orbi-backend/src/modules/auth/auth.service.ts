import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { hashValue, verifyHash } from '../../utils/hash.js';
import { refreshTokenExpiry, signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt.js';
import sendMail from '../../utils/mailer.js';
import { toPublicUser } from '../user/user.mapper.js';
import { User } from '../user/user.model.js';
import type {
  ForgotPasswordInput,
  GoogleLoginInput,
  LoginInput,
  LoginResult,
  ResetPasswordInput,
  RotateTokenInput,
  RotateTokenResult,
  SignupInput,
  SignupResult,
  VerifyOtpInput,
  VerifyOtpResult,
} from './auth.interface.js';
import { getOtpTemplate } from '../../tamplates/email-tamplates/otp.tampltes.js';

const createOtp = (): string => env.TEST_OTP ?? randomInt(100000, 1000000).toString();

const EMAIL_SEND_TIMEOUT_MS = 30_000;

const sendOtpEmail = async (to: string, subject: string, html: string): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      sendMail(to, subject, html),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Email send timed out')), EMAIL_SEND_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

const googleClient = new OAuth2Client();

export const signup = async (input: SignupInput): Promise<SignupResult> => {
  const existingUser = await User.findOne({ email: input.email });

  if (existingUser && existingUser.isVerified) {
    throw ApiError.conflict('Email already registered');
  }

  if (existingUser && existingUser.provider !== 'local') {
    throw ApiError.conflict('Email already registered');
  }

  const otp = createOtp();
  const otpHash = hashValue(otp);
  const otpHashExpiry = new Date(Date.now() + env.OTP_EXPIRES_IN_MINUTES * 60 * 1000);
  const passwordHash = input.password
    ? await bcrypt.hash(input.password, env.BCRYPT_SALT_ROUNDS)
    : undefined;

  try {
      const otpData = getOtpTemplate({
        code: otp,
        purpose: "signup", 
        expiresInMinutes: env.OTP_EXPIRES_IN_MINUTES
      });


      await sendOtpEmail(input.email, otpData.subject, otpData.html);
  } catch (error) {
    console.error('[auth] Failed to send signup OTP email', error);
    if (!env.TEST_OTP) {
      throw ApiError.internal('Unable to send verification email. Please try again.');
    }
    console.warn('[auth] TEST_OTP is set — continuing signup without email delivery');
  }

  if (existingUser) {
    existingUser.fullName = input.fullName;
    if (passwordHash) existingUser.passwordHash = passwordHash;
    existingUser.otpHash = otpHash;
    existingUser.otpHashExpiry = otpHashExpiry;
    await existingUser.save();
    return { user: toPublicUser(existingUser) };
  }

  const user = await User.create({
    fullName: input.fullName,
    email: input.email,
    passwordHash,
    provider: input.provider,
    role: 'user',
    profileImageUrl: input.profileImageUrl,
    otpHash,
    otpHashExpiry,
  });

  return { user: toPublicUser(user) };
};

export const verifyOtp = async (input: VerifyOtpInput): Promise<VerifyOtpResult> => {
  const user = await User.findOne({ email: input.email }).select('+otpHash +otpHashExpiry');

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  if (!user.otpHash || !user.otpHashExpiry || user.otpHashExpiry.getTime() < Date.now()) {
    throw ApiError.badRequest('Invalid or expired OTP');
  }

  if (!verifyHash(input.otp, user.otpHash)) {
    throw ApiError.badRequest('Invalid or expired OTP');
  }

  user.otpHash = undefined;
  user.otpHashExpiry = undefined;
  user.isVerified = true;
  await user.save();

  return { user: toPublicUser(user) };
};

export const login = async (input: LoginInput): Promise<LoginResult> => {
  const user = await User.findOne({ email: input.email }).select('+passwordHash');

  if (!user) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  if (user.provider !== 'local' || !user.passwordHash) {
    throw ApiError.badRequest('This account uses Google sign-in');
  }

  const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);

  if (!isPasswordValid) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  if (!user.isVerified) {
    throw ApiError.forbidden('Email not verified. Please verify the OTP first');
  }

  const tokenPayload = {
    sub: user._id.toString(),
    role: user.role,
    provider: user.provider,
  };

  const accessToken = signAccessToken(tokenPayload);
  const refreshToken = signRefreshToken(tokenPayload);

  user.refreshTokenHash = hashValue(refreshToken);
  user.refreshTokenHashExpiry = refreshTokenExpiry();
  await user.save();

  return {
    user: toPublicUser(user),
    tokenType: 'Bearer',
    accessToken,
    refreshToken,
    accessTokenExpiresIn: env.JWT_ACCESS_EXPIRES_IN_SECONDS,
    refreshTokenExpiresIn: env.JWT_REFRESH_EXPIRES_IN_SECONDS,
  };
};

export const googleLogin = async (input: GoogleLoginInput): Promise<LoginResult> => {
  if (!env.GOOGLE_CLIENT_ID) {
    throw ApiError.internal('Google sign-in is not configured');
  }

  let email: string | undefined;
  let emailVerified: boolean | undefined;
  let fullName: string | undefined;
  let profileImageUrl: string | undefined;

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: input.idToken,
      audience: env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    email = payload?.email;
    emailVerified = payload?.email_verified;
    fullName = payload?.name;
    profileImageUrl = payload?.picture;
  } catch {
    throw ApiError.unauthorized('Invalid or expired Google token');
  }

  if (!email || emailVerified !== true) {
    throw ApiError.unauthorized('Google account email is not verified');
  }

  const normalizedEmail = email.toLowerCase();

  let user = await User.findOne({ email: normalizedEmail });

  if (user && user.provider !== 'google') {
    throw ApiError.badRequest('This account uses email and password login');
  }

  if (!user) {
    const fallbackName = normalizedEmail.split('@')[0] ?? normalizedEmail;
    user = await User.create({
      fullName: (fullName ?? fallbackName).slice(0, 80),
      email: normalizedEmail,
      provider: 'google',
      role: 'user',
      isVerified: true,
      profileImageUrl,
    });
  } else {
    let changed = false;
    if (!user.isVerified) {
      user.isVerified = true;
      changed = true;
    }
    if (profileImageUrl && user.profileImageUrl !== profileImageUrl) {
      user.profileImageUrl = profileImageUrl;
      changed = true;
    }
    if (changed) {
      await user.save();
    }
  }

  const tokenPayload = {
    sub: user._id.toString(),
    role: user.role,
    provider: user.provider,
  };

  const accessToken = signAccessToken(tokenPayload);
  const refreshToken = signRefreshToken(tokenPayload);

  user.refreshTokenHash = hashValue(refreshToken);
  user.refreshTokenHashExpiry = refreshTokenExpiry();
  await user.save();

  return {
    user: toPublicUser(user),
    tokenType: 'Bearer',
    accessToken,
    refreshToken,
    accessTokenExpiresIn: env.JWT_ACCESS_EXPIRES_IN_SECONDS,
    refreshTokenExpiresIn: env.JWT_REFRESH_EXPIRES_IN_SECONDS,
  };
};

export const logout = async (userId: string): Promise<void> => {
  await User.updateOne(
    { _id: userId },
    { $unset: { refreshTokenHash: 1, refreshTokenHashExpiry: 1 } },
  );
};

export const rotateToken = async (input: RotateTokenInput): Promise<RotateTokenResult> => {
  const payload = verifyRefreshToken(input.refreshToken);

  const user = await User.findById(payload.sub).select('+refreshTokenHash +refreshTokenHashExpiry');

  if (!user) {
    throw ApiError.unauthorized('Invalid refresh token');
  }

  if (
    !user.refreshTokenHash ||
    !user.refreshTokenHashExpiry ||
    user.refreshTokenHashExpiry.getTime() < Date.now()
  ) {
    throw ApiError.unauthorized('Invalid refresh token');
  }

  if (!verifyHash(input.refreshToken, user.refreshTokenHash)) {
    await User.updateOne(
      { _id: user._id },
      { $unset: { refreshTokenHash: 1, refreshTokenHashExpiry: 1 } },
    );
    throw ApiError.unauthorized('Invalid refresh token');
  }

  const tokenPayload = {
    sub: user._id.toString(),
    role: user.role,
    provider: user.provider,
  };

  const accessToken = signAccessToken(tokenPayload);
  const refreshToken = signRefreshToken(tokenPayload);

  user.refreshTokenHash = hashValue(refreshToken);
  user.refreshTokenHashExpiry = refreshTokenExpiry();
  await user.save();

  return {
    tokenType: 'Bearer',
    accessToken,
    refreshToken,
    accessTokenExpiresIn: env.JWT_ACCESS_EXPIRES_IN_SECONDS,
    refreshTokenExpiresIn: env.JWT_REFRESH_EXPIRES_IN_SECONDS,
  };
};

export const forgotPassword = async (input: ForgotPasswordInput): Promise<void> => {
  const user = await User.findOne({ email: input.email });

  if (!user || user.provider !== 'local') {
    return;
  }

  const otp = createOtp();
  user.otpHash = hashValue(otp);
  user.otpHashExpiry = new Date(Date.now() + env.OTP_EXPIRES_IN_MINUTES * 60 * 1000);
  await user.save();

  try {
    const otpEmail = getOtpTemplate({
      code: otp,
      purpose: 'password-reset',
      expiresInMinutes: env.OTP_EXPIRES_IN_MINUTES
    });
    await sendOtpEmail(user.email, otpEmail.subject, otpEmail.html);
  } catch (error) {
    console.error('[auth] Failed to send password reset OTP email', error);
  }
};

export const resetPassword = async (input: ResetPasswordInput): Promise<void> => {
  const user = await User.findOne({ email: input.email }).select('+otpHash +otpHashExpiry');

  if (
    !user ||
    user.provider !== 'local' ||
    !user.otpHash ||
    !user.otpHashExpiry ||
    user.otpHashExpiry.getTime() < Date.now() ||
    !verifyHash(input.otp, user.otpHash)
  ) {
    throw ApiError.badRequest('Invalid or expired OTP');
  }

  const passwordHash = await bcrypt.hash(input.newPassword, env.BCRYPT_SALT_ROUNDS);

  await User.updateOne(
    { _id: user._id },
    {
      $set: { passwordHash, isVerified: true },
      $unset: {
        otpHash: 1,
        otpHashExpiry: 1,
        refreshTokenHash: 1,
        refreshTokenHashExpiry: 1,
      },
    },
  );
};
