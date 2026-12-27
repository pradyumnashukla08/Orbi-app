import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../common/AppText";
import api, { resolveMediaUri } from "../../config/api";
import { useUserStore } from "../../stores/user/useUserStore";
import type { SavedFile } from "../../types/file";

type AudioMemoryPlayerProps = {
  uri?: string | null;
  remoteId?: string;
  title?: string;
};

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

const formatClock = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

const AudioMemoryPlayer = ({ uri, remoteId, title }: AudioMemoryPlayerProps) => {
  const accessToken = useUserStore((state) => state.accessToken);
  const initialUri = resolveMediaUri(uri) ?? (uri?.trim() || null);

  const [activeUri, setActiveUri] = useState<string | null>(initialUri);
  const [refreshingUrl, setRefreshingUrl] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const resolved = resolveMediaUri(uri) ?? (uri?.trim() || null);
    setActiveUri(resolved);
    setLoadError(null);

    if (remoteId && OBJECT_ID_RE.test(remoteId) && accessToken) {
      const needsFreshTicket =
        !resolved || resolved.startsWith("http") && resolved.includes("/files/");
      if (!needsFreshTicket) return;

      let cancelled = false;
      setRefreshingUrl(true);
      void api
        .get<{ data: SavedFile }>(`/files/${remoteId}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        .then((res) => {
          if (cancelled) return;
          const fresh = resolveMediaUri(res.data.data.url) ?? res.data.data.url;
          if (fresh) {
            setActiveUri(fresh);
            setLoadError(null);
          }
        })
        .catch(() => {
          if (!cancelled && !resolved) {
            setLoadError("Could not load audio stream.");
          }
        })
        .finally(() => {
          if (!cancelled) setRefreshingUrl(false);
        });

      return () => {
        cancelled = true;
      };
    }
  }, [uri, remoteId, accessToken]);

  const player = useAudioPlayer(activeUri ? { uri: activeUri } : null, {
    updateInterval: 250,
  });
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    return () => {
      try {
        player.pause();
      } catch {
        // Ignore player teardown error on unmount
      }
    };
  }, [player]);

  const handleTogglePlay = async () => {
    if (!activeUri) {
      Toast.show({
        type: "info",
        text1: "Audio unavailable",
        text2: "Audio source is still syncing or unavailable.",
      });
      return;
    }

    try {
      if (status.playing) {
        player.pause();
        return;
      }

      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });

      if (
        status.didJustFinish ||
        (status.duration > 0 && status.currentTime >= status.duration - 0.15)
      ) {
        await player.seekTo(0);
      }

      player.play();
      setLoadError(null);
    } catch {
      setLoadError("Could not play audio recording.");
      Toast.show({
        type: "error",
        text1: "Playback failed",
        text2: "Unable to play this voice memo on this device.",
      });
    }
  };

  const handleReplay = async () => {
    if (!activeUri) return;
    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      await player.seekTo(0);
      player.play();
    } catch {
      setLoadError("Could not restart audio playback.");
    }
  };

  const progressPct =
    status.duration > 0
      ? Math.min(100, Math.max(0, (status.currentTime / status.duration) * 100))
      : 0;

  return (
    <View className="w-full rounded-2xl border border-orbi-border bg-orbi-bg p-3.5">
      <View className="flex-row items-center gap-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={status.playing ? "Pause voice memo" : "Play voice memo"}
          disabled={!activeUri || refreshingUrl}
          onPress={() => {
            void handleTogglePlay();
          }}
          className={`h-11 w-11 items-center justify-center rounded-full ${
            !activeUri || refreshingUrl
              ? "bg-stone-300"
              : "bg-orbi-primary active:bg-orbi-primaryDark"
          }`}
        >
          {refreshingUrl || status.isBuffering ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons
              name={status.playing ? "pause" : "play"}
              size={20}
              color="#FFFFFF"
            />
          )}
        </Pressable>

        <View className="flex-1">
          <View className="flex-row items-center justify-between gap-2">
            <AppText numberOfLines={1} className="flex-1 text-sm font-bold text-zinc-900">
              {title?.trim() || "Voice Memo"}
            </AppText>
            <AppText className="text-xs font-semibold text-slate-500">
              {`${formatClock(status.currentTime)} / ${formatClock(status.duration)}`}
            </AppText>
          </View>

          <View className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-200">
            <View
              style={{ width: `${progressPct}%` }}
              className="h-full rounded-full bg-orbi-primary"
            />
          </View>
        </View>

        {activeUri && (status.currentTime > 0 || status.didJustFinish) ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Replay voice memo from start"
            onPress={() => {
              void handleReplay();
            }}
            className="h-9 w-9 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
          >
            <Ionicons name="refresh-outline" size={16} color="#475569" />
          </Pressable>
        ) : null}
      </View>

      {loadError ? (
        <AppText className="mt-2 text-xs text-rose-600">{loadError}</AppText>
      ) : null}
    </View>
  );
};

export default AudioMemoryPlayer;
