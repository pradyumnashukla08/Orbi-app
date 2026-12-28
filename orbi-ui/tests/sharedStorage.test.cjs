const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const ts = require("typescript");
const { outputText } = ts.transpileModule(readFileSync(join(__dirname, "../sync/sharedStorage.ts"), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const load = native => {
  const exports = {};
  new Function("exports", "require", outputText)(exports, name => name === "expo"
    ? { requireOptionalNativeModule: () => native } : { Platform: { OS: "android", Version: 35 } });
  return exports;
};
const classify = () => ({ category: "document", mimeType: "application/pdf" });
const entry = n => ({ uri: "file:///Documents/" + n, name: n + ".pdf", folderPath: "Documents", size: 12, modified: n });

test("Expo Go falls back without the optional storage module", () => {
  assert.equal(load(null).storage, null);
});

test("all pages are collected, sorted and kept separate from folder uploads", async () => {
  const pages = [Array.from({ length: 300 }, (_, i) => entry(i)), [entry(301)], []];
  const native = { hasAccess: () => true, nextPage: async reset => {
    assert.equal(reset, pages.length === 3);
    return pages.shift();
  }};
  const files = await load(native).readSharedFiles(native, classify);
  assert.equal(files.length, 301);
  assert.equal(files[0].name, "301.pdf");
  assert.equal(files[0].source, "shared");
});

test("permission loss discards partial results", async () => {
  let allowed = true;
  const native = { hasAccess: () => allowed, nextPage: async () => { allowed = false; return [entry(1)]; } };
  assert.equal(await load(native).readSharedFiles(native, classify), null);
});
