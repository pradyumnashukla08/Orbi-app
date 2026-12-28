import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../common/AppText";
import api, { resolveMediaUri } from "../../config/api";
import { isPreviewableImage } from "./FilePreviewModal";
import { useUserStore, type BrainItem, type CaptureType, type JobStatus } from "../../stores/user/useUserStore";
import type { SavedFile } from "../../types/file";
import { startJobPolling } from "../../sync/jobPolling";
import { retryUpload } from "../../sync/upload";

type RecentItemCardProps = {
  item: BrainItem;
  onPress?: (item: BrainItem) => void;
};

const JOB_LABEL: Partial<Record<JobStatus, { label: string; color: string; spin: boolean }>> = {
  QUEUED: { label: "Queued", color: "text-amber-600", spin: true },
  PROCESSING: { label: "Processing", color: "text-sky-600", spin: true },
  DONE: { label: "Saved", color: "text-emerald-600", spin: false },
  FAILED: { label: "Failed", color: "text-rose-600", spin: false },
  TIMEOUT: { label: "Still Processing", color: "text-amber-600", spin: false },
};

const TYPE_CONFIG: Record<
  CaptureType,
  { icon: keyof typeof Ionicons.glyphMap; color: string }
> = {
  note: { icon: "document-text-outline", color: "#059669" },
  link: { icon: "link-outline", color: "#0284C7" },
  image: { icon: "image-outline", color: "#2563EB" },
  voice: { icon: "mic-outline", color: "#E11D48" },
  file: { icon: "document-outline", color: "#D97706" },
};

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

const RecentItemCard = ({ item, onPress }: RecentItemCardProps) => {
  const accessToken = useUserStore((state) => state.accessToken);
  const config = TYPE_CONFIG[item.type] ?? TYPE_CONFIG.note;
  const primaryUri = resolveMediaUri(item.mediaUrl) || resolveMediaUri(item.localUri);
  const fallbackUri =
    item.mediaUrl && item.localUri && resolveMediaUri(item.mediaUrl) !== resolveMediaUri(item.localUri)
      ? resolveMediaUri(item.localUri)
      : undefined;
  const remoteId =
    item.remoteId ?? (item.id.startsWith("remote-") ? item.id.slice(7) : undefined);

  const [activeUri, setActiveUri] = useState<string | undefined>(primaryUri);
  const [thumbError, setThumbError] = useState(false);
  const [retriedRemote, setRetriedRemote] = useState(false);

  useEffect(() => {
    setActiveUri(primaryUri);
    setThumbError(false);
    setRetriedRemote(false);
  }, [primaryUri]);

  const canShowThumb =
    Boolean(activeUri) &&
    (item.type === "image" || isPreviewableImage(item.mimeType, activeUri ?? item.title));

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
      className="flex-row items-center justify-between rounded-2xl border border-orbi-border bg-orbi-card p-4 active:border-orbi-borderLight active:bg-orbi-cardHover"
    >
      <View className="flex-1 flex-row items-start gap-3 pr-2">
        {canShowThumb && !thumbError ? (
          <Image
            source={{ uri: activeUri }}
            resizeMode="cover"
            accessibilityLabel={item.title}
            style={{ width: 42, height: 42, borderRadius: 12, marginTop: 2 }}
            onError={() => {
              if (fallbackUri && activeUri !== fallbackUri) {
                setActiveUri(fallbackUri);
                return;
              }
              if (!retriedRemote && remoteId && OBJECT_ID_RE.test(remoteId) && accessToken) {
                setRetriedRemote(true);
                void api
                  .get<{ data: SavedFile }>(`/files/${remoteId}`, {
                    headers: { Authorization: `Bearer ${accessToken}` },
                  })
                  .then((res) => {
                    const fresh = resolveMediaUri(res.data.data.url) || res.data.data.url;
                    if (fresh && fresh !== activeUri) {
                      setActiveUri(fresh);
                    } else {
                      setThumbError(true);
                    }
                  })
                  .catch(() => setThumbError(true));
                return;
              }
              setThumbError(true);
            }}
          />
        ) : (
          <View className="mt-0.5 h-10 w-10 items-center justify-center rounded-xl border border-orbi-border bg-orbi-bg">
            <Ionicons name={config.icon} size={20} color={config.color} />
          </View>
        )}

        <View className="flex-1">
          <AppText className="text-base font-bold leading-6 text-zinc-900">
            {item.title}
          </AppText>
          <AppText className="mt-1 text-sm leading-5 text-slate-600">
            {item.jobStatus === "FAILED" && item.jobError
              ? `Failed: ${item.jobError}`
              : item.snippet}
          </AppText>
          <AppText className="mt-1.5 text-sm text-slate-500">
            {item.collection} · {item.timestamp}
          </AppText>
        </View>
      </View>

      <View className="items-end gap-1">
        {job ? (
          <View className="flex-row items-center gap-1">
            {job.spin && <ActivityIndicator size="small" color="#2563EB" />}
            <AppText className={`text-xs font-bold ${job.color}`}>{job.label}</AppText>
          </View>
        ) : uploading ? (
          <View className="flex-row items-center gap-1">
            <ActivityIndicator size="small" color="#2563EB" />
            <AppText className="text-xs font-bold text-amber-600">Uploading</AppText>
          </View>
        ) : item.uploadStatus === "failed" ? (
          <View className="items-end gap-1">
            <AppText className="text-xs font-bold text-rose-600">Upload failed</AppText>
            {failedUpload ? (
              <Pressable
                accessibilityLabel="Retry upload"
                onPress={() => {
                  void retryUpload(failedUpload.localId);
                }}
              >
                <AppText className="text-xs font-bold text-orbi-primary">Retry</AppText>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
        )}
        {item.jobStatus === "TIMEOUT" && item.jobId ? (
          <Pressable accessibilityLabel="Refresh job status" onPress={() => startJobPolling(item.jobId!)}>
            <AppText className="text-xs font-bold text-orbi-primary">Refresh</AppText>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
};

export default RecentItemCard;
