import { View } from "react-native";
import Skeleton from "../common/Skeleton";

const GallerySkeleton = () => {
  return (
    <View className="flex-row flex-wrap justify-between gap-y-3">
      {[1, 2, 3, 4].map((key) => (
        <View
          key={key}
          className="rounded-2xl border border-orbi-border bg-orbi-card p-2"
          style={{ width: "48%" }}
        >
          <Skeleton width="100%" height={128} borderRadius={12} />
          <View className="gap-1.5 p-2">
            <Skeleton width="85%" height={14} borderRadius={4} />
            <Skeleton width="55%" height={12} borderRadius={4} />
          </View>
        </View>
      ))}
    </View>
  );
};

export default GallerySkeleton;
