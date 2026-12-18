import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../components/common/AppText";
import OnboardingSlideVisual from "../components/common/OnboardingSlideVisual";
import OrbiMark from "../components/common/OrbiMark";
import { useUserStore } from "../stores/user/useUserStore";

type OnboardingSlide = {
  title: string;
  subtitle: string;
  step: number;
};

const SLIDES: OnboardingSlide[] = [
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

const Onboarding = () => {
  const { isAuthenticated, hasHydrated } = useUserStore();
  const [currentStep, setCurrentStep] = useState<number>(0);

  useEffect(() => {
    if (hasHydrated && isAuthenticated) {
      router.replace("/user");
    }
  }, [hasHydrated, isAuthenticated]);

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
        <View className="h-12 flex-row items-center justify-between">
          {currentStep > 0 ? (
            <Pressable
              accessibilityLabel="Previous slide"
              accessibilityRole="button"
              onPress={() => setCurrentStep(currentStep - 1)}
              className="h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            >
              <Ionicons name="chevron-back" size={20} color="#334155" />
            </Pressable>
          ) : (
            <View className="flex-row items-center gap-2.5">
              <OrbiMark size="sm" />
              <AppText className="text-lg font-bold text-zinc-900">Orbi</AppText>
            </View>
          )}

          <Pressable
            accessibilityLabel="Skip onboarding"
            accessibilityRole="button"
            onPress={handleSkip}
            className="min-w-[72px] rounded-full px-3 py-1.5 active:bg-orbi-cardHover"
          >
            <AppText className="w-full text-right text-base font-bold text-slate-500">
              Skip
            </AppText>
          </Pressable>
        </View>

        <View className="min-h-[260px] items-center justify-center py-4">
          <OnboardingSlideVisual step={currentStep} />
        </View>

        <View className="gap-7">
          <View className="px-1">
            <AppText className="text-3xl font-bold leading-9 text-zinc-900">
              {slide.title}
            </AppText>
            <AppText className="mt-2.5 text-base leading-6 text-slate-600">
              {slide.subtitle}
            </AppText>
          </View>

          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-row items-center gap-1.5">
              {SLIDES.map((s) => {
                const isActive = s.step === currentStep;
                return (
                  <View
                    key={s.step}
                    className={`h-2 rounded-full ${
                      isActive ? "w-7 bg-orbi-primary" : "w-2 bg-stone-300"
                    }`}
                  />
                );
              })}
            </View>

            <Pressable
              accessibilityLabel={currentStep === SLIDES.length - 1 ? "Get Started" : "Next step"}
              accessibilityRole="button"
              onPress={handleNext}
              className="min-w-[190px] flex-row items-center justify-center gap-2 rounded-full bg-orbi-primary px-5 py-3.5 active:bg-orbi-primaryDark"
            >
              <AppText className="flex-1 text-center text-lg font-bold text-white">
                {currentStep === SLIDES.length - 1 ? "Get Started" : "Continue"}
              </AppText>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
};

export default Onboarding;
