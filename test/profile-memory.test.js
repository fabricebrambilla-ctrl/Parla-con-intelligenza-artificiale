const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const M = require("../profile-memory.js");

test("notes can be saved, corrected and forgotten, with limits", () => {
  let { notes } = M.apply([], { action: "save", text: "  Likes   opera " });
  assert.deepEqual(notes, ["Likes opera"]);
  ({ notes } = M.apply(notes, { action: "replace", old_text: "Likes opera", text: "Likes jazz" }));
  assert.deepEqual(notes, ["Likes jazz"]);
  assert.ok(M.apply(notes, { action: "forget", old_text: "Something else" }).result.error);
  assert.deepEqual(M.apply(notes, { action: "forget", old_text: "Likes jazz" }).notes, []);
  assert.deepEqual(M.apply(["a", "b"], { action: "forget_all" }).notes, []);
  const full = Array.from({ length: M.MAX_NOTES }, (_, i) => "n" + i);
  assert.ok(M.apply(full, { action: "save", text: "one more" }).result.error);
  assert.deepEqual(M.clean(["a", "a", 5, "", null, { x: 1 }, "x".repeat(999)]), ["a", "x".repeat(M.MAX_CHARS)]);
  assert.deepEqual(M.clean("not a list"), []);
});

test("the browser keeps the notes for the private page only, and removes them when all are forgotten", () => {
  const app = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
  const store = {};
  const c = vm.createContext({OWN:false, member: null, get: (k) => store[k] ?? null, set: (k, v) => { store[k] = v; }, localStorage: { removeItem: (k) => { delete store[k]; } } });
  vm.runInContext(app.slice(app.indexOf("  function privateMemory()"), app.indexOf("  // ---------- language ----------")), c);
  assert.equal(c.privateMemory(), undefined);
  c.keepPrivateMemory(undefined);
  assert.deepEqual(store, {});
  c.m = vm.runInContext('["Likes jazz"]', c);
  c.keepPrivateMemory(c.m);
  assert.equal(store.privateMemory, '["Likes jazz"]');
  assert.equal(c.privateMemory()[0], "Likes jazz");
  c.member = { slug: "test" };
  assert.equal(c.privateMemory(), undefined);
  c.member = null;
  c.keepPrivateMemory(vm.runInContext("[]", c));
  assert.deepEqual(store, {});
  store.privateMemory = "broken{";
  assert.equal(c.privateMemory(), undefined);
});

test("a question carries the notes, and the changed notes are kept even if the user stopped during a web search", async () => {
  const app = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
  for (const stopped of [false, true]) {
    const store = { privateMemory: '["Likes jazz"]' }, sent = [], errors = [];
    const c = vm.createContext({OWN:false,
      member: null, session: 1, lang: "en", device: {}, context: "", transcript: [], mics: [], readingPage: null, echoUntil: 0, state: "processing",
      pendingTalk: false, failures: 0, explanations: {}, lastSaid: "", lastSaidLang: "", performance, C: {}, SR: { strip: (t) => t }, resaid: "", ownBlocked: () => false, I: { LANGS: ["en"], S: {} }, PAGE_COMMANDS: {},
      get: (k) => store[k] ?? null, set: (k, v) => { store[k] = v; }, localStorage: { removeItem: (k) => { delete store[k]; } },
      setState() {}, startThinking() {}, stopThinking() {}, voiceCommand: () => null, isGoodbye: () => false, goReady() {}, rememberAnswer() {},
      say: async () => false, tt: (k) => k, tk: (k) => k, endConversation() {}, fail: (e) => errors.push(e),
      chat: async (body, onSearching) => {
        sent.push(body);
        onSearching();
        if (stopped) c.session = 2;
        return vm.runInContext('({ type: "reply", text: "Noted.", lang: "en", memory: ["Likes jazz", "Has a dog"] })', c);
      },
    });
    vm.runInContext(app.slice(app.indexOf("  function privateMemory()"), app.indexOf("  // ---------- language ----------")), c);
    vm.runInContext(app.slice(app.indexOf("  async function handleUtterance("), app.indexOf("  function announcePause(")), c);
    await c.handleUtterance(null, "I have a dog", "");
    assert.equal(sent[0].memory[0], "Likes jazz");
    assert.equal(store.privateMemory, '["Likes jazz","Has a dog"]');
    assert.equal(c.failures, 0);
    assert.deepEqual(errors, []);
  }
});

test("when the account's database cannot be reached the caller hears about it, and the next try starts afresh", async () => {
  const { createStore } = require("../private-memory-store.js");
  let up = false, tries = 0;
  const store = createStore(() => ({ query: async (q) => {
    if (/CREATE/.test(q)) { tries++; if (!up) throw new Error("down"); return {}; }
    return { rows: [{ notes: ["a"] }] };
  } }));
  await assert.rejects(store.load([]));
  up = true;
  assert.deepEqual(await store.load([]), ["a"]);
  assert.equal(tries, 2);
});
