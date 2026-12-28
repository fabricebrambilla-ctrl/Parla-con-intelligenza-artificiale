// The private page (secret address + password remembered) and Claude's answers. Stand-in services only.
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const path = require("node:path");
const { spawn } = require("node:child_process");
const I18N = require("../public/i18n.js");
const { TEXT } = require("../private-access.js");

const PORT = 4871, FAKE = 4872, BASE = `http://127.0.0.1:${PORT}`;
const SECRET = "/test-only-address-0123456789abcdef", PASSWORD = "test only password";
let server, fake, claudeCalls = [], groqModels = [], script = [], logs = "", groqRaw = "";

const text = (t) => ({ type: "text", text: t });
function sse(res, { content, stop = "end_turn", container }) {
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  const ev = (type, d) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
  ev("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
  content.forEach((b, index) => {
    if (b.type === "text") {
      ev("content_block_start", { index, content_block: { type: "text", text: "" } });
      ev("content_block_delta", { index, delta: { type: "text_delta", text: b.text } });
    } else if (b.type === "tool_use" || b.type === "server_tool_use") {
      ev("content_block_start", { index, content_block: { ...b, input: {} } });
      ev("content_block_delta", { index, delta: { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
    } else ev("content_block_start", { index, content_block: b });
    ev("content_block_stop", { index });
  });
  ev("message_delta", { delta: { stop_reason: stop, stop_sequence: null, ...(container ? { container } : {}) }, usage: { output_tokens: 5 } });
  ev("message_stop", {});
  res.end();
}

before(async () => {
  fake = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c)).on("end", () => {
      const raw = Buffer.concat(chunks);
      const json = (status, o) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      if (req.url.startsWith("/v1/messages")) {
        claudeCalls.push({ body: JSON.parse(raw), beta: req.headers["anthropic-beta"] });
        const next = script.shift();
        return next ? sse(res, next) : json(400, { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low" } });
      }
      if (req.url.endsWith("/audio/transcriptions")) {
        const model = /name="model"\r\n\r\n([^\r]+)/.exec(raw.toString("latin1"))[1];
        groqModels.push(model);
        return model === "whisper-large-v3" && script.sttDown ? json(500, {}) : json(200, { text: "hello " + model });
      }
      groqModels.push(JSON.parse(raw).model); groqRaw += raw;
      json(200, { choices: [{ message: { content: "Free answer." } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
    });
  }).listen(FAKE);
  server = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
    env: { ...process.env, NODE_ENV: "test", PORT: String(PORT), GROQ_API_KEY: "test", TAVILY_API_KEY: "", GROQ_BASE_URL: `http://127.0.0.1:${FAKE}/openai/v1`,
      ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: `http://127.0.0.1:${FAKE}`, PRIVATE_PATH: SECRET, PRIVATE_PASSWORD: PASSWORD, CLAUDE_EFFORT: "", CLAUDE_MODEL: "", PRIVATE_DATABASE_URL: "", ORG_DATABASE_URL: "", DATABASE_URL: process.env.TEST_DATABASE_URL || "", REDIS_URL: "" },
  });
  server.stdout.on("data", (d) => { logs += d; }); server.stderr.on("data", (d) => { logs += d; });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(BASE + "/health")).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("server did not start");
});
after(() => { server.kill(); fake.close(); });
beforeEach(() => { claudeCalls = []; groqModels = []; script = []; });

const login = (password) => fetch(BASE + SECRET, { method: "POST", redirect: "manual", body: new URLSearchParams({ password }) });
let saved;
const cookie = async () => (saved ||= (await login(PASSWORD)).headers.get("set-cookie").split(";")[0]);
async function chat(content, { cookie: c, headers = {}, lang = "en", memory } = {}) {
  const r = await fetch(BASE + "/api/chat", { method: "POST", headers: { "Content-Type": "application/json", ...(c ? { Cookie: c } : {}), ...headers }, body: JSON.stringify({ lang, memory, messages: [{ role: "user", content }] }) });
  return (await r.text()).trim().split("\n").map((l) => JSON.parse(l));
}

test("the address asks for the password in every language and is hidden from search engines", async () => {
  for (const l of I18N.ALL_LANGS) assert.deepEqual(Object.keys(TEXT[l]), Object.keys(TEXT.en), l);
  const r = await fetch(BASE + SECRET + "?lang=it");
  const html = await r.text();
  assert.match(r.headers.get("x-robots-tag"), /noindex/);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.match(r.headers.get("content-security-policy"), /form-action 'self'/);
  assert.match(html, /<html lang="it">/);
  assert.match(html, /<label for="password">/);
  assert.doesNotMatch(html, /id="talk"/);
  assert.doesNotMatch(await (await fetch(BASE + "/")).text(), new RegExp(SECRET));
});

test("the password is typed once: the cookie opens the page afterwards and is renewed", async () => {
  const r = await login(PASSWORD);
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), SECRET);
  const set = r.headers.get("set-cookie");
  for (const part of ["HttpOnly", "Secure", "SameSite=Lax", "Max-Age=34560000"]) assert.ok(set.includes(part), part);
  assert.ok(!set.includes(PASSWORD));
  const again = await fetch(BASE + SECRET, { headers: { Cookie: set.split(";")[0] } });
  assert.match(await again.text(), /id="talk"/);
  assert.match(again.headers.get("set-cookie"), /private_access=/);
});

test("a changed, expired or invented cookie is refused", async () => {
  const good = await cookie();
  const [exp, mac] = good.split("=")[1].split(".");
  for (const bad of [`${Number(exp) + 1}.${mac}`, `1000.${mac}`, `${exp}.${"A".repeat(43)}`, "x"]) {
    const html = await (await fetch(BASE + SECRET, { headers: { Cookie: "private_access=" + bad } })).text();
    assert.doesNotMatch(html, /id="talk"/);
  }
});

test("public visitors never reach Claude", async () => {
  script = [{ content: [text("Claude answer.")] }];
  assert.equal((await chat("Hello there")).at(-1).text, "Free answer.");
  assert.equal((await chat("Hello there", { headers: { Cookie: "private_access=1.x" } })).at(-1).text, "Free answer.");
  assert.equal(claudeCalls.length, 0);
});

test("the private user is answered by Claude, which searches the web itself", async () => {
  script = [
    { stop: "pause_turn", content: [text("Let me look."), { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "q" } }], container: { id: "c1", expires_at: "2030-01-01T00:00:00Z" } },
    { content: [{ type: "web_search_tool_result", tool_use_id: "s1", content: [] }, text("It is **sunny**"), text(" in Milan.")] },
  ];
  const out = await chat("What is the weather in Milan today?", { cookie: await cookie() });
  assert.deepEqual(out.map((x) => x.type), ["searching", "reply"]);
  assert.equal(out[1].text, "It is sunny in Milan.");
  assert.equal(groqModels.length, 0);
  const { body, beta } = claudeCalls[0];
  assert.equal(body.model, "claude-haiku-5-5");
  assert.equal(body.output_config.effort, "low");
  assert.equal(body.fallbacks, undefined); // Haiku rejects it
  assert.doesNotMatch(beta || "", /server-side-fallback/);
  assert.deepEqual(body.tools.slice(0, 2).map((t) => t.name), ["web_search", "web_fetch"]);
  assert.ok(!body.tools.some((t) => t.name === "read_page"));
  assert.equal(claudeCalls[1].body.container, "c1");
  assert.equal(claudeCalls[1].body.messages.at(-1).role, "assistant");
});

