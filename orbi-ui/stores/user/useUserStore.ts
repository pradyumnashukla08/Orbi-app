import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SavedFile } from "../../types/file";

export type CaptureType = "note" | "link" | "image" | "voice" | "file";

export type UploadStatus = "pending" | "uploading" | "uploaded" | "failed";
export type JobStatus = "QUEUED" | "PROCESSING" | "DONE" | "FAILED" | "TIMEOUT";

export type PendingUpload = {
  localId: string;
  clientId: string;
  itemId: string;
  title: string;
  collection: string;
  type: CaptureType;
  mimeType: string;
  localUri: string;
  fileName?: string;
  size: number;
  status: UploadStatus;
  remoteId?: string;
  mediaUrl?: string;
  jobId?: string;
  jobStatus?: JobStatus;
  attempts: number;
  lastError?: string;
  createdAt: string;
};

export type BrainItem = {
  id: string;
  title: string;
  type: CaptureType;
  snippet: string;
  originalText?: string;
  timestamp: string;
  collection: string;
  tags: string[];
  localUri?: string;
  mediaUrl?: string;
  mimeType?: string;
  remoteId?: string;
  uploadStatus?: UploadStatus;
  jobId?: string;
  jobStatus?: JobStatus;
  jobError?: string;
};

export type Collection = {
  id: string;
  name: string;
  count: number;
  emoji: string;
  accentColor: string;
};

export type UserState = {
  isAuthenticated: boolean;
  hasHydrated: boolean;
  userName: string;
  userEmail: string;
  plan: string;
  items: BrainItem[];
  collections: Collection[];
  outbox: PendingUpload[];
  recentSearches: string[];
  avatar: string | null;
  saveHistory: boolean;
  autoScreenshots: boolean;
  syncFileIndex: boolean;
  rememberSearch: (query: string) => void;
  searchQuery: string;
  activeFilter: "all" | CaptureType;
  aiProcessedCount: number;
  accessToken: string | null;
  refreshToken: string | null;

  accountEmail: string;
  accounts: Record<string, Pick<UserState, "items" | "collections" | "recentSearches" | "avatar" | "saveHistory" | "autoScreenshots" | "syncFileIndex" | "plan" | "aiProcessedCount">>;
  // Actions
  setHasHydrated: (hydrated: boolean) => void;
  login: (name?: string, email?: string) => void;
  logout: () => void;
  setAuthTokens: (accessToken: string, refreshToken: string) => void;
  setSearchQuery: (query: string) => void;
  setActiveFilter: (filter: "all" | CaptureType) => void;
  addItem: (item: Omit<BrainItem, "id" | "timestamp">) => string;
  enqueueUpload: (upload: PendingUpload) => void;
  updateUpload: (localId: string, patch: Partial<PendingUpload>) => void;
  removeUpload: (localId: string) => void;
  removeRecentSearch: (search: string) => void;
  clearRecentSearches: () => void;
  setUserProfile: (name: string, email: string) => void;
  editItem: (updatedItem: BrainItem) => void;
  deleteItem: (id: string) => void;
  deleteByRemoteId: (
    remoteId: string,
    fallback?: { title?: string; collection?: string }
  ) => void;
  addCollection: (newCollection: Collection) => void;
  updateItemByJobId: (jobId: string, patch: Partial<Pick<BrainItem, "jobStatus" | "jobError" | "remoteId" | "snippet">>) => void;
  syncFromRemoteFiles: (files: SavedFile[]) => void;
};

