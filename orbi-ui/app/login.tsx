import { useEffect, useRef, useState } from "react";
import type { ComponentRef } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../components/common/AppText";
import Button from "../components/common/Button";
import GoogleLogin from "../components/common/GoogleLogin";
import InputField from "../components/common/InputField";
import OrbiMark from "../components/common/OrbiMark";
import { useUserStore } from "../stores/user/useUserStore";
import api from "../config/api";
import clientCatchError from "../config/clientCatchError";
import {
  validateEmail,
  validateOtp,
  validateRequiredPassword,
  validateStrongPassword,
} from "../config/validation";

const Login = () => {
  const { userName, login, setAuthTokens } = useUserStore();
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [keyboardHeight, setKeyboardHeight] = useState<number>(0);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const [resetVisible, setResetVisible] = useState<boolean>(false);
  const [resetEmail, setResetEmail] = useState<string>("");
  const [resetOtp, setResetOtp] = useState<string>("");
  const [resetPassword, setResetPassword] = useState<string>("");
  const [resetStep, setResetStep] = useState<"email" | "confirm">("email");
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [resetErrors, setResetErrors] = useState<{
    email?: string;
    otp?: string;
    password?: string;
  }>({});

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const formTopRef = useRef<number>(0);
  const activeFieldOffsetRef = useRef<number | null>(null);
  const fieldOffsetsRef = useRef<{ email: number; password: number }>({
    email: 0,
    password: 0,
  });

  const scrollToOffset = (offset: number) => {
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, formTopRef.current + offset - 96),
        animated: true,
      });
    }, 80);
  };

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates.height);
      if (activeFieldOffsetRef.current !== null) {
        scrollToOffset(activeFieldOffsetRef.current);
      }
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
      activeFieldOffsetRef.current = null;
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleFieldFocus = (field: "email" | "password") => {
    const offset = fieldOffsetsRef.current[field];
    activeFieldOffsetRef.current = offset;
    scrollToOffset(offset);
  };

  const handleLogin = async () => {
    const nextErrors = {
      email: validateEmail(email),
      password: validateRequiredPassword(password),
    };
    setErrors(nextErrors);

    if (nextErrors.email || nextErrors.password) {
      Toast.show({
        type: "error",
        text1: "Check Your Details",
        text2: nextErrors.email || nextErrors.password,
      });
      return;
    }

    setIsLoading(true);
    try {
      const response = await api.post("/auth/login", {
        email: email.trim(),
        password,
      });
      const result = response.data.data;
      const displayName = result.user.fullName || userName.trim() || email.split("@")[0] || "User";
      login(displayName, result.user.email);
      setAuthTokens(result.accessToken, result.refreshToken);

      Toast.show({
        type: "success",
        text1: "Welcome Back",
        text2: `Signed in as ${displayName}.`,
      });
      router.replace("/user");
    } catch (error: unknown) {
      clientCatchError(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenReset = () => {
    setResetEmail(email.trim());
    setResetOtp("");
    setResetPassword("");
    setResetErrors({});
    setResetStep("email");
    setResetVisible(true);
  };

  const handleRequestResetOtp = async () => {
    const targetEmail = resetEmail.trim();
    const emailError = validateEmail(targetEmail);
    setResetErrors({ email: emailError });
    if (emailError) {
      Toast.show({ type: "error", text1: "Invalid Email", text2: emailError });
      return;
    }
    setIsResetting(true);
    try {
      await api.post("/auth/forgot-password", { email: targetEmail });
      setResetStep("confirm");
      setResetErrors({});
      Toast.show({
        type: "info",
        text1: "Reset Code Sent",
        text2: `If an account exists for ${targetEmail}, a 6-digit code was sent.`,
      });
    } catch (error: unknown) {
      clientCatchError(error);
    } finally {
      setIsResetting(false);
    }
  };

  const handleConfirmReset = async () => {
    const targetEmail = resetEmail.trim();
    const trimmedOtp = resetOtp.trim();
    const nextErrors = {
      email: validateEmail(targetEmail),
      otp: validateOtp(trimmedOtp),
      password: validateStrongPassword(resetPassword),
    };
    setResetErrors(nextErrors);

    if (nextErrors.email || nextErrors.otp || nextErrors.password) {
      Toast.show({
        type: "error",
        text1: "Check Reset Fields",
        text2: nextErrors.email || nextErrors.otp || nextErrors.password,
      });
      return;
    }
    setIsResetting(true);
    try {
      await api.post("/auth/reset-password", {
        email: targetEmail,
        otp: trimmedOtp,
        newPassword: resetPassword,
      });
      setEmail(targetEmail);
      setPassword("");
      setResetVisible(false);
      Toast.show({
        type: "success",
        text1: "Password Reset",
        text2: "Sign in with your new password.",
      });
    } catch (error: unknown) {
      clientCatchError(error);
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={{
            paddingBottom: keyboardHeight > 0 ? keyboardHeight + 48 : 40,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          className="flex-1 px-6"
        >
          {/* Top Back Action */}
          <View className="h-12 justify-center pt-2">
            <Pressable
              accessibilityLabel="Go back"
              accessibilityRole="button"
              onPress={() => router.back()}
              className="h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            >
              <Ionicons name="chevron-back" size={18} color="#334155" />
            </Pressable>
          </View>

          {/* Editorial Header */}
          <View className="pb-6 pt-5">
            <OrbiMark size="md" className="mb-4" />
            <AppText className="text-3xl font-bold text-zinc-900">
              Sign in to Orbi
            </AppText>
            <AppText className="mt-1.5 text-base leading-6 text-slate-600">
              Access your saved notes, links, and collections.
            </AppText>
          </View>

          {/* Social SSO */}
          <View className="mb-5">
            <GoogleLogin redirectPath="/user" />
          </View>

          {/* Divider */}
          <View className="mb-5 flex-row items-center justify-center gap-3">
            <View className="h-px flex-1 bg-orbi-border" />
            <AppText className="text-sm text-slate-400">or</AppText>
            <View className="h-px flex-1 bg-orbi-border" />
          </View>

          {/* Credentials Form */}
          <View
            onLayout={(event) => {
              formTopRef.current = event.nativeEvent.layout.y;
            }}
            className="mb-6 gap-4"
          >
            <View
              onLayout={(event) => {
                fieldOffsetsRef.current.email = event.nativeEvent.layout.y;
              }}
            >
              <InputField
                label="Email address"
                placeholder="you@example.com"
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                error={errors.email}
                keyboardType="email-address"
                onFocus={() => handleFieldFocus("email")}
                onBlur={() => {
                  if (email.length > 0) {
                    setErrors((prev) => ({ ...prev, email: validateEmail(email) }));
                  }
                }}
              />
            </View>

            <View
              onLayout={(event) => {
                fieldOffsetsRef.current.password = event.nativeEvent.layout.y;
              }}
            >
              <InputField
                label="Password"
                placeholder="Enter your password"
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                }}
                error={errors.password}
                isPassword={true}
                onFocus={() => handleFieldFocus("password")}
                rightAction={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Forgot password"
                    className="min-w-[140px]"
                    onPress={handleOpenReset}
                  >
                    <AppText className="w-full text-right text-sm font-bold text-orbi-primary">
                      Forgot password?
                    </AppText>
                  </Pressable>
                }
              />
            </View>
          </View>

          <Button
            title="Sign In"
            variant="primary"
            size="lg"
            isLoading={isLoading}
            onPress={handleLogin}
            accessibilityLabel="Sign in button"
          />

          <View className="mt-8">
            <AppText className="w-full text-center text-base text-slate-600">
              Don't have an account?{" "}
              <AppText
                accessibilityRole="link"
                accessibilityLabel="Navigate to sign up"
                onPress={() => router.push("/signup")}
                className="font-bold text-orbi-primary"
              >
                Sign up
              </AppText>
            </AppText>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={resetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setResetVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={Platform.OS === "android" && keyboardHeight > 0 ? { paddingBottom: keyboardHeight } : undefined}
          className="flex-1 justify-end bg-zinc-950/35"
        >
          <View className="rounded-t-3xl border-t border-orbi-border bg-orbi-card px-5 pb-8 pt-3">
            <View className="mb-4 items-center">
              <View className="h-1 w-10 rounded-full bg-stone-300" />
            </View>

            <View className="mb-4 flex-row items-center justify-between">
              <AppText className="text-2xl font-bold text-zinc-900">Reset Password</AppText>
              <Pressable
                accessibilityLabel="Close reset password"
                accessibilityRole="button"
                onPress={() => setResetVisible(false)}
                className="h-9 w-9 items-center justify-center rounded-full border border-orbi-border bg-orbi-bg"
              >
                <Ionicons name="close" size={18} color="#475569" />
              </Pressable>
            </View>

            <View className="gap-3.5">
              <InputField
                label="Email address"
                placeholder="you@example.com"
                value={resetEmail}
                onChangeText={(text) => {
                  setResetEmail(text);
                  if (resetErrors.email) setResetErrors((prev) => ({ ...prev, email: undefined }));
                }}
                error={resetErrors.email}
                keyboardType="email-address"
              />

              {resetStep === "confirm" ? (
                <>
                  <InputField
                    label="6-digit OTP code"
                    placeholder="123456"
                    value={resetOtp}
                    onChangeText={(text) => {
                      setResetOtp(text);
                      if (resetErrors.otp) setResetErrors((prev) => ({ ...prev, otp: undefined }));
                    }}
                    error={resetErrors.otp}
                    keyboardType="number-pad"
                  />
                  <InputField
                    label="New password"
                    placeholder="At least 8 characters"
                    value={resetPassword}
                    onChangeText={(text) => {
                      setResetPassword(text);
                      if (resetErrors.password) {
                        setResetErrors((prev) => ({ ...prev, password: undefined }));
                      }
                    }}
                    error={resetErrors.password}
                    isPassword={true}
                  />
                </>
              ) : null}

              <Button
                title={resetStep === "email" ? "Send Reset Code" : "Update Password"}
                variant="primary"
                size="md"
                isLoading={isResetting}
                onPress={resetStep === "email" ? handleRequestResetOtp : handleConfirmReset}
                className="mt-2"
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

export default Login;
