"use strict";
// Speech recognition by AssemblyAI (Universal-3.6 Pro), for the private page only and only when a key
// is set. EU servers. Any failure returns null, and the caller uses Groq's Whisper as before.
// Docs read 2026-12-28: https://www.assemblyai.com/docs/sync-stt
const MODEL = "universal-3-6-pro";
// The owner's paid accounts, used in order: the next one only when the one before it is refused
// (credit used up, key not valid, too many requests).
const NAMES = ["ASSEMBLYAI_API_KEY", ...[1, 2, 3, 4, 5].map((n) => "ASSEMBLYAI_API_KEY" + n)];
const keys = () => {
  const seen = new Set();
  return NAMES.map((name) => ({ name, key: (process.env[name] || "").trim() }))
    .filter(({ key }) => key && !seen.has(key) && seen.add(key));
};
const restUntil = new Map(); // key name -> when to try it again, so a used-up key does not slow every sentence

async function transcribe(wav, language) {
  const signal = AbortSignal.timeout(8000);
  for (const { name, key } of keys()) {
    if ((restUntil.get(name) || 0) > Date.now()) continue;
    const form = new FormData();
    form.append("config", new Blob([JSON.stringify({ language_codes: [language] })], { type: "application/json" }));
    form.append("audio", new Blob([wav], { type: "audio/wav" }), "speech.wav");
    try {
      const r = await fetch((process.env.ASSEMBLYAI_BASE_URL || "https://sync.eu.assemblyai.com") + "/v1/transcribe", {
        method: "POST", headers: { Authorization: key, "X-AAI-Model": MODEL }, body: form, signal,
      });
      const data = await r.json().catch(() => null);
      if (r.ok && typeof data?.text === "string") return data.text;
      console.error(`transcribe (AssemblyAI): ${name} status ${r.status}`); // never the words or the key
      if (![401, 402, 403, 429].includes(r.status)) return null; // not about this key: the next one would fail too
      restUntil.set(name, Date.now() + (r.status === 429 ? 60e3 : 3600e3)); // an hour later it may have been topped up
    } catch (err) { console.error("transcribe (AssemblyAI): " + (err.name || "failed")); return null; }
  }
  return null;
}
module.exports = { transcribe, enabled: () => keys().length > 0, count: () => keys().length };
