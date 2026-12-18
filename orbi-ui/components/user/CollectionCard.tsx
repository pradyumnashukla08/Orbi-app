import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../common/AppText";
import type { Collection } from "../../stores/user/useUserStore";

type CollectionCardProps = {
  collection: Collection;
  onPress?: (collection: Collection) => void;
};

const ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  "💼": "briefcase-outline",
  "💡": "bulb-outline",
  "📚": "book-outline",
  "🌿": "leaf-outline",
  "🎨": "color-palette-outline",
  "📊": "bar-chart-outline",
  "✈️": "airplane-outline",
  "📁": "folder-outline",
  "🚀": "rocket-outline",
  "🎯": "compass-outline",
  "🧠": "layers-outline",
  "⚡": "flash-outline",
  "🌟": "star-outline",
  "📸": "camera-outline",
};

const resolveCollectionIcon = (value: string): keyof typeof Ionicons.glyphMap => {
  if (value in ICON_MAP) {
    return ICON_MAP[value];
  }
  if (value in Ionicons.glyphMap) {
    return value as keyof typeof Ionicons.glyphMap;
  }
  return "folder-outline";
};

const CollectionCard = ({ collection, onPress }: CollectionCardProps) => {
  const iconName = resolveCollectionIcon(collection.emoji);

  return (
    <Pressable
      accessibilityLabel={`Open collection ${collection.name}`}
      accessibilityRole="button"
      onPress={() => onPress?.(collection)}
      className="flex-1 min-w-[46%] rounded-2xl border border-orbi-border bg-orbi-card p-4 active:border-orbi-borderLight active:bg-orbi-cardHover"
    >
      <View
        style={{ backgroundColor: `${collection.accentColor}1A` }}
        className="mb-3 h-10 w-10 items-center justify-center rounded-xl"
      >
        <Ionicons name={iconName} size={20} color={collection.accentColor} />
      </View>

      <AppText className="text-lg font-bold text-zinc-900">{collection.name}</AppText>
      <AppText className="mt-1 text-sm text-slate-500">
        {collection.count} item{collection.count === 1 ? "" : "s"}
      </AppText>

      <View className="mt-3 flex-row items-center justify-between border-t border-orbi-border pt-2.5">
        <View
          style={{ backgroundColor: collection.accentColor }}
          className="h-1 w-6 rounded-full"
        />
        <Ionicons name="chevron-forward" size={15} color="#94A3B8" />
      </View>
    </Pressable>
  );
};

export default CollectionCard;
