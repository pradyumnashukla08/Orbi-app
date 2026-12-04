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

const SignUp = () => {
  const { userName, login } = useUserStore();
  const [fullName, setFullName] = useState<string>(userName || "");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [agreedToTerms, setAgreedToTerms] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [keyboardHeight, setKeyboardHeight] = useState<number>(0);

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
      await new Promise((resolve) => setTimeout(resolve, 600));
      login(fullName.trim(), email.trim());
      Toast.show({
        type: "success",
        text1: "Account Created",
        text2: `Welcome to Orbi, ${fullName.trim().split(" ")[0]}!`,
      });
      router.push("/permissions");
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
              Create your account
            </AppText>
            <AppText className="mt-1.5 text-base leading-6 text-zinc-400">
              Start building your personal knowledge base.
            </AppText>
          </View>

          {/* Social SSO */}
          <Pressable
            accessibilityLabel="Continue with Google"
            accessibilityRole="button"
            onPress={() => {
              login("Google Member", "google.member@orbi.internal");
              router.push("/permissions");
            }}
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

          {/* Registration Form */}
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
                onChangeText={setFullName}
                autoCapitalize="words"
                onFocus={() => handleFieldFocus("fullName")}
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
                placeholder="Create a secure password"
                value={password}
                onChangeText={setPassword}
                isPassword={true}
                onFocus={() => handleFieldFocus("password")}
              />
            </View>
          </View>

          {/* Terms Checkbox */}
          <Pressable
            accessibilityLabel="Agree to Terms of Service and Privacy Policy"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agreedToTerms }}
            onPress={() => setAgreedToTerms(!agreedToTerms)}
            className="mb-6 flex-row items-start gap-3"
          >
            <View
              className={`mt-0.5 h-5 w-5 items-center justify-center rounded-md border ${
                agreedToTerms ? "border-orbi-primary bg-orbi-primary" : "border-zinc-600 bg-orbi-card"
              }`}
            >
              {agreedToTerms && <Ionicons name="checkmark" size={13} color="#FFFFFF" />}
            </View>
            <AppText className="flex-1 text-sm leading-5 text-zinc-400">
              I agree to the <AppText className="font-bold text-zinc-200">Terms of Service</AppText> and{" "}
              <AppText className="font-bold text-zinc-200">Privacy Policy</AppText>
            </AppText>
          </Pressable>

          <Button
            title="Create Account"
            variant="primary"
            size="lg"
            isLoading={isLoading}
            onPress={handleSignUp}
            accessibilityLabel="Create Account button"
          />

          <View className="mt-7">
            <AppText className="w-full text-center text-base text-zinc-400">
              Already have an account?{" "}
              <AppText
                accessibilityRole="link"
                accessibilityLabel="Navigate to sign in"
                onPress={() => router.push("/login")}
                className="font-bold text-orbi-glow"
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
