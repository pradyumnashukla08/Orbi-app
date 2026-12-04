import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AppText from "./AppText";

type OnboardingSlideVisualProps = {
  step: number;
};

type PreviewRow = {
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  title: string;
  meta: string;
};

const CAPTURE_ROWS: PreviewRow[] = [
  {
    icon: "link-outline",
    accent: "#38BDF8",
    title: "Distributed Systems Paper",
    meta: "arxiv.org · Research",
  },
  {
    icon: "document-text-outline",
    accent: "#34D399",
    title: "Q3 Product Architecture Notes",
    meta: "Note · Work",
  },
  {
    icon: "mic-outline",
    accent: "#FB7185",
    title: "Founder Sync Voice Memo",
    meta: "02:14 · Ideas",
  },
];

const CATEGORY_TILES: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  count: string;
  color: string;
}[] = [
  { icon: "document-text-outline", label: "Notes", count: "24", color: "#34D399" },
  { icon: "link-outline", label: "Links", count: "18", color: "#38BDF8" },
  { icon: "folder-outline", label: "Files", count: "12", color: "#FBBF24" },
  { icon: "mic-outline", label: "Voice", count: "7", color: "#FB7185" },
];

const OnboardingSlideVisual = ({ step }: OnboardingSlideVisualProps) => {
  if (step === 0) {
    return (
      <View className="w-full gap-3">
        {CAPTURE_ROWS.map((row, index) => (
          <View
            key={row.title}
            className={`flex-row items-center gap-3 rounded-xl border p-4 ${
              index === 0
                ? "border-orbi-borderLight bg-orbi-cardHover"
                : "border-orbi-border bg-orbi-card"
            }`}
          >
            <View className="h-10 w-10 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg">
              <Ionicons name={row.icon} size={20} color={row.accent} />
            </View>
            <View className="flex-1 pr-2">
              <AppText className="text-base font-bold text-zinc-100">{row.title}</AppText>
              <AppText className="mt-1 text-sm text-zinc-400">{row.meta}</AppText>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#52525B" />
          </View>
        ))}
      </View>
    );
  }

  if (step === 1) {
    return (
      <View className="w-full gap-3">
        <View className="flex-row items-center justify-between rounded-xl border border-orbi-borderLight bg-orbi-card p-4">
          <View className="flex-1 flex-row items-center gap-3 pr-2">
            <View className="h-10 w-10 items-center justify-center rounded-lg border border-orbi-primary/30 bg-orbi-primary/15">
              <Ionicons name="layers-outline" size={19} color="#A78BFA" />
            </View>
            <View className="flex-1">
              <AppText className="text-base font-bold text-zinc-100">
                Auto-Indexed Vault
              </AppText>
              <AppText className="mt-0.5 text-sm text-zinc-400">
                Tagged and grouped automatically
              </AppText>
            </View>
          </View>
          <View className="min-w-[78px] rounded-md bg-emerald-500/15 px-2.5 py-1">
            <AppText className="w-full text-center text-sm font-bold text-emerald-400">
              Synced
            </AppText>
          </View>
        </View>

        <View className="flex-row flex-wrap gap-2.5">
          {CATEGORY_TILES.map((tile) => (
            <View
              key={tile.label}
              className="w-[48%] flex-row items-center justify-between rounded-xl border border-orbi-border bg-orbi-card p-3.5"
            >
              <View className="flex-1 flex-row items-center gap-2 pr-1">
                <Ionicons name={tile.icon} size={18} color={tile.color} />
                <AppText className="flex-1 text-base font-bold text-zinc-200">
                  {tile.label}
                </AppText>
              </View>
              <AppText className="text-sm font-bold text-zinc-400">{tile.count}</AppText>
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View className="w-full gap-3">
      <View className="flex-row items-center gap-2.5 rounded-xl border border-orbi-primary/60 bg-orbi-card px-4 py-3.5">
        <Ionicons name="search-outline" size={19} color="#A78BFA" />
        <AppText className="flex-1 text-base font-normal text-zinc-100">
          startup pitch notes from last month
        </AppText>
        <View className="min-w-[64px] rounded-md border border-orbi-border bg-orbi-bg px-2.5 py-1">
          <AppText className="w-full text-center text-xs font-bold text-zinc-300">
            2 hits
          </AppText>
        </View>
      </View>

      <View className="flex-row items-center gap-3 rounded-xl border border-orbi-border bg-orbi-card p-4">
        <View className="h-10 w-10 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg">
          <Ionicons name="document-text-outline" size={18} color="#34D399" />
        </View>
        <View className="flex-1 pr-2">
          <AppText className="text-base font-bold text-zinc-100">
            YC Application Draft
          </AppText>
          <AppText className="mt-0.5 text-sm text-zinc-400">Ideas · Sep 18</AppText>
        </View>
        <Ionicons name="chevron-forward" size={16} color="#52525B" />
      </View>

      <View className="flex-row items-center gap-3 rounded-xl border border-orbi-border bg-orbi-card p-4">
        <View className="h-10 w-10 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg">
          <Ionicons name="mic-outline" size={18} color="#FB7185" />
        </View>
        <View className="flex-1 pr-2">
          <AppText className="text-base font-bold text-zinc-100">
            Voice Note: Pitch Structure
          </AppText>
          <AppText className="mt-0.5 text-sm text-zinc-400">Audio · Sep 22</AppText>
        </View>
        <Ionicons name="chevron-forward" size={16} color="#52525B" />
      </View>
    </View>
  );
};

export default OnboardingSlideVisual;