test("Claude can use the text box, and goodbye ends without a second paid call", async () => {
  script = [
    { stop: "tool_use", content: [{ type: "tool_use", id: "t1", name: "put_in_text_box", input: { text: "Step 1\nStep 2" } }] },
    { content: [text("The steps are on the page.")] },
  ];
  const out = (await chat("Give me the steps", { cookie: await cookie() })).at(-1);
  assert.equal(out.box, "Step 1\nStep 2");
  assert.equal(claudeCalls[1].body.messages.at(-1).content[0].tool_use_id, "t1");
  claudeCalls = [];
  script = [{ stop: "tool_use", content: [{ type: "tool_use", id: "t2", name: "end_conversation", input: { farewell: "Goodbye!" } }] }];
  const bye = (await chat("I am finished", { cookie: await cookie() })).at(-1);
  assert.equal(bye.end, true);
  assert.equal(bye.text, "Goodbye!");
  assert.equal(claudeCalls.length, 1);
});

test("Claude's notes about the private user go to Claude only and come back changed", { skip: !!process.env.TEST_DATABASE_URL && "covered by the account test" }, async () => {
  script = [
    { stop: "tool_use", content: [{ type: "tool_use", id: "m1", name: "update_memory", input: { action: "save", text: "Plays the piano" } }] },
    { content: [text("I will remember that.")] },
    { content: [text("Hello again.")] },
  ];
  const c = await cookie(), memory = ["Fixture note about opera"];
  const out = (await chat("I play the piano", { cookie: c, memory })).at(-1);
  assert.equal(out.answered_by, "claude-haiku-5-5");
  assert.deepEqual(out.memory, ["Fixture note about opera", "Plays the piano"]);
  assert.match(claudeCalls[0].body.system, /Fixture note about opera/);
  assert.equal((await chat("Hi", { cookie: c, memory })).at(-1).memory, undefined);
  groqRaw = "";
  await chat("Hi", { cookie: c, memory }); // Claude is down: the free AI answers
  const visitor = (await chat("Hi", { memory })).at(-1);
  assert.equal(visitor.memory, undefined);
  assert.ok(groqRaw.length > 0 && !groqRaw.includes("Fixture note"));
  assert.ok(!logs.includes("Fixture note"));
});