const INITIAL_ITEMS: BrainItem[] = [
  {
    id: "item-1",
    title: "IIT Bombay Event & Keynote Notes",
    type: "note",
    snippet: "Discussion on scaling distributed agent systems and LLM inference pipelines.",
    timestamp: "10 mins ago",
    collection: "Learning",
    tags: ["tech", "ai", "notes"],
  },
  {
    id: "item-2",
    title: "Startup Funding & Equity Article",
    type: "link",
    snippet: "techcrunch.com/articles/series-a-benchmarks-2026",
    timestamp: "2 hours ago",
    collection: "Work",
    tags: ["finance", "startups"],
  },
  {
    id: "item-3",
    title: "Mobile Second Brain UI Inspiration",
    type: "image",
    snippet: "Figma screenshots with dark cosmic palette and glowing glassmorphism.",
    timestamp: "5 hours ago",
    collection: "Ideas",
    tags: ["design", "ui", "inspiration"],
  },
  {
    id: "item-4",
    title: "Q4 Core Architecture Roadmap",
    type: "file",
    snippet: "Architecture_V2_Spec.pdf • 2.4 MB",
    timestamp: "1 day ago",
    collection: "Work",
    tags: ["specs", "docs"],
  },
  {
    id: "item-5",
    title: "Voice Memo: AI Query Agent Idea",
    type: "voice",
    snippet: "Audio memo • 1:42 mins • Transcribed with 98% accuracy",
    timestamp: "2 days ago",
    collection: "Ideas",
    tags: ["voice", "ideas"],
  },
];

const INITIAL_COLLECTIONS: Collection[] = [
  { id: "col-1", name: "Work", count: 128, emoji: "💼", accentColor: "#6366f1" },
  { id: "col-2", name: "Personal", count: 96, emoji: "🌿", accentColor: "#ec4899" },
  { id: "col-3", name: "Ideas", count: 74, emoji: "💡", accentColor: "#f59e0b" },
  { id: "col-4", name: "Learning", count: 112, emoji: "📚", accentColor: "#3b82f6" },
  { id: "col-5", name: "Finance", count: 38, emoji: "📊", accentColor: "#10b981" },
  { id: "col-6", name: "Travel", count: 61, emoji: "✈️", accentColor: "#06b6d4" },
  { id: "col-7", name: "Screenshots", count: 0, emoji: "📸", accentColor: "#818cf8" },
];

const decrementCollectionCounts = (
  collections: Collection[],
  removedItems: BrainItem[]
): Collection[] => {
  if (removedItems.length === 0) return collections;
  const countsByCollection = new Map<string, number>();
  for (const item of removedItems) {
    const key = item.collection.toLowerCase();
    countsByCollection.set(key, (countsByCollection.get(key) ?? 0) + 1);
  }
  return collections.map((col) => {
    const decrement = countsByCollection.get(col.name.toLowerCase()) ?? 0;
    return decrement > 0
      ? { ...col, count: Math.max(0, col.count - decrement) }
      : col;
  });
};

const removeMemoryState = (
  state: UserState,
  shouldRemoveItem: (item: BrainItem) => boolean,
  remoteId?: string,
  extraItemId?: string
): Pick<UserState, "items" | "outbox" | "collections"> => {
  const removedItems = state.items.filter(shouldRemoveItem);
  const removedItemIds = new Set(removedItems.map((it) => it.id));
  if (extraItemId) {
    removedItemIds.add(extraItemId);
  }

  const remoteIds = new Set<string>();
  if (remoteId) {
    remoteIds.add(remoteId);
  }
  for (const item of removedItems) {
    if (item.remoteId) {
      remoteIds.add(item.remoteId);
    }
  }

  return {
    items: state.items.filter((it) => !removedItemIds.has(it.id)),
    outbox: state.outbox.filter(
      (entry) =>
        !removedItemIds.has(entry.itemId) &&
        !remoteIds.has(entry.localId) &&
        (!entry.remoteId || !remoteIds.has(entry.remoteId))
    ),
    collections: decrementCollectionCounts(state.collections, removedItems),
  };
};

const defaults = { avatar: null, saveHistory: true, autoScreenshots: false, syncFileIndex: false };
const emptyAccount = { ...defaults, items: [], collections: INITIAL_COLLECTIONS.map(c => ({...c, count: 0})), recentSearches: [], plan: "Free", aiProcessedCount: 0 };

