import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../components/common/AppText";
import Button from "../components/common/Button";

const TRUST_POINTS: {
  id: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    id: "control",
    title: "Your data, your control",
    subtitle: "You decide what to save, index, and organize.",
    icon: "shield-checkmark-outline",
  },
  {
    id: "security",
    title: "Stored securely",
    subtitle: "Protected with AES-256 end-to-end encryption.",
    icon: "lock-closed-outline",
  },
  {
    id: "private",
    title: "Used only for you",
    subtitle: "Never sold, mined, or shared with third parties.",
    icon: "eye-off-outline",
  },
];

const Permissions = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const handleContinue = async () => {
    setIsLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 600));
      Toast.show({
        type: "success",
        text1: "Vault Ready",
        text2: "Your private workspace is configured.",
      });
      router.replace("/user");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40, flexGrow: 1, justifyContent: "space-between" }}
        showsVerticalScrollIndicator={false}
        className="flex-1 px-6"
      >
        <View>
          <View className="h-12 justify-center pt-2">
            <Pressable
              accessibilityLabel="Go back"
              accessibilityRole="button"
              onPress={() => router.back()}
              className="h-10 w-10 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            >
              <Ionicons name="chevron-back" size={20} color="#D4D4D8" />
            </Pressable>
          </View>

          <View className="pb-6 pt-6">
            <View className="mb-4 h-12 w-12 items-center justify-center rounded-2xl border border-orbi-border bg-orbi-card">
              <Ionicons name="lock-closed-outline" size={22} color="#A78BFA" />
            </View>
            <AppText className="text-3xl font-bold leading-9 text-zinc-100">
              Private by default
            </AppText>
            <AppText className="mt-2 text-base leading-6 text-zinc-400">
              Your content stays encrypted and accessible only to you. We only index what you explicitly save.
            </AppText>
          </View>

          <View className="mb-8 gap-3">
            {TRUST_POINTS.map((point) => (
              <View
                key={point.id}
                className="flex-row items-center gap-3.5 rounded-xl border border-orbi-border bg-orbi-card p-4"
              >
                <View className="h-11 w-11 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg">
                  <Ionicons name={point.icon} size={20} color="#A78BFA" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-100">
                    {point.title}
                  </AppText>
                  <AppText className="mt-0.5 text-sm leading-5 text-zinc-400">
                    {point.subtitle}
                  </AppText>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View className="pt-4">
          <Button
            title="Continue to Workspace"
            variant="primary"
            size="lg"
            isLoading={isLoading}
            onPress={handleContinue}
            accessibilityLabel="Continue to Workspace"
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default Permissions;
