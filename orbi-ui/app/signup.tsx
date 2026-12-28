import { useEffect, useRef, useState } from "react";
import type { ComponentRef } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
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
  validateFullName,
  validateOtp,
  validateStrongPassword,
} from "../config/validation";

const SignUp = () => {
  const { userName } = useUserStore();
  const [fullName, setFullName] = useState<string>(userName || "");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [agreedToTerms, setAgreedToTerms] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [keyboardHeight, setKeyboardHeight] = useState<number>(0);

  const [pendingEmail, setPendingEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [errors, setErrors] = useState<{
    fullName?: string;
    email?: string;
    password?: string;
    terms?: string;
    otp?: string;
  }>({});

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const formTopRef = useRef<number>(0);
  const activeFieldOffsetRef = useRef<number | null>(null);
  const fieldOffsetsRef = useRef<{ fullName: number; email: number; password: number }>({
    fullName: 0,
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

  const handleFieldFocus = (field: "fullName" | "email" | "password") => {
    const offset = fieldOffsetsRef.current[field];
    activeFieldOffsetRef.current = offset;
    scrollToOffset(offset);
  };

  const handleSignUp = async () => {
    if (pendingEmail) {
      const trimmedOtp = otp.trim();
      const otpError = validateOtp(trimmedOtp);
      setErrors({ otp: otpError });
      if (otpError) {
        Toast.show({
          type: "error",
          text1: "Invalid Code",
          text2: otpError,
        });
        return;
      }

      setIsLoading(true);
      try {
        await api.post("/auth/verify-otp", { email: pendingEmail, otp: trimmedOtp });
        Toast.show({ type: "success", text1: "Email verified. Sign in to continue." });
        router.replace("/login");
      } catch (error) {
        clientCatchError(error);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    const nextErrors = {
      fullName: validateFullName(fullName),
      email: validateEmail(email),
      password: validateStrongPassword(password),
      terms: agreedToTerms ? undefined : "Please accept the Terms of Service and Privacy Policy.",
    };
    setErrors(nextErrors);

    if (nextErrors.fullName || nextErrors.email || nextErrors.password || nextErrors.terms) {
      Toast.show({
        type: "error",
        text1: "Check Your Details",
        text2: nextErrors.fullName || nextErrors.email || nextErrors.password || nextErrors.terms,
      });
      return;
    }

    setIsLoading(true);
    try {
      await api.post("/auth/signup", { fullName: fullName.trim(), email: email.trim(), password });
      setPendingEmail(email.trim());
      setErrors({});
      Toast.show({
        type: "info",
        text1: "Verification Code Sent",
        text2: `Enter the 6-digit code sent to ${email.trim()}.`,
      });
    } catch (error) {
      clientCatchError(error);
    } finally {
      setIsLoading(false);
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
          <View className="pb-6 pt-4">
            <OrbiMark size="md" className="mb-4" />
            <AppText className="text-3xl font-bold text-zinc-900">
              Create your account
            </AppText>
            <AppText className="mt-1.5 text-base leading-6 text-slate-600">
              Start building your personal knowledge base.
            </AppText>
          </View>

          {/* Social SSO */}
          <View className="mb-5">
            <GoogleLogin redirectPath="/permissions" />
          </View>

          {/* Divider */}
          <View className="mb-5 flex-row items-center justify-center gap-3">
            <View className="h-px flex-1 bg-orbi-border" />
            <AppText className="text-sm text-slate-400">or</AppText>
            <View className="h-px flex-1 bg-orbi-border" />
          </View>

          {pendingEmail ? (
            <View key="otp-form" className="mb-6 gap-3.5">
              <InputField
                label={"Verification code sent to " + pendingEmail}
                placeholder="6-digit code"
                value={otp}
                onChangeText={(text) => {
                  setOtp(text);
                  if (errors.otp) setErrors((prev) => ({ ...prev, otp: undefined }));
                }}
                error={errors.otp}
                keyboardType="number-pad"
              />
              <View className="flex-row items-center justify-between">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setPendingEmail("");
                    setOtp("");
                    setErrors({});
                  }}
                  className="py-1"
                >
                  <AppText className="text-sm font-bold text-orbi-primary">← Change email</AppText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={isLoading}
                  onPress={async () => {
                    setIsLoading(true);
                    try {
                      await api.post("/auth/signup", {
                        fullName: fullName.trim(),
                        email: pendingEmail,
                        password,
                      });
                      Toast.show({
                        type: "info",
                        text1: "Code Resent",
                        text2: `Check inbox and spam folder for ${pendingEmail}.`,
                      });
                    } catch (error) {
                      clientCatchError(error);
                    } finally {
                      setIsLoading(false);
                    }
                  }}
                  className="py-1"
                >
                  <AppText className="text-sm font-bold text-slate-700">Resend code</AppText>
                </Pressable>
              </View>
            </View>
          ) : (
            <View key="signup-form">
              <View
                onLayout={(event) => {
                  formTopRef.current = event.nativeEvent.layout.y;
                }}
                className="mb-5 gap-3.5"
              >
                <View
                  onLayout={(event) => {
                    fieldOffsetsRef.current.fullName = event.nativeEvent.layout.y;
                  }}
                >
                  <InputField
                    label="Full name"
                    placeholder="Enter your full name"
                    value={fullName}
                    onChangeText={(text) => {
                      setFullName(text);
                      if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
                    }}
                    error={errors.fullName}
                    autoCapitalize="words"
                    onFocus={() => handleFieldFocus("fullName")}
                    onBlur={() => {
                      if (fullName.length > 0) {
                        setErrors((prev) => ({ ...prev, fullName: validateFullName(fullName) }));
                      }
                    }}
                  />
                </View>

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
                    placeholder="At least 8 characters"
                    value={password}
                    onChangeText={(text) => {
                      setPassword(text);
                      if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                    }}
                    error={errors.password}
                    isPassword={true}
                    onFocus={() => handleFieldFocus("password")}
                    onBlur={() => {
                      if (password.length > 0) {
                        setErrors((prev) => ({
                          ...prev,
                          password: validateStrongPassword(password),
                        }));
                      }
                    }}
                  />
                </View>
              </View>

              {/* Terms Checkbox */}
              <View className="mb-6">
                <Pressable
                  accessibilityLabel="Agree to Terms of Service and Privacy Policy"
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: agreedToTerms }}
                  onPress={() => {
                    const next = !agreedToTerms;
                    setAgreedToTerms(next);
                    if (next && errors.terms) setErrors((prev) => ({ ...prev, terms: undefined }));
                  }}
                  className="flex-row items-start gap-3"
                >
                  <View
                    className={`mt-0.5 h-5 w-5 items-center justify-center rounded-md border ${
                      errors.terms
                        ? "border-rose-500 bg-orbi-card"
                        : agreedToTerms
                          ? "border-orbi-primary bg-orbi-primary"
                          : "border-slate-300 bg-orbi-card"
                    }`}
                  >
                    {agreedToTerms && <Ionicons name="checkmark" size={13} color="#FFFFFF" />}
                  </View>
                  <AppText className="flex-1 text-sm leading-5 text-slate-600">
                    I agree to the <AppText className="font-bold text-zinc-900">Terms of Service</AppText> and{" "}
                    <AppText className="font-bold text-zinc-900">Privacy Policy</AppText>
                  </AppText>
                </Pressable>
                <View className="mt-2 flex-row flex-wrap gap-4">
                  <AppText accessibilityRole="link" onPress={() => router.push("/guide?page=terms")} className="py-2 font-semibold text-blue-700">Read terms</AppText>
                  <AppText accessibilityRole="link" onPress={() => router.push("/guide?page=privacy")} className="py-2 font-semibold text-blue-700">Read privacy policy</AppText>
                </View>
                {errors.terms ? (
                  <AppText className="mt-1.5 text-sm text-rose-600">{errors.terms}</AppText>
                ) : null}
              </View>
            </View>
          )}

          <Button
            key="signup-submit-btn"
            title={pendingEmail ? "Verify email" : "Create Account"}
            variant="primary"
            size="lg"
            isLoading={isLoading}
            onPress={handleSignUp}
            accessibilityLabel={pendingEmail ? "Verify email" : "Create Account button"}
          />

          <View className="mt-7">
            <AppText className="w-full text-center text-base text-slate-600">
              Already have an account?{" "}
              <AppText
                accessibilityRole="link"
                accessibilityLabel="Navigate to sign in"
                onPress={() => router.push("/login")}
                className="font-bold text-orbi-primary"
              >
                Sign in
              </AppText>
            </AppText>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default SignUp;