export const useUserStore = create<UserState>()(
  persist(
    (set) => ({
      isAuthenticated: false,
      hasHydrated: false,
      userName: "",
      userEmail: "",
      plan: "Free Plan",
      items: INITIAL_ITEMS,
      collections: INITIAL_COLLECTIONS,
      outbox: [],
      ...defaults,
      recentSearches: [],
      rememberSearch: (query) => {
        const term = query.trim();
        if (!term) return;
        set(state => state.saveHistory ? {
          recentSearches: [term, ...state.recentSearches.filter(
            previous => previous.toLowerCase() !== term.toLowerCase()
          )].slice(0, 20),
        } : state);
      },
      searchQuery: "",
      activeFilter: "all",
      aiProcessedCount: 12,
      accessToken: null,
      refreshToken: null,

      accountEmail: "",
      accounts: {},
      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),

      login: (name, email) =>
        set((state) => ({
          accountEmail: email ?? state.accountEmail,
          ...(email && (state.accountEmail || state.userEmail) !== email ? { ...emptyAccount, ...state.accounts[email] } : {}),
          isAuthenticated: true,
          userName: name !== undefined ? name : state.userName,
          userEmail: email !== undefined ? email : state.userEmail,
        })),

      logout: () =>
        set((state) => ({
          accountEmail: "",
          accounts: state.accountEmail ? { ...state.accounts, [state.accountEmail]: {
            avatar: state.avatar,
            saveHistory: state.saveHistory,
            autoScreenshots: state.autoScreenshots,
            syncFileIndex: state.syncFileIndex,
            items: state.items, collections: state.collections, recentSearches: state.recentSearches,
            plan: state.plan, aiProcessedCount: state.aiProcessedCount
          } } : state.accounts,
          ...emptyAccount,
          outbox: [],
          searchQuery: "",
          activeFilter: "all",
          isAuthenticated: false,
          userName: "",
          userEmail: "",
          accessToken: null,
          refreshToken: null,
        })),

      setAuthTokens: (accessToken, refreshToken) =>
        set({ accessToken, refreshToken, isAuthenticated: true }),

      setSearchQuery: (query) => set({ searchQuery: query }),
      setActiveFilter: (filter) => set({ activeFilter: filter }),
      setUserProfile: (name, email) => set({ userName: name, userEmail: email }),

      addItem: (newItem) => {
        const id = `item-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        set((state) => ({
          items: [
            {
              ...newItem,
              id,
              timestamp: "Just now",
            },
            ...state.items,
          ],
          collections: state.collections.map((col) =>
            col.name.toLowerCase() === newItem.collection.toLowerCase()
              ? { ...col, count: col.count + 1 }
              : col
          ),
          aiProcessedCount: state.aiProcessedCount + 1,
        }));
        return id;
      },

      enqueueUpload: (upload) =>
        set((state) => ({
          outbox: [
            upload,
            ...state.outbox.filter((entry) => entry.localId !== upload.localId),
          ],
        })),

      updateUpload: (localId, patch) =>
        set((state) => {
          const outbox = state.outbox.map((entry) =>
            entry.localId === localId ? { ...entry, ...patch } : entry
          );
          const updated = outbox.find((entry) => entry.localId === localId);
          const shouldSyncItem =
            updated &&
            (patch.status !== undefined ||
              patch.remoteId !== undefined ||
              patch.mediaUrl !== undefined ||
              patch.jobId !== undefined ||
              patch.jobStatus !== undefined);
          const items = shouldSyncItem
            ? state.items.map((item) =>
                item.id === updated.itemId
                  ? {
                      ...item,
                      uploadStatus: updated.status,
                      remoteId: updated.remoteId ?? item.remoteId,
                      mediaUrl: updated.mediaUrl ?? item.mediaUrl,
                      jobId: updated.jobId ?? item.jobId,
                      jobStatus: updated.jobStatus ?? item.jobStatus,
                    }
                  : item
              )
            : state.items;

          return { outbox, items };
        }),

      removeUpload: (localId) =>
        set((state) => ({
          outbox: state.outbox.filter((entry) => entry.localId !== localId),
        })),

      removeRecentSearch: (searchToRemove) =>
        set((state) => ({
          recentSearches: state.recentSearches.filter((s) => s !== searchToRemove),
        })),

      clearRecentSearches: () => set({ recentSearches: [] }),

      // New actions for editing and deleting items
      editItem: (updatedItem: BrainItem) =>
        set((state) => {
          const previousItem = state.items.find((it) => it.id === updatedItem.id);
          const collectionChanged =
            previousItem &&
            previousItem.collection.toLowerCase() !== updatedItem.collection.toLowerCase();

          return {
            items: state.items.map((it) =>
              it.id === updatedItem.id ? { ...it, ...updatedItem } : it
            ),
            collections: collectionChanged
              ? state.collections.map((col) => {
                  const lower = col.name.toLowerCase();
                  if (lower === previousItem.collection.toLowerCase()) {
                    return { ...col, count: Math.max(0, col.count - 1) };
                  }
                  if (lower === updatedItem.collection.toLowerCase()) {
                    return { ...col, count: col.count + 1 };
                  }
                  return col;
                })
              : state.collections,
          };
        }),

      deleteItem: (id: string) =>
        set((state) => {
          const targetItem = state.items.find((it) => it.id === id);
          const targetRemoteId =
            targetItem?.remoteId ?? (id.startsWith("remote-") ? id.slice(7) : undefined);
          return removeMemoryState(
            state,
            (it) =>
              it.id === id ||
              Boolean(
                targetRemoteId &&
                  (it.remoteId === targetRemoteId ||
                    it.id === targetRemoteId ||
                    it.id === `remote-${targetRemoteId}`)
              ),
            targetRemoteId,
            id
          );
        }),

      deleteByRemoteId: (
        remoteId: string,
        fallback?: { title?: string; collection?: string }
      ) =>
        set((state) => {
          const normalizedTitle = fallback?.title?.trim().toLowerCase();
          const normalizedCollection = fallback?.collection?.trim().toLowerCase();
          return removeMemoryState(
            state,
            (it) =>
              it.remoteId === remoteId ||
              it.id === remoteId ||
              it.id === `remote-${remoteId}` ||
              Boolean(
                normalizedTitle &&
                  normalizedCollection &&
                  !it.remoteId &&
                  it.collection.toLowerCase() === normalizedCollection &&
                  it.title.trim().toLowerCase() === normalizedTitle
              ),
            remoteId
          );
        }),

      // New action for adding a collection
      addCollection: (newCollection: Collection) =>
        set((state) => ({
          collections: [newCollection, ...state.collections],
        })),

      updateItemByJobId: (jobId: string, patch: Partial<Pick<BrainItem, "jobStatus" | "jobError" | "remoteId" | "snippet">>) =>
        set((state) => ({
          items: state.items.map((item) =>
            item.jobId === jobId ? { ...item, ...patch } : item
          ),
        })),

      syncFromRemoteFiles: (files: SavedFile[]) =>
        set((state) => {
          const existingByRemoteId = new Map<string, BrainItem>();
          for (const item of state.items) {
            if (item.remoteId) {
              existingByRemoteId.set(item.remoteId, item);
            }
          }

          const remoteItems: BrainItem[] = files.map((file) => {
            const existing = existingByRemoteId.get(file.id);
            const mime = file.mimeType.toLowerCase();
            const inferredType: CaptureType = mime.startsWith("image/")
              ? "image"
              : mime.startsWith("audio/")
                ? "voice"
                : mime.startsWith("text/")
                  ? "note"
                  : "file";

            return {
              id: existing?.id ?? `remote-${file.id}`,
              title: file.title,
              type: file.clientId?.startsWith("link-") ? "link" : existing?.type ?? inferredType,
              originalText: existing?.originalText ?? file.originalText,
              snippet:
                existing?.originalText || file.originalText ||
                ((existing?.type === "note" || existing?.type === "link") && existing.snippet) ||
                file.summary ||
                existing?.snippet ||
                `${file.collection} • ${file.mimeType}`,
              timestamp: new Date(file.createdAt).toLocaleDateString(),
              collection: file.collection,
              tags:
                file.tags.length > 0
                  ? file.tags
                  : existing?.tags ?? [inferredType],
              localUri: existing?.localUri,
              mediaUrl: file.url,
              mimeType: file.mimeType,
              remoteId: file.id,
              uploadStatus: "uploaded",
              jobId: existing?.jobId,
              jobStatus:
                file.processingStatus === "ready"
                  ? "DONE"
                  : file.processingStatus === "failed"
                    ? "FAILED"
                    : existing?.jobStatus,
            };
          });

          const syncedRemoteIds = new Set(files.map((f) => f.id));
          const syncedClientKeys = new Set(
            files.map(
              (f) => `${f.collection.trim().toLowerCase()}::${f.title.trim().toLowerCase()}`
            )
          );
          const seedIds = new Set(["item-1", "item-2", "item-3", "item-4", "item-5"]);

          const localOnlyItems = state.items.filter((item) => {
            if (seedIds.has(item.id)) return false;
            if (item.remoteId && syncedRemoteIds.has(item.remoteId)) return false;
            if (item.remoteId && !syncedRemoteIds.has(item.remoteId)) return false;
            const key = `${item.collection.trim().toLowerCase()}::${item.title.trim().toLowerCase()}`;
            if (item.type === "link" || item.type === "note") return true;
            if (syncedClientKeys.has(key)) return false;
            return true;
          });

          const mergedItems = [...localOnlyItems, ...remoteItems];

          const countMap = new Map<string, number>();
          for (const item of mergedItems) {
            const key = item.collection.trim().toLowerCase();
            countMap.set(key, (countMap.get(key) ?? 0) + 1);
          }

          const updatedCollections = state.collections.map((col) => ({
            ...col,
            count: countMap.get(col.name.toLowerCase()) ?? 0,
          }));
          const knownNames = new Set(updatedCollections.map((c) => c.name.toLowerCase()));
          for (const item of mergedItems) {
            const lower = item.collection.trim().toLowerCase();
            if (lower && !knownNames.has(lower)) {
              knownNames.add(lower);
              updatedCollections.push({
                id: `col-${lower}`,
                name: item.collection,
                count: countMap.get(lower) ?? 1,
                emoji: "📁",
                accentColor: "#2563EB",
              });
            }
          }

          const readyCount = files.filter((f) => f.processingStatus === "ready").length;

          return {
            items: mergedItems,
            collections: updatedCollections,
            aiProcessedCount: readyCount,
          };
        }),
    }),
    {
      name: "orbi-user-storage",
      storage: createJSONStorage(() => AsyncStorage),
      onRehydrateStorage: () => (state) => {
        // Remove the exact demo history persisted by earlier builds.
        if (state?.recentSearches.join("|") === "startup ideas|design inspiration|travel plan|resume pdf") {
          state.clearRecentSearches();
        }
        state?.setHasHydrated(true);
      },
      partialize: (state) => ({
        isAuthenticated: state.isAuthenticated,
        userName: state.userName,
        userEmail: state.userEmail,
        items: state.items,
        collections: state.collections,
        outbox: state.outbox,
        recentSearches: state.recentSearches,
        avatar: state.avatar,
        saveHistory: state.saveHistory,
        autoScreenshots: state.autoScreenshots,
        syncFileIndex: state.syncFileIndex,
        accountEmail: state.accountEmail,
        accounts: state.accounts,
        plan: state.plan,
        aiProcessedCount: state.aiProcessedCount,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
    }
  )
);
