import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../common/AppText";
import type { BrainItem, CaptureType } from "../../stores/user/useUserStore";

type RecentItemCardProps = {
  item: BrainItem;
  onPress?: (item: BrainItem) => void;
};

const TYPE_CONFIG: Record<
  CaptureType,
  { icon: keyof typeof Ionicons.glyphMap; color: string }
> = {
  note: { icon: "document-text-outline", color: "#34D399" },
  link: { icon: "link-outline", color: "#38BDF8" },
  image: { icon: "image-outline", color: "#A78BFA" },
  voice: { icon: "mic-outline", color: "#FB7185" },
  file: { icon: "document-outline", color: "#FBBF24" },
};

const RecentItemCard = ({ item, onPress }: RecentItemCardProps) => {
  const config = TYPE_CONFIG[item.type] ?? TYPE_CONFIG.note;

  return (
    <Pressable
      accessibilityLabel={`Open ${item.title}`}
      accessibilityRole="button"
      onPress={() => onPress?.(item)}
      className="flex-row items-center justify-between rounded-xl border border-orbi-border bg-orbi-card p-4 active:border-orbi-borderLight active:bg-orbi-cardHover"
    >
      <View className="flex-1 flex-row items-start gap-3 pr-2">
        <View className="mt-0.5 h-10 w-10 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg">
          <Ionicons name={config.icon} size={20} color={config.color} />
        </View>

        <View className="flex-1">
          <AppText className="text-base font-bold leading-6 text-zinc-100">
            {item.title}
          </AppText>
          <AppText className="mt-1 text-sm leading-5 text-zinc-400">
            {item.snippet}
          </AppText>
          <AppText className="mt-1.5 text-sm text-zinc-500">
            {item.collection} · {item.timestamp}
          </AppText>
        </View>
      </View>

      <Ionicons name="chevron-forward" size={16} color="#52525B" />
    </Pressable>
  );
};

export default RecentItemCard;
