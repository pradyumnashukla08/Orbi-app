import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../components/common/AppText";
import OnboardingSlideVisual from "../components/common/OnboardingSlideVisual";
import { useUserStore } from "../stores/user/useUserStore";

type StarterSlide = {
  step: number;
  title: string;
  subtitle: string;
};

const SLIDES: StarterSlide[] = [
  {
    step: 0,
    title: "Save everything that matters",
    subtitle: "Notes, links, screenshots, files, and voice memos in one calm, private workspace.",
  },
  {
    step: 1,
    title: "Organized without the busywork",
    subtitle: "Automatic tagging, concise summaries, and clean collections out of the box.",
  },
  {
    step: 2,
    title: "Find anything in seconds",
    subtitle: "Search in plain language across everything you have captured.",
  },
];

const StarterSlides = () => {
  const { isAuthenticated, hasHydrated } = useUserStore();
  const [currentStep, setCurrentStep] = useState<number>(0);

  useEffect(() => {
    if (hasHydrated && isAuthenticated) {
      router.replace("/user");
    }
  }, [hasHydrated, isAuthenticated]);

  if (!hasHydrated || isAuthenticated) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-orbi-bg">
        <View className="items-center">
          <View className="mb-4 h-16 w-16 items-center justify-center rounded-2xl border border-orbi-border bg-orbi-card">
            <Ionicons name="planet-outline" size={30} color="#A78BFA" />
          </View>
          <AppText className="text-3xl font-bold text-zinc-100">Orbi</AppText>
          <AppText className="mt-1.5 text-base text-zinc-400">
            Personal Knowledge Base
          </AppText>
          <ActivityIndicator size="small" color="#7C5CFF" className="mt-6" />
        </View>
      </SafeAreaView>
    );
  }

  const handleNext = () => {
    if (currentStep < SLIDES.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      router.push("/signup");
    }
  };

  const handleSkip = () => {
    router.push("/login");
  };

  const slide = SLIDES[currentStep];

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <View className="flex-1 justify-between px-6 pb-8 pt-2">
        {/* Top Bar */}
        <View className="h-12 flex-row items-center justify-between">
          {currentStep > 0 ? (
            <Pressable
              accessibilityLabel="Previous slide"
              accessibilityRole="button"
              onPress={() => setCurrentStep(currentStep - 1)}
              className="h-10 w-10 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            >
              <Ionicons name="chevron-back" size={20} color="#D4D4D8" />
            </Pressable>
          ) : (
            <View className="flex-1 flex-row items-center gap-2.5">
              <View className="h-8 w-8 items-center justify-center rounded-lg border border-orbi-border bg-orbi-card">
                <Ionicons name="planet-outline" size={17} color="#A78BFA" />
              </View>
              <AppText className="flex-1 text-lg font-bold text-zinc-100">Orbi</AppText>
            </View>
          )}

          <Pressable
            accessibilityLabel="Skip to sign in"
            accessibilityRole="button"
            onPress={handleSkip}
            className="min-w-[72px] rounded-lg px-3 py-1.5 active:bg-orbi-card"
          >
            <AppText className="w-full text-right text-base font-bold text-zinc-400">
              Skip
            </AppText>
          </Pressable>
        </View>

        {/* Center Visual */}
        <View className="min-h-[260px] items-center justify-center py-4">
          <OnboardingSlideVisual step={currentStep} />
        </View>

        {/* Editorial Copy & Controls */}
        <View className="gap-7">
          <View className="px-1">
            <AppText className="text-3xl font-bold leading-9 text-zinc-100">
              {slide.title}
            </AppText>
            <AppText className="mt-2.5 text-base leading-6 text-zinc-400">
              {slide.subtitle}
            </AppText>
          </View>

          <View className="gap-4">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-row items-center gap-1.5">
                {SLIDES.map((s) => {
                  const isActive = s.step === currentStep;
                  return (
                    <View
                      key={s.step}
                      className={`h-2 rounded-full ${
                        isActive ? "w-7 bg-orbi-primary" : "w-2 bg-zinc-700"
                      }`}
                    />
                  );
                })}
              </View>

              <Pressable
                accessibilityLabel={currentStep === SLIDES.length - 1 ? "Get Started" : "Next slide"}
                accessibilityRole="button"
                onPress={handleNext}
                className="min-w-[190px] flex-row items-center justify-center gap-2 rounded-xl bg-orbi-primary px-5 py-3.5 active:bg-orbi-primaryDark"
              >
                <AppText className="flex-1 text-center text-lg font-bold text-white">
                  {currentStep === SLIDES.length - 1 ? "Get Started" : "Continue"}
                </AppText>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
              </Pressable>
            </View>

            <View className="pt-1">
              <AppText className="w-full text-center text-base text-zinc-400">
                Already have an account?{" "}
                <AppText
                  accessibilityRole="link"
                  accessibilityLabel="Sign In"
                  onPress={() => router.push("/login")}
                  className="font-bold text-orbi-glow"
                >
                  Sign in
                </AppText>
              </AppText>
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
};

export default StarterSlides;