test("with a database the notes live in the account, on every device, and can be edited", { skip: !process.env.TEST_DATABASE_URL && "needs TEST_DATABASE_URL" }, async () => {
  const c = await cookie(), at = BASE + SECRET + "/memory";
  const put = (notes, headers = { Cookie: c }) => fetch(at, { method: "PUT", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ notes }) });
  assert.equal((await put(["x"], {})).status, 401);
  assert.deepEqual(await (await put(["Fixture one"])).json(), { notes: ["Fixture one"] });
  script = [
    { stop: "tool_use", content: [{ type: "tool_use", id: "m1", name: "update_memory", input: { action: "save", text: "Plays the piano" } }] },
    { content: [text("Saved.")] }, { content: [text("Hello.")] },
  ];
  const out = (await chat("I play the piano", { cookie: c, memory: ["Kept in the browser before"] })).at(-1);
  assert.deepEqual(out.memory, []); // the browser drops its copy
  await chat("Hi", { cookie: c }); // another device, with nothing stored
  assert.match(claudeCalls.at(-1).body.system, /Fixture one.*Kept in the browser before.*Plays the piano/);
  assert.deepEqual((await (await fetch(at, { headers: { Cookie: c } })).json()).notes, ["Fixture one", "Kept in the browser before", "Plays the piano"]);
  assert.deepEqual((await (await put([])).json()).notes, []);
});

test("without credit the free AI answers; a refusal is not passed on to it", async () => {
  const free = (await chat("Hello there", { cookie: await cookie() })).at(-1);
  assert.equal(free.text, "Free answer.");
  assert.match(free.answered_by, /^free AI, because Claude failed: HTTP \d{3}/);
  assert.equal((await chat("Hello there")).at(-1).answered_by, undefined);
  groqModels = [];
  script = [{ stop: "refusal", content: [] }];
  assert.equal((await chat("Something", { cookie: await cookie(), lang: "it" })).at(-1).text, TEXT.it.refused);
  assert.equal(groqModels.length, 0);
});

