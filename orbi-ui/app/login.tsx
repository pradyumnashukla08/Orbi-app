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
import InputField from "../components/common/InputField";
import { useUserStore } from "../stores/user/useUserStore";

const Login = () => {
  const { userName, login } = useUserStore();
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [keyboardHeight, setKeyboardHeight] = useState<number>(0);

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
    if (!email.trim() || !password.trim()) {
      Toast.show({
        type: "error",
        text1: "Missing Credentials",
        text2: "Please enter your email and password.",
      });
      return;
    }

    setIsLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 600));
      const displayName = userName.trim() || email.split("@")[0] || "User";
      login(displayName, email.trim());

      Toast.show({
        type: "success",
        text1: "Welcome Back",
        text2: `Signed in as ${displayName}.`,
      });
      router.replace("/user");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSocialLogin = (provider: "Google") => {
    login(`${provider} Member`, `${provider.toLowerCase()}@orbi.internal`);
    Toast.show({
      type: "info",
      text1: `${provider} Sign In`,
      text2: `Authenticated with ${provider} SSO.`,
    });
    router.replace("/user");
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
              className="h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            >
              <Ionicons name="chevron-back" size={18} color="#D4D4D8" />
            </Pressable>
          </View>

          {/* Editorial Header */}
          <View className="pb-6 pt-5">
            <View className="mb-4 h-11 w-11 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card">
              <Ionicons name="planet-outline" size={22} color="#A78BFA" />
            </View>
            <AppText className="text-3xl font-bold text-zinc-100">
              Sign in to Orbi
            </AppText>
            <AppText className="mt-1.5 text-base leading-6 text-zinc-400">
              Access your saved notes, links, and collections.
            </AppText>
          </View>

          {/* Social SSO */}
          <Pressable
            accessibilityLabel="Continue with Google"
            accessibilityRole="button"
            onPress={() => handleSocialLogin("Google")}
            className="mb-5 flex-row items-center justify-center gap-2.5 rounded-xl border border-orbi-border bg-orbi-card px-4 py-3.5 active:bg-orbi-cardHover"
          >
            <Ionicons name="logo-google" size={18} color="#F4F4F5" />
            <AppText className="text-base font-bold text-zinc-100">
              {"Continue with Google\u2002"}
            </AppText>
          </Pressable>

          {/* Divider */}
          <View className="mb-5 flex-row items-center justify-center gap-3">
            <View className="h-px flex-1 bg-orbi-border" />
            <AppText className="text-sm text-zinc-500">or</AppText>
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
                onChangeText={setEmail}
                keyboardType="email-address"
                onFocus={() => handleFieldFocus("email")}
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
                onChangeText={setPassword}
                isPassword={true}
                onFocus={() => handleFieldFocus("password")}
                rightAction={
                  <Pressable
                    accessibilityRole="button"
                    className="min-w-[140px]"
                    onPress={() =>
                      Toast.show({
                        type: "info",
                        text1: "Password Reset",
                        text2: "Reset instructions sent to your email.",
                      })
                    }
                  >
                    <AppText className="w-full text-right text-sm font-bold text-orbi-glow">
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
            <AppText className="w-full text-center text-base text-zinc-400">
              Don't have an account?{" "}
              <AppText
                accessibilityRole="link"
                accessibilityLabel="Navigate to sign up"
                onPress={() => router.push("/signup")}
                className="font-bold text-orbi-glow"
              >
                Sign up
              </AppText>
            </AppText>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default Login;
