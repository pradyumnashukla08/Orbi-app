import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useUserStore, type BrainItem, type CaptureType, type JobStatus } from "../../stores/user/useUserStore";
import { startJobPolling } from "../../sync/jobPolling";
import { retryUpload } from "../../sync/upload";

type RecentItemCardProps = {
  item: BrainItem;
  onPress?: (item: BrainItem) => void;
};

const JOB_LABEL: Partial<Record<JobStatus, { label: string; color: string; spin: boolean }>> = {
  QUEUED: { label: "Queued", color: "text-amber-300", spin: true },
  PROCESSING: { label: "Processing", color: "text-sky-300", spin: true },
  DONE: { label: "Saved", color: "text-emerald-300", spin: false },
  FAILED: { label: "Failed", color: "text-rose-300", spin: false },
  TIMEOUT: { label: "Still Processing", color: "text-amber-300", spin: false },
};

const TYPE_CONFIG: Record<CaptureType, { icon: string; bg: string; border: string }> = {
  note: { icon: "N", bg: "bg-emerald-950/70", border: "border-emerald-600/40" },
  link: { icon: "L", bg: "bg-sky-950/70", border: "border-sky-600/40" },
  image: { icon: "I", bg: "bg-purple-950/70", border: "border-purple-600/40" },
  voice: { icon: "V", bg: "bg-rose-950/70", border: "border-rose-600/40" },
  file: { icon: "F", bg: "bg-amber-950/70", border: "border-amber-600/40" },
};

const RecentItemCard = ({ item, onPress }: RecentItemCardProps) => {
  const config = TYPE_CONFIG[item.type] ?? TYPE_CONFIG.note;
  const job = item.jobStatus ? JOB_LABEL[item.jobStatus] : undefined;
  const uploading = item.uploadStatus === "pending" || item.uploadStatus === "uploading";
  const failedUpload = useUserStore((state) => {
    if (item.uploadStatus !== "failed") return undefined;
    return state.outbox.find((upload) => upload.itemId === item.id && upload.status === "failed");
  });


  return (
    <Pressable
      accessibilityLabel={`Open ${item.title}`}
      accessibilityRole="button"
      onPress={() => onPress?.(item)}
      className="flex-row items-center justify-between rounded-2xl border border-orbi-border bg-orbi-card p-3.5 active:border-orbi-borderLight active:bg-orbi-cardHover"
    >
      <View className="flex-1 flex-row items-center gap-3">
        <View className={`h-11 w-11 items-center justify-center rounded-xl border ${config.bg} ${config.border}`}>
          <Text className="text-lg">{config.icon}</Text>
        </View>

        <View className="flex-1 pr-2">
          <Text numberOfLines={1} className="text-sm font-semibold text-white">{item.title}</Text>
          <Text numberOfLines={1} className="mt-0.5 text-xs text-slate-400">
            {item.jobStatus === "FAILED" && item.jobError
              ? `Failed: ${item.jobError}`
              : item.snippet}
          </Text>
        </View>
      </View>

      <View className="items-end gap-1">
        <Text className="text-[11px] font-medium text-slate-500">{item.timestamp}</Text>
        {job ? (
          <View className="flex-row items-center gap-1">
            {job.spin && <ActivityIndicator size="small" color="#a78bfa" />}
            {item.jobStatus === "DONE" && <Text className={job.color}>✓</Text>}
            {item.jobStatus === "FAILED" && <Text className={job.color}>!</Text>}
            <Text className={`text-[10px] font-semibold ${job.color}`}>{job.label}</Text>
          </View>
        ) : uploading ? (
          <View className="flex-row items-center gap-1">
            <ActivityIndicator size="small" color="#a78bfa" />
            <Text className="text-[10px] font-semibold text-amber-300">Uploading</Text>
          </View>
        ) : item.uploadStatus === "failed" ? (
          <View className="items-end gap-1">
            <Text className="text-[10px] font-semibold text-rose-300">Upload failed</Text>
            {failedUpload ? (
              <Pressable
                accessibilityLabel="Retry upload"
                onPress={() => {
                  void retryUpload(failedUpload.localId);
                }}
              >
                <Text className="text-[10px] font-semibold text-violet-300">Retry</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <Text className="text-xs text-slate-500">›</Text>
        )}
        {item.jobStatus === "TIMEOUT" && item.jobId ? (
          <Pressable accessibilityLabel="Refresh job status" onPress={() => startJobPolling(item.jobId!)}>
            <Text className="text-[10px] font-semibold text-violet-300">Refresh</Text>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
};

export default RecentItemCard;
