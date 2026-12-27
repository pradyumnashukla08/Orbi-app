import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../common/AppText";
import OrbiMark from "../common/OrbiMark";
import RecentItemCard from "./RecentItemCard";
import api from "../../config/api";
import clientCatchError from "../../config/clientCatchError";
import { savedFileToBrainItem } from "../../config/memoryMappers";
import { useUserStore } from "../../stores/user/useUserStore";
import { useDeviceFilesStore } from "../../stores/user/useDeviceFilesStore";
import type { BrainItem } from "../../stores/user/useUserStore";
import type { AssistantResponse, DeviceFileItem, SavedFile } from "../../types/file";

type VoiceAssistantModalProps = {
  visible: boolean;
  onClose: () => void;
  onSelectItem?: (item: BrainItem) => void;
  onApplyToSearch?: (query: string, answer: string, results: BrainItem[]) => void;
};

type AssistantPhase = "idle" | "listening" | "thinking" | "answered";

type WebSpeechAlternative = { transcript?: string };
type WebSpeechResult = { isFinal?: boolean; 0?: WebSpeechAlternative };
type WebSpeechResultEvent = { results?: ArrayLike<WebSpeechResult> };
type WebSpeechErrorEvent = { error?: string };

type WebSpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: WebSpeechResultEvent) => void) | null;
  onerror: ((event: WebSpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type WebSpeechRecognitionCtor = new () => WebSpeechRecognitionInstance;

const VOICE_SUGGESTIONS = [
  "Find my recent notes",
  "What did I save in Work?",
  "Summarize my Ideas",
  "Show saved screenshots",
];

const toBrainItem = (file: SavedFile): BrainItem => savedFileToBrainItem(file, "assistant");

const deviceToBrainItem = (file: DeviceFileItem): BrainItem => ({
  id: file.deviceFileId,
  title: file.name,
  type:
    file.category === "image"
      ? "image"
      : file.category === "audio"
        ? "voice"
        : "file",
  snippet: `On phone • ${file.folderPath}`,
  timestamp: new Date(file.modifiedAt).toLocaleDateString(),
  collection: file.folderPath,
  tags: ["phone", file.category],
  localUri: file.uri,
  mimeType: file.mimeType,
});

const getSpeechRecognitionCtor = (): WebSpeechRecognitionCtor | null => {
  if (Platform.OS !== "web") return null;
  const scope = globalThis as unknown as {
    SpeechRecognition?: WebSpeechRecognitionCtor;
    webkitSpeechRecognition?: WebSpeechRecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
};

const formatDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

const VoiceAssistantModal = ({
  visible,
  onClose,
  onSelectItem,
  onApplyToSearch,
}: VoiceAssistantModalProps) => {
  const { userName, items, collections, accessToken } = useUserStore();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [phase, setPhase] = useState<AssistantPhase>("idle");
  const [transcript, setTranscript] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [matchedItems, setMatchedItems] = useState<BrainItem[]>([]);
  const [typedPrompt, setTypedPrompt] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [assistantError, setAssistantError] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(Platform.OS === "web");
  const [isSpeaking, setIsSpeaking] = useState(false);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const recognitionRef = useRef<WebSpeechRecognitionInstance | null>(null);
  const webTranscriptRef = useRef("");
  const usingWebSpeechRef = useRef(false);
  const cancelledRef = useRef(false);

  const stopSpeaking = () => {
    if (Platform.OS !== "web") {
      setIsSpeaking(false);
      return;
    }
    const synth = (globalThis as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
    if (synth) {
      synth.cancel();
    }
    setIsSpeaking(false);
  };

  const speakText = (text: string) => {
    if (Platform.OS !== "web" || !text.trim()) return;
    const synth = (globalThis as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
    const Utterance = (globalThis as unknown as { SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance })
      .SpeechSynthesisUtterance;
    if (!synth || !Utterance) return;

    synth.cancel();
    const utterance = new Utterance(text);
    utterance.rate = 1.02;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    synth.speak(utterance);
  };

  const cleanupCapture = () => {
    cancelledRef.current = true;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore abort cleanup error
      }
      recognitionRef.current = null;
    }
    usingWebSpeechRef.current = false;
    stopSpeaking();
  };

  useEffect(() => {
    if (!visible) {
      cleanupCapture();
      setPhase("idle");
      setTranscript("");
      setAnswer(null);
      setMatchedItems([]);
      setTypedPrompt("");
      setElapsedSeconds(0);
      setAssistantError(null);
      return;
    }
    cancelledRef.current = false;
  }, [visible]);

  useEffect(() => {
    if (phase !== "listening") {
      setElapsedSeconds(0);
      pulseAnim.setValue(1);
      return;
    }

    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.14,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();

    return () => {
      clearInterval(timer);
      pulse.stop();
    };
  }, [phase, pulseAnim]);

  useEffect(() => {
    return () => {
      cleanupCapture();
    };
  }, []);

  const searchLocalFallback = (queryText: string): { reply: string; matches: BrainItem[] } => {
    const q = queryText.trim().toLowerCase();
    const knownCollectionNames = Array.from(
      new Set([
        ...collections.map((c) => c.name.trim()),
        ...items.map((it) => it.collection.trim()),
      ].filter(Boolean))
    ).sort((a, b) => b.length - a.length);

    const matchedCollection = knownCollectionNames.find((name) => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(queryText);
    });

    const localStopWords = new Set([
      "what", "did", "i", "save", "saved", "in", "from", "my", "the", "summarize",
      "show", "find", "list", "all", "collection", "collections", "folder", "folders",
      "memories", "items", "about", "for", "and", "or",
    ]);

    if (/\b(collections?|folders?|categories)\b/i.test(q) && !matchedCollection) {
      const counts = knownCollectionNames.map((name) => {
        const count = items.filter(
          (it) => it.collection.trim().toLowerCase() === name.toLowerCase()
        ).length;
        return `${name} (${count})`;
      });
      return {
        reply:
          counts.length > 0
            ? `Your collections are: ${counts.join(", ")}.`
            : "You don't have any collections yet.",
        matches: items.slice(0, 6),
      };
    }

    const colWords = new Set(
      (matchedCollection ?? "").toLowerCase().split(/\s+/).filter(Boolean)
    );
    const tokens = q
      .replace(/[^\w\s-]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 1 && !localStopWords.has(t) && !colWords.has(t));

    if (matchedCollection) {
      const inCollection = items.filter(
        (item) => item.collection.trim().toLowerCase() === matchedCollection.toLowerCase()
      );
      const refined =
        tokens.length > 0
          ? inCollection.filter((item) => {
              const haystack = `${item.title} ${item.snippet} ${item.type} ${item.tags.join(" ")}`.toLowerCase();
              return tokens.some((token) => haystack.includes(token));
            })
          : inCollection;
      const matches = refined.length > 0 ? refined : inCollection;

      if (matches.length === 0) {
        return {
          reply: `${matchedCollection} currently has 0 saved memories.`,
          matches: [],
        };
      }

      const previewTitles = matches
        .slice(0, 4)
        .map((m) => `"${m.title}"`)
        .join(", ");
      return {
        reply: `In ${matchedCollection}, you have ${matches.length} saved item${matches.length === 1 ? "" : "s"}: ${previewTitles}.`,
        matches,
      };
    }

    const matchesCloud = items.filter((item) => {
      const haystack = `${item.title} ${item.snippet} ${item.collection} ${item.type} ${item.tags.join(" ")}`.toLowerCase();
      if (haystack.includes(q)) return true;
      return tokens.length > 0 && tokens.some((token) => haystack.includes(token));
    });
    const deviceMatches = useDeviceFilesStore
      .getState()
      .files.filter((file) => {
        const haystack = `${file.name} ${file.folderPath} ${file.category} ${file.mimeType}`.toLowerCase();
        if (haystack.includes(q)) return true;
        return tokens.length > 0 && tokens.some((token) => haystack.includes(token));
      })
      .slice(0, 8)
      .map(deviceToBrainItem);
    const matches = [...matchesCloud, ...deviceMatches];

    if (matches.length === 0) {
      return {
        reply: `I checked your local workspace and phone index for "${queryText}" and found no matches. Sign in to search cloud-indexed memories too.`,
        matches: [],
      };
    }

    const previewTitles = matches
      .slice(0, 3)
      .map((m) => `"${m.title}"`)
      .join(", ");
    return {
      reply: `I found ${matches.length} matching item${matches.length === 1 ? "" : "s"}: ${previewTitles}.`,
      matches,
    };
  };

  const askTextQuery = async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      setPhase("idle");
      setAssistantError("I did not catch that. Tap the mic to try again or type below.");
      return;
    }

    setTranscript(trimmed);
    setTypedPrompt("");
    setAssistantError(null);
    setPhase("thinking");

    if (!accessToken) {
      const local = searchLocalFallback(trimmed);
      setMatchedItems(local.matches);
      setAnswer(local.reply);
      setPhase("answered");
      if (autoSpeak) speakText(local.reply);
      return;
    }

    try {
      const response = await api.post<AssistantResponse>(
        "/assistant/ask",
        {
          query: trimmed,
          collections: collections.map((c) => c.name),
        },
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          timeout: 30000,
        }
      );

      if (cancelledRef.current) return;
      const data = response.data.data;
      const mapped = [
        ...data.files.map(toBrainItem),
        ...(data.deviceFiles ?? []).map(deviceToBrainItem),
      ];
      setTranscript(data.transcript || trimmed);
      setAnswer(data.answer);
      setMatchedItems(mapped);
      setPhase("answered");

      if (autoSpeak) {
        speakText(data.answer);
      }
    } catch (error: unknown) {
      if (cancelledRef.current) return;
      clientCatchError(error);
      const local = searchLocalFallback(trimmed);
      setMatchedItems(local.matches);
      setAnswer(local.reply);
      setPhase("answered");
    }
  };

  const uploadAudioRecording = async (uri: string) => {
    if (!accessToken) {
      setPhase("idle");
      setAssistantError("Sign in to transcribe voice audio, or type a question below.");
      Toast.show({
        type: "info",
        text1: "Sign in for Voice AI",
        text2: "Type below for offline search, or sign in for voice transcription.",
      });
      return;
    }

    setPhase("thinking");
    try {
      const isWeb = Platform.OS === "web";
      const fileName = `voice-ask-${Date.now()}.${isWeb ? "webm" : "m4a"}`;
      const mimeType = isWeb ? "audio/webm" : "audio/mp4";
      const form = new FormData();
      form.append("collections", JSON.stringify(collections.map((c) => c.name)));

      if (isWeb) {
        const res = await fetch(uri);
        const blob = await res.blob();
        form.append("audio", blob, fileName);
      } else {
        form.append("audio", {
          uri,
          name: fileName,
          type: mimeType,
        } as unknown as Blob);
      }

      const response = await api.post<AssistantResponse>("/assistant/voice", form, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "multipart/form-data",
        },
        timeout: 45000,
      });

      if (cancelledRef.current) return;
      const data = response.data.data;
      const mapped = [
        ...data.files.map(toBrainItem),
        ...(data.deviceFiles ?? []).map(deviceToBrainItem),
      ];
      setTranscript(data.transcript);
      setAnswer(data.answer);
      setMatchedItems(mapped);
      setPhase("answered");

      if (autoSpeak) {
        speakText(data.answer);
      }
    } catch (error: unknown) {
      if (cancelledRef.current) return;
      clientCatchError(error);
      setPhase("idle");
      setAssistantError("Could not process voice audio. Try speaking again or type your request below.");
    }
  };

  const startRecorderListening = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        const msg = "Microphone permission is required for the voice assistant.";
        setAssistantError(msg);
        Toast.show({ type: "error", text1: "Microphone Denied", text2: msg });
        return;
      }

      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      usingWebSpeechRef.current = false;
      setPhase("listening");
    } catch {
      setPhase("idle");
      setAssistantError("Audio recording is unavailable on this build. You can still type below.");
    }
  };

  const startListening = async () => {
    stopSpeaking();
    setAssistantError(null);
    setAnswer(null);
    setMatchedItems([]);
    setTranscript("");
    webTranscriptRef.current = "";

    const SpeechCtor = getSpeechRecognitionCtor();
    if (SpeechCtor) {
      try {
        const recognition = new SpeechCtor();
        recognition.lang = "en-US";
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
          if (!event.results) return;
          let full = "";
          for (let idx = 0; idx < event.results.length; idx += 1) {
            const text = event.results[idx]?.[0]?.transcript;
            if (text) full += `${text} `;
          }
          const cleaned = full.trim();
          webTranscriptRef.current = cleaned;
          setTranscript(cleaned);
        };

        recognition.onerror = (event) => {
          recognitionRef.current = null;
          usingWebSpeechRef.current = false;
          if (cancelledRef.current) return;

          if (event.error === "not-allowed" || event.error === "service-not-allowed") {
            setPhase("idle");
            setAssistantError("Microphone access was blocked in your browser. Allow mic access or type below.");
            return;
          }
          if (event.error === "no-speech") {
            setPhase("idle");
            setAssistantError("No speech detected. Tap the mic and speak clearly.");
            return;
          }
          void startRecorderListening();
        };

        recognition.onend = () => {
          recognitionRef.current = null;
          if (cancelledRef.current) return;
          if (!usingWebSpeechRef.current) return;
          usingWebSpeechRef.current = false;
          const spoken = webTranscriptRef.current.trim();
          if (spoken) {
            void askTextQuery(spoken);
          } else {
            setPhase("idle");
          }
        };

        recognitionRef.current = recognition;
        usingWebSpeechRef.current = true;
        setPhase("listening");
        recognition.start();
        return;
      } catch {
        recognitionRef.current = null;
        usingWebSpeechRef.current = false;
      }
    }

    await startRecorderListening();
  };

  const stopListening = async () => {
    if (usingWebSpeechRef.current && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        usingWebSpeechRef.current = false;
        setPhase("idle");
      }
      return;
    }

    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) {
        setPhase("idle");
        setAssistantError("No audio captured. Tap the mic to try again.");
        return;
      }
      await uploadAudioRecording(uri);
    } catch {
      setPhase("idle");
      setAssistantError("Could not stop recording cleanly.");
    }
  };

  const handleMicPress = () => {
    if (phase === "thinking") return;
    if (phase === "listening") {
      void stopListening();
    } else {
      void startListening();
    }
  };

  const handleClose = () => {
    cleanupCapture();
    onClose();
  };

  const firstName = userName.trim() ? userName.trim().split(" ")[0] : "";
  const speechAvailableOnWeb =
    Platform.OS === "web" &&
    Boolean((globalThis as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis);

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 justify-end bg-zinc-950/35"
      >
        <View className="max-h-[88%] rounded-t-3xl border-t border-orbi-border bg-orbi-bg px-5 pb-7 pt-3">
          {/* Drag Handle */}
          <View className="mb-3 items-center">
            <View className="h-1 w-10 rounded-full bg-stone-300" />
          </View>

          {/* Header */}
          <View className="mb-4 flex-row items-center justify-between">
            <View className="flex-1 flex-row items-center gap-2.5 pr-2">
              <OrbiMark size="sm" />
              <View className="flex-1">
                <AppText className="text-lg font-bold text-zinc-900">
                  Orbi Voice Assistant
                </AppText>
                <AppText className="text-xs text-slate-500">
                  {phase === "listening"
                    ? `Listening • ${formatDuration(elapsedSeconds)}`
                    : phase === "thinking"
                      ? "Thinking across your memories…"
                      : firstName
                        ? `Ready to help, ${firstName}`
                        : "Ask anything across your memories"}
                </AppText>
              </View>
            </View>

            <View className="flex-row items-center gap-2">
              {speechAvailableOnWeb ? (
                <Pressable
                  accessibilityLabel={autoSpeak ? "Mute voice replies" : "Enable voice replies"}
                  accessibilityRole="button"
                  onPress={() => {
                    const next = !autoSpeak;
                    setAutoSpeak(next);
                    if (!next) stopSpeaking();
                  }}
                  className={`h-9 w-9 items-center justify-center rounded-full border ${
                    autoSpeak
                      ? "border-blue-200 bg-blue-50"
                      : "border-orbi-border bg-orbi-card"
                  }`}
                >
                  <Ionicons
                    name={autoSpeak ? "volume-high-outline" : "volume-mute-outline"}
                    size={18}
                    color={autoSpeak ? "#2563EB" : "#64748B"}
                  />
                </Pressable>
              ) : null}

              <Pressable
                accessibilityLabel="Close voice assistant"
                accessibilityRole="button"
                onPress={handleClose}
                className="h-9 w-9 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
              >
                <Ionicons name="close" size={18} color="#475569" />
              </Pressable>
            </View>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            className="mb-4"
          >
            {/* Central Voice Orb Interaction */}
            <View className="mb-4 items-center rounded-3xl border border-orbi-border bg-orbi-card px-5 py-6">
              <Animated.View
                style={{ transform: [{ scale: pulseAnim }] }}
                className={`mb-4 h-24 w-24 items-center justify-center rounded-full border-2 ${
                  phase === "listening"
                    ? "border-blue-300 bg-blue-50"
                    : "border-sky-200 bg-sky-50"
                }`}
              >
                <Pressable
                  accessibilityLabel={
                    phase === "listening" ? "Stop listening" : "Tap to speak to Orbi"
                  }
                  accessibilityRole="button"
                  disabled={phase === "thinking"}
                  onPress={handleMicPress}
                  className={`h-16 w-16 items-center justify-center rounded-full ${
                    phase === "listening"
                      ? "bg-rose-600 active:bg-rose-700"
                      : "bg-orbi-primary active:bg-orbi-primaryDark"
                  } ${phase === "thinking" ? "opacity-60" : ""}`}
                >
                  {phase === "thinking" ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons
                      name={phase === "listening" ? "stop" : "mic"}
                      size={28}
                      color="#FFFFFF"
                    />
                  )}
                </Pressable>
              </Animated.View>

              <AppText className="text-center text-base font-bold text-zinc-900">
                {phase === "listening"
                  ? "Listening… Tap to finish"
                  : phase === "thinking"
                    ? "Searching & summarizing…"
                    : "Tap microphone to speak"}
              </AppText>

              {transcript ? (
                <View className="mt-3 w-full rounded-2xl border border-orbi-border bg-orbi-bg px-3.5 py-2.5">
                  <AppText className="text-xs font-bold text-slate-500">You said</AppText>
                  <AppText className="mt-0.5 text-sm text-zinc-900">{transcript}</AppText>
                </View>
              ) : (
                <AppText className="mt-1 text-center text-sm text-slate-500">
                  Try asking about saved notes, screenshots, or collections.
                </AppText>
              )}

              {assistantError ? (
                <AppText className="mt-2.5 text-center text-sm text-rose-600">
                  {assistantError}
                </AppText>
              ) : null}
            </View>

            {/* Quick Voice Prompts */}
            {phase === "idle" && !answer ? (
              <View className="mb-3">
                <AppText className="mb-2 text-xs font-bold text-slate-500">
                  Try asking
                </AppText>
                <View className="flex-row flex-wrap gap-2">
                  {VOICE_SUGGESTIONS.map((suggestion) => (
                    <Pressable
                      key={suggestion}
                      accessibilityRole="button"
                      onPress={() => {
                        void askTextQuery(suggestion);
                      }}
                      className="flex-row items-center gap-1.5 rounded-full border border-orbi-border bg-orbi-card px-3.5 py-2 active:bg-orbi-cardHover"
                    >
                      <Ionicons name="sparkles-outline" size={14} color="#2563EB" />
                      <AppText className="text-sm font-semibold text-zinc-800">
                        {`${suggestion}\u2009`}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Answer Card */}
            {answer ? (
              <View className="mb-4 rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
                <View className="mb-1.5 flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <Ionicons name="sparkles" size={16} color="#2563EB" />
                    <AppText className="text-sm font-bold text-orbi-primary">Orbi</AppText>
                  </View>

                  <View className="flex-row items-center gap-2">
                    {speechAvailableOnWeb ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          if (isSpeaking) stopSpeaking();
                          else speakText(answer);
                        }}
                        className="flex-row items-center gap-1 rounded-full border border-blue-200 bg-white px-2.5 py-1"
                      >
                        <Ionicons
                          name={isSpeaking ? "stop-circle-outline" : "volume-medium-outline"}
                          size={14}
                          color="#2563EB"
                        />
                        <AppText className="text-xs font-bold text-orbi-primary">
                          {isSpeaking ? "Stop" : "Speak"}
                        </AppText>
                      </Pressable>
                    ) : null}

                    {onApplyToSearch ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          onApplyToSearch(transcript, answer, matchedItems);
                          handleClose();
                        }}
                        className="rounded-full border border-blue-200 bg-white px-2.5 py-1"
                      >
                        <AppText className="text-xs font-bold text-orbi-primary">
                          Open in Ask
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
                <AppText className="text-base leading-6 text-zinc-900">{answer}</AppText>
              </View>
            ) : null}

            {/* Matching Memory Cards */}
            {matchedItems.length > 0 ? (
              <View className="gap-2">
                <AppText className="text-xs font-bold text-slate-500">
                  Matched memories ({matchedItems.length})
                </AppText>
                {matchedItems.map((item) => (
                  <RecentItemCard
                    key={item.id}
                    item={item}
                    onPress={(selected) => {
                      handleClose();
                      onSelectItem?.(selected);
                    }}
                  />
                ))}
              </View>
            ) : null}
          </ScrollView>

          {/* Fallback Text Composer */}
          <View className="flex-row items-center gap-2 rounded-full border border-orbi-border bg-orbi-card pl-4 pr-2 py-2">
            <TextInput
              value={typedPrompt}
              onChangeText={setTypedPrompt}
              onSubmitEditing={() => {
                if (typedPrompt.trim()) {
                  void askTextQuery(typedPrompt);
                }
              }}
              placeholder="Or type a voice prompt..."
              placeholderTextColor="#94A3B8"
              returnKeyType="send"
              accessibilityLabel="Type a question for Orbi assistant"
              className="flex-1 text-base text-zinc-900"
            />
            <Pressable
              accessibilityLabel="Send prompt to Orbi"
              accessibilityRole="button"
              disabled={!typedPrompt.trim() || phase === "thinking"}
              onPress={() => {
                if (typedPrompt.trim()) {
                  void askTextQuery(typedPrompt);
                }
              }}
              className={`h-9 w-9 items-center justify-center rounded-full bg-orbi-primary ${
                !typedPrompt.trim() || phase === "thinking"
                  ? "opacity-40"
                  : "active:bg-orbi-primaryDark"
              }`}
            >
              <Ionicons name="arrow-up" size={17} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default VoiceAssistantModal;
