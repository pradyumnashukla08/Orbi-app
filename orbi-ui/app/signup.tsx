import api from "../config/api";
import clientCatchError from "../config/clientCatchError";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import Toast from "react-native-toast-message";
import Button from "../components/common/Button";
import GoogleLogin from "../components/common/GoogleLogin";
import InputField from "../components/common/InputField";
import { useUserStore } from "../stores/user/useUserStore";

const SignUp = () => {
  const { userName } = useUserStore();
  const [fullName, setFullName] = useState<string>(userName || "");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [agreedToTerms, setAgreedToTerms] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const [pendingEmail, setPendingEmail] = useState("");
  const [otp, setOtp] = useState("");
  const handleSignUp = async () => {
    if (!fullName.trim() || !email.trim() || !password.trim()) {
      Toast.show({
        type: "error",
        text1: "Missing Information",
        text2: "Please fill in all fields to create your account.",
      });
      return;
    }

    if (!agreedToTerms) {
      Toast.show({
        type: "error",
        text1: "Terms Required",
        text2: "Please accept the Terms of Service to continue.",
      });
      return;
    }

    setIsLoading(true);
    try {
      if (pendingEmail) {
        const trimmedOtp = otp.trim();
        if (!/^\d{6}$/.test(trimmedOtp)) {
          Toast.show({
            type: "error",
            text1: "Invalid Code",
            text2: "Please enter the 6-digit verification code.",
          });
          return;
        }
        await api.post("/auth/verify-otp", { email: pendingEmail, otp: trimmedOtp });
        Toast.show({ type: "success", text1: "Email verified. Sign in to continue." });
        router.replace("/login");
      } else {
        await api.post("/auth/signup", { fullName: fullName.trim(), email: email.trim(), password });
        setPendingEmail(email.trim());
        Toast.show({
          type: "info",
          text1: "Verification Code Sent",
          text2: `Enter the 6-digit code sent to ${email.trim()}.`,
        });
      }
    } catch (error) {
      clientCatchError(error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        className="flex-1 px-6"
      >
        {/* Top Back Action */}
        <View className="h-12 justify-center pt-2">
          <Pressable
            accessibilityLabel="Go back"
            accessibilityRole="button"
            onPress={() => router.back()}
            className="h-10 w-10 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
          >
            <Text className="text-base text-slate-300">←</Text>
          </Pressable>
        </View>

        {/* Brand Header */}
        <View className="items-center pb-5 pt-3">
          <View className="mb-2 h-12 w-12 items-center justify-center rounded-2xl border border-orbi-glow/40 bg-purple-950/70 shadow-lg shadow-purple-500/20">
            <Text className="text-xl font-bold text-orbi-glow">✦</Text>
          </View>
          <Text className="text-sm font-bold uppercase tracking-widest text-orbi-glow">ORBI</Text>
          <Text className="mt-1 text-2xl font-black tracking-tight text-white">Create Your Account</Text>
          <Text className="mt-1 text-xs text-slate-400">Start building your second brain</Text>
        </View>

        {/* Social SSO Buttons */}
        <View className="gap-3 mb-5">
          <GoogleLogin redirectPath="/permissions" />
        </View>

        {/* Divider */}
        <View className="mb-5 flex-row items-center justify-center gap-3">
          <View className="h-px flex-1 bg-orbi-border" />
          <Text className="text-xs font-medium text-slate-500 uppercase tracking-wider">or</Text>
          <View className="h-px flex-1 bg-orbi-border" />
        </View>

        {pendingEmail ? (
          <View key="otp-form" className="mb-5 gap-3">
            <InputField
              label={"Verification code sent to " + pendingEmail}
              placeholder="6-digit code"
              value={otp}
              onChangeText={setOtp}
              keyboardType="number-pad"
            />
            <View className="flex-row items-center justify-between">
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setPendingEmail("");
                  setOtp("");
                }}
                className="py-1"
              >
                <Text className="text-xs font-semibold text-orbi-glow">← Change email</Text>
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
                <Text className="text-xs font-semibold text-slate-300">Resend code</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View key="signup-form">
            <View className="gap-3.5 mb-5">
              <InputField
                label="Full name"
                placeholder="Enter your full name"
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="words"
              />

              <InputField
                label="Email address"
                placeholder="you@example.com"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
              />

              <InputField
                label="Password"
                placeholder="Create a secure password"
                value={password}
                onChangeText={setPassword}
                isPassword={true}
              />
            </View>

            {/* Terms Agreement Checkbox */}
            <Pressable
              accessibilityLabel="Agree to Terms of Service and Privacy Policy"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agreedToTerms }}
              onPress={() => setAgreedToTerms(!agreedToTerms)}
              className="mb-6 flex-row items-start gap-3"
            >
              <View
                className={`mt-0.5 h-5 w-5 items-center justify-center rounded-md border ${
                  agreedToTerms ? "border-orbi-primary bg-orbi-primary" : "border-slate-600 bg-orbi-card"
                }`}
              >
                {agreedToTerms && <Text className="text-xs font-bold text-white">✓</Text>}
              </View>
              <Text className="flex-1 text-xs leading-relaxed text-slate-300">
                I agree to the <Text className="font-semibold text-orbi-glow">Terms of Service</Text> and{" "}
                <Text className="font-semibold text-orbi-glow">Privacy Policy</Text>
              </Text>
            </Pressable>
          </View>
        )}

        <Button
          key="signup-submit-btn"
          title={pendingEmail ? "Verify email" : "Create Account"}
          variant="primary"
          size="lg"
          isLoading={isLoading}
          onPress={handleSignUp}
          className="bg-orbi-primary active:bg-orbi-primaryDark border-orbi-glow shadow-lg shadow-purple-500/30"
          accessibilityLabel={pendingEmail ? "Verify email" : "Create Account button"}
        />

        {/* Footer Link */}
        <View className="mt-7 flex-row items-center justify-center gap-1.5">
          <Text className="text-xs text-slate-400">Already have an account?</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Navigate to sign in"
            onPress={() => router.push("/login")}
          >
            <Text className="text-xs font-bold text-orbi-glow">Sign In</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default SignUp;
