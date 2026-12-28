"use strict";
// Speech recognition by AssemblyAI (Universal-3.6 Pro), for the private page only and only when its key
// is set. EU servers. Any failure returns null, and the caller uses Groq's Whisper as before.
// Docs read 2026-12-28: https://www.assemblyai.com/docs/sync-stt
const MODEL = "universal-3-6-pro";
// ASSEMBLYAI_API_KEY1 is the owner's name for it on Render. One key only: one account's credit is plenty for one person.
const key = () => (process.env.ASSEMBLYAI_API_KEY || process.env.ASSEMBLYAI_API_KEY1 || "").trim();

async function transcribe(wav, language) {
  if (!key()) return null;
  const form = new FormData();
  form.append("config", new Blob([JSON.stringify({ language_codes: [language] })], { type: "application/json" }));
  form.append("audio", new Blob([wav], { type: "audio/wav" }), "speech.wav");
  try {
    const r = await fetch((process.env.ASSEMBLYAI_BASE_URL || "https://sync.eu.assemblyai.com") + "/v1/transcribe", {
      method: "POST", headers: { Authorization: key(), "X-AAI-Model": MODEL }, body: form, signal: AbortSignal.timeout(8000),
    });
    const data = await r.json().catch(() => null);
    if (r.ok && typeof data?.text === "string") return data.text;
    console.error("transcribe (AssemblyAI): status " + r.status); // never the words or the key
  } catch (err) { console.error("transcribe (AssemblyAI): " + (err.name || "failed")); }
  return null;
}
module.exports = { transcribe, enabled: () => !!key() };
