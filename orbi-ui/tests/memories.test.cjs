// Run with node --test tests/memories.test.cjs. No device or live API required.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");

const load = (file, mocks = {}) => {
  const source = path.resolve(__dirname, "..", file);
  const { outputText } = ts.transpileModule(fs.readFileSync(source, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const exports = {};
  const resolve = createRequire(source);
  new Function("exports", "require", outputText)(exports, name => mocks[name] ?? resolve(name));
  return exports;
};

const store = () => load("stores/user/useUserStore.ts", {
  "../../config/memoryMappers": load("config/memoryMappers.ts"),
  "@react-native-async-storage/async-storage": { getItem: () => null, setItem: () => {} },
}).useUserStore;

test("links preserve query strings and fragments and reject unsafe inputs", () => {
  const { normalizeLink } = load("config/memoryLink.ts");
  const { normalizeUrl } = load("config/validation.ts", { "./memoryLink": { normalizeLink } });
  assert.equal(normalizeUrl("example.com/a?q=abc#here").url, "https://example.com/a?q=abc#here");
  assert.ok(normalizeUrl("https://user:pass@example.com").error);
  assert.equal(normalizeLink(" example.com/a?q=abc#here "), "https://example.com/a?q=abc#here");
  assert.equal(normalizeLink("http://localhost:3000/test"), "http://localhost:3000/test");
  for (const value of ["", "bad link", "javascript:alert(1)", "file:///a", "ftp://foo.com", "https://user:pass@example.com"]) {
    assert.equal(normalizeLink(value), null);
  }
});

test("history deduplicates, caps, clears and respects account preferences", () => {
  const user = store();
  const current = user.getState;
  current().login("A", "a@example.com");
  for (let i = 0; i < 24; i++) current().addRecentSearch("query" + i);
  current().addRecentSearch(" QUERY10 ");
  assert.equal(current().recentSearches.length, 20);
  assert.equal(current().recentSearches[0], "QUERY10");
  current().removeRecentSearch("QUERY10");
  assert.equal(current().recentSearches.length, 19);
  user.setState({ avatar: "photo", saveHistory: false });
  current().addRecentSearch("private");
  current().logout();
  current().login("B", "b@example.com");
  assert.equal(current().avatar, null);
  assert.deepEqual(current().recentSearches, []);
  current().logout();
  current().login("A", "a@example.com");
  assert.equal(current().avatar, "photo");
  assert.equal(current().recentSearches.length, 19);
  assert.equal(current().saveHistory, false);
  current().clearRecentSearches();
  assert.deepEqual(current().recentSearches, []);
});

test("text survives upload, summaries and a fresh device sync", async () => {
  const user = store();
  const text = "https://example.com/test?x=1";
  const file = { id: "abc", title: "example.com", mimeType: "text/plain", size: 30,
    summary: "Short summary", tags: [], collection: "Ideas", createdAt: new Date().toISOString(),
    url: "https://example.com/api/v1/files/abc/content?ticket=mock" };
  const api = {
    post: async (_, body) => {
      file.clientId = body.clientId;
      assert.equal(Buffer.from(body.dataUrl.split(",")[1], "base64").toString(), text);
      return { data: { data: { file } } };
    },
    get: async url => url === "/files" ? { data: { data: { files: [{ ...file }] } } } : { data: text },
  };
  const sync = load("sync/remoteSync.ts", {
    "../config/api": api, "../stores/user/useUserStore": { useUserStore: user }, "./jobPolling": {},
  });
  user.setState({ items: [], accessToken: "mock", hasHydrated: true });
  await sync.saveTextMemoryWithSync({ title: file.title, type: "link", collection: "Ideas", text });
  for (const fresh of [false, true]) {
    if (fresh) user.setState({ items: [] });
    await sync.syncRemoteMemories();
    const [item] = user.getState().items;
    assert.equal(item.type, "link");
    assert.equal(item.snippet, text);
  }
});

test("Android export handles cancellation and omits private URIs", async () => {
  let written;
  const folder = { granted: false };
  const { exportMemories } = load("config/exportMemories.ts", {
    "react-native": { Platform: { OS: "android" } },
    "expo-file-system/legacy": {
      StorageAccessFramework: { requestDirectoryPermissionsAsync: async () => folder, createFileAsync: async () => "out" },
      writeAsStringAsync: async (_, data) => { written = data; },
    },
  });
  await exportMemories([], []);
  assert.equal(written, undefined);
  folder.granted = true;
  await exportMemories([{ snippet: "hello", localUri: "private", mediaUrl: "private" }], []);
  assert.equal(JSON.parse(written).memories[0].snippet, "hello");
  assert.ok(!written.includes("private"));
});
