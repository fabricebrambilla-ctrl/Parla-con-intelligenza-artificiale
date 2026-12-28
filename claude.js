"use strict";
// Answers from Claude (Anthropic) for the one private user (see private-access.js).
// Claude searches and reads the web itself, with Anthropic's own tools: no Tavily.
// The key stays on the server (CLAUDE_API_PAID_KEY, the name used on Render, or ANTHROPIC_API_KEY); public visitors never reach this file.
const Anthropic = require("@anthropic-ai/sdk");

// The owner chose the cheapest Claude with web search, at low effort (2026-12-28).
const MODEL = process.env.CLAUDE_MODEL || "claude-haiku-5-5";
const EFFORT = ["low", "medium", "high"].includes(process.env.CLAUDE_EFFORT) ? process.env.CLAUDE_EFFORT : "low";
const TIMEOUT_MS = 120000;
const MAX_ROUNDS = 6;

let client;
// Spaces or quotes pasted into Render around the key are ignored.
const key = () => String(process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_PAID_KEY || "").trim().replace(/^["']+|["']+$/g, "").trim();
const enabled = () => !!key();
// ANTHROPIC_BASE_URL (read by the SDK) can point tests at a stand-in service.
const api = () => (client ||= new Anthropic({ apiKey: key(), maxRetries: 1, timeout: TIMEOUT_MS }));

const RULES =
  "\nResearch: use web_search, then web_fetch on the best official page, whenever the answer may have changed or you are not " +
  "certain. Give the actual answer, the source's name and its date. Never send the user to a website: they cannot look at it. " +
  "If sources disagree or you could not find it, say so. For timetables check the direction and the day before giving a time. " +
  "Do not read web addresses aloud unless asked. Write plain spoken sentences: no markdown, tables or citation marks.";

// Why Claude did not answer, for the private user only: never the key or the question.
function reason(err = {}) {
  const detail = String(err.error?.error?.message || err.name || "failed").replace(/sk-ant-[\w-]+/g, "[key]").slice(0, 300);
  return (Number.isInteger(err.status) ? `HTTP ${err.status}: ` : "") + detail;
}

const isServerResult = (b) => /_tool_result$/.test(b.type);

// The spoken answer is the text after the last search; text before it is only a lead-in.
function finalText(content) {
  const last = content.findLastIndex(isServerResult);
  const text = (blocks) => blocks.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  return text(content.slice(last + 1)) || text(content);
}

// tools: [{ name, description, input_schema }]; runTool(name, input) returns a JSON-able result;
// done() says that a tool ended the conversation.
// Returns the text of the answer. Throws on any failure, so the caller can use the free AI instead.
async function answer({ system, messages: history, tools, runTool, stop = null, onSearching = () => {}, done = () => false }) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const signal = stop ? AbortSignal.any([timeout, stop]) : timeout;
  const messages = [...history];
  let container, leadIn = "";
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const stream = api().beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: EFFORT },
      cache_control: { type: "ephemeral" },
      // If a safety check declines a harmless question, Anthropic retries it on another Claude model.
      // Haiku does not support this.
      ...(MODEL.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }),
      system: system + RULES,
      tools: [
        { type: "web_search_20260318", name: "web_search", max_uses: 3 },
        { type: "web_fetch_20260318", name: "web_fetch", max_uses: 3, max_content_tokens: 20000 }, // under 100,000 tokens: longer prompts cost five times more,
        ...tools,
      ],
      messages,
      ...(container ? { container } : {}),
    }, { signal });
    stream.on("streamEvent", (e) => {
      if (e.type === "content_block_start" && e.content_block.type === "server_tool_use") onSearching();
    });
    const reply = await stream.finalMessage();
    if (reply.container?.id) container = reply.container.id;

    if (reply.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: reply.content });
      continue;
    }
    if (reply.stop_reason === "tool_use") {
      const results = [];
      for (const b of reply.content) {
        if (b.type === "tool_use") results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(await runTool(b.name, b.input || {})) });
      }
      leadIn = finalText(reply.content) || leadIn;
      // Goodbye: nothing more to say, so no second paid call.
      if (done()) return { text: leadIn };
      messages.push({ role: "assistant", content: reply.content }, { role: "user", content: results });
      continue;
    }
    if (reply.stop_reason === "refusal") return { refused: true, text: "" };
    const text = finalText(reply.content) || leadIn;
    if (!text) throw new Error("Claude gave no text");
    return { text };
  }
  if (leadIn) return { text: leadIn };
  throw new Error("Claude did not finish");
}

module.exports = { reason, answer, enabled, finalText, MODEL, EFFORT };