test("the private user gets the more accurate speech recognition, with the usual one as reserve", async () => {
  const wav = Buffer.alloc(44 + 32000);
  wav.write("RIFF", 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(32000, 40);
  const hear = async (c) => (await (await fetch(BASE + "/api/transcribe?lang=en", { method: "POST", headers: { "Content-Type": "audio/wav", ...(c ? { Cookie: c } : {}) }, body: wav })).json()).text;
  assert.equal(await hear(), "hello whisper-large-v3-turbo");
  assert.equal(await hear(await cookie()), "hello whisper-large-v3");
  script.sttDown = true;
  assert.equal(await hear(await cookie()), "hello whisper-large-v3-turbo");
});

// Last: it uses up this minute's attempts.
test("wrong passwords are refused and slowed down; nothing secret is logged", async () => {
  const first = await login("wrong");
  assert.equal(first.status, 401);
  assert.equal(first.headers.get("set-cookie"), null);
  let last;
  for (let i = 0; i < 21; i++) last = (await login("wrong")).status;
  assert.equal(last, 429);
  assert.ok(!logs.includes(PASSWORD) && !logs.includes(SECRET.slice(1)), "secret in logs");
});

test("the private user's name is the heading, only after the password", async () => {
  const get = async (url, headers) => (await fetch(BASE + url, { headers })).text();
  const c = "private_access=" + (await cookie()).split("private_access=")[1];
  for (const url of [SECRET, "/"]) {
    const page = await get(url, { Cookie: c });
    assert.match(page, /<h1 data-i18n="ownTitle">L&#39;Intelligenza Artificiale personale di Lilla<\/h1>/);
    assert.match(page, /<title data-i18n="ownTitle">L&#39;Intelligenza/);
    assert.doesNotMatch(await get(url, {}), /Lilla/);
  }
});

test("the private page has an app of its own, which opens there and is shown to its owner only", async () => {
  const c = "private_access=" + (await cookie()).split("private_access=")[1];
  const at = BASE + SECRET + "/app.webmanifest";
  assert.equal((await fetch(at)).status, 404);
  const m = await (await fetch(at, { headers: { Cookie: c } })).json();
  assert.deepEqual([m.id, m.start_url, m.scope, m.short_name, m.display], [SECRET, SECRET, SECRET, "Lilla", "standalone"]);
  const own = await (await fetch(BASE + SECRET + "?lang=it", { headers: { Cookie: c } })).text();
  assert.match(own, /app\.webmanifest\?lang=it" crossorigin="use-credentials"/);
  assert.match(own, /id="installApp" type="button" data-i18n="createApp">Crea una app</);
  const home = await (await fetch(BASE + "/?lang=it")).text();
  assert.match(home, /href="\/manifest\.webmanifest"/);
  assert.match(home, /data-i18n="installLabel" hidden>/);
  assert.doesNotMatch(home, /data-own-app|app\.webmanifest"/);
});

test("the private page is always Italian, with no way to change the language or the microphone", async () => {
  const c = "private_access=" + (await cookie()).split("private_access=")[1];
  const page = await (await fetch(BASE + SECRET + "?lang=fr", { headers: { Cookie: c, "Accept-Language": "en" } })).text();
  assert.match(page, /<html lang="it">/);
  assert.match(page, /<body data-own/);
  assert.match(page, /<button id="lang"[^>]* hidden>/);
  script = [
    { stop: "tool_use", content: [{ type: "tool_use", id: "p1", name: "page_command", input: { command: "choose_language" } }] },
    { content: [text("Hello.")] },
  ];
  const out = (await chat("Speak English", { cookie: await cookie(), lang: "en" })).at(-1);
  assert.equal(out.lang, "it");
  assert.equal(out.command, undefined);
  assert.match(claudeCalls[0].body.system, /always reply in Italian/);
  const home = await (await fetch(BASE + "/?lang=fr")).text();
  assert.match(home, /<html lang="fr">/);
  assert.doesNotMatch(home, /data-own|<button id="lang"[^>]* hidden>/);
});
