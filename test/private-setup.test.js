// What the owner sees while the private page is being set up, and that statistics are gone.
const { test } = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { spawn } = require("node:child_process");
const ADDRESS = "test-only-address-0123456789abcdef";

async function withServer(port, env, run) {
  const child = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], { stdio: "ignore",
    env: { ...process.env, NODE_ENV: "test", PORT: String(port), GROQ_API_KEY: "", TAVILY_API_KEY: "", PRIVATE_PATH: "", PRIVATE_PASSWORD: "", RENDER_GIT_COMMIT: "", ...env } });
  const base = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/health")).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
    await run(base);
  } finally { child.kill(); }
}

test("a missing or short password is explained at the right address only", async () => {
  await withServer(4875, { PRIVATE_PATH: ADDRESS, PRIVATE_PASSWORD: "abc" }, async (base) => {
    const r = await fetch(`${base}/${ADDRESS}`);
    assert.equal(r.status, 503);
    const body = await r.text();
    assert.match(body, /too short/);
    assert.doesNotMatch(body, /abc/);
    assert.equal((await fetch(`${base}/1${ADDRESS}`)).status, 404);
  });
  await withServer(4876, { PRIVATE_PATH: ADDRESS }, async (base) => assert.match(await (await fetch(`${base}/${ADDRESS}`)).text(), /missing/));
});

test("a whole web address pasted as PRIVATE_PATH works, and /health names the version", async () => {
  await withServer(4877, { PRIVATE_PATH: `"https://example.com/${ADDRESS}/"`, PRIVATE_PASSWORD: "test only password", RENDER_GIT_COMMIT: "abcdef0123456789" }, async (base) => {
    assert.match(await (await fetch(`${base}/${ADDRESS}`)).text(), /type="password"/);
    assert.equal((await fetch(base + "/health")).headers.get("x-commit"), "abcdef0");
  });
});

test("nothing counts visitors", async () => {
  await withServer(4878, { STATS_PASSWORD: "test" }, async (base) => {
    assert.equal((await fetch(base + "/stats", { headers: { Authorization: "Basic " + Buffer.from("x:test").toString("base64") } })).status, 404);
    assert.equal((await fetch(base + "/api/device-count", { method: "POST" })).status, 404);
  });
});

test("the Claude key is found under the name used on Render", () => {
  const { execFileSync } = require("node:child_process");
  const on = (env) => execFileSync(process.execPath, ["-p", 'require("./claude.js").enabled()'], { cwd: path.join(__dirname, ".."), env: { PATH: process.env.PATH, ...env } }).toString().trim();
  assert.equal(on({ CLAUDE_API_PAID_KEY: "fixture" }), "true");
  assert.equal(on({ ANTHROPIC_API_KEY: "fixture" }), "true");
  assert.equal(on({}), "false");
});
