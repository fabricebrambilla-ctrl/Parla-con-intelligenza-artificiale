const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const I = require("../public/i18n.js");
const C = require("../public/app-capabilities.js");
const SR = require("../public/screen-reader.js");
const app = fs.readFileSync(path.join(__dirname, "../public/app.js"), "utf8");
const it = (t) => SR.strip(t, I.S.it);

test("a real JAWS recording: the screen reader is removed, the person is kept", () => {
  assert.equal(it("Questa pagina sta effettuando l'accesso al tuo microfono. Modificare questa impostazione nella barra degli indirizzi. Vorrei sapere che ore sono."), "Vorrei sapere che ore sono.");
  assert.equal(it("Questa pagina sta effettuando. Premi il pulsante per riprendere."), "");
  assert.equal(it("Desktop taglia CTRL+X 1 di 5 per spostarmi. Chiudo menu. Casella di ricerca edita. Digitate del testo. Invio. Apertura nuova finestra. Parla con l'intelligenza artificiale. Premi il pulsante per iniziare."), "");
  // Both talking at once, with no punctuation between them.
  assert.equal(it("che tempo fa questa pagina sta accedendo al microfono cambia questa impostazione nella barra degli indirizzi domani a Milano"), "che tempo fa domani a Milano");
  assert.equal(it("Pausa pulsante. A che ora parte il treno per Lecco?"), "A che ora parte il treno per Lecco?");
});

test("every browser notice is removed, alone and before a question, in every language", () => {
  for (const n of SR.NOTICES) assert.equal(SR.strip(n, I.S.en), "", n);
  for (const n of SR.NOTICES) assert.equal(SR.strip(n.replace(/[.。]$/, "") + ". Pizza?", I.S.en), "Pizza?", n);
});

test("ordinary questions and every voice command pass unchanged", () => {
  const c = vm.createContext({OWN:false,});
  vm.runInContext(app.slice(app.indexOf("  var COMMANDS = {"), app.indexOf("  // ", app.indexOf("COMMANDS.faster"))), c);
  const commands = Object.values(c.COMMANDS).flat().filter((x) => typeof x === "string");
  assert.ok(commands.length > 50);
  for (const lang of I.ALL_LANGS) for (const t of commands) assert.equal(SR.strip(t, I.S[lang]), t);
  for (const t of ["Come cambio il microfono in Chrome?", "Dov'è il pulsante?", "Cosa fa CTRL+X in Word?", "Come si usa Jaws?", "Mia zia parla con l'intelligenza artificiale ogni giorno.",
    "Quanti pianeti abitabili ci sono nello spazio?", "Cambia microfono", "Pausa", "Come posso modificare questa impostazione?", "Ho perso 3 di 5 partite", ""]) assert.equal(it(t), t);
});

function harness(heard) {
  const events = [];
  const c = vm.createContext({OWN:false, C, SR, I, session: 1, state: "processing", lang: "it", member: null, mics: [], transcript: [], echoUntil: 0, spokenEcho: "", performance: { now: () => 1 },
    device: {}, context: "", readingPage: null, pendingTalk: false, failures: 0, explanations: {}, lastSaid: "La risposta.", lastSaidLang: "it", resaid: "", ownBlocked: () => false, PAGE_COMMANDS: {},
    privateMemory() {}, keepPrivateMemory() {}, startThinking() {}, stopThinking() {}, setState() {}, goReady: () => events.push("ready"), rememberAnswer() {}, voiceCommand: () => null, isGoodbye: () => false,
    api: async () => ({ text: heard }), chat: async (b) => { events.push("asked: " + b.messages.at(-1).content); return { text: "Ok", lang: "it" }; }, say: async (t) => { events.push("said: " + t); return false; }, tt: (k) => k, tk: (k) => k, fail: (k) => events.push(k) });
  vm.runInContext(app.slice(app.indexOf("  async function handleUtterance("), app.indexOf("  function announcePause(")), c);
  return { c, events };
}

test("only the person's words reach the AI; an answer that JAWS cut off is said again, once", async () => {
  const notice = "Questa pagina sta accedendo al microfono.";
  let h = harness(notice + " Che ore sono?");
  await h.c.handleUtterance({}, undefined, "");
  assert.deepEqual(h.events, ["asked: Che ore sono?", "said: Ok", "ready"]);
  h = harness(notice);
  await h.c.handleUtterance({}, undefined, "La risposta.");
  await h.c.handleUtterance({}, undefined, "La risposta.");
  assert.deepEqual(h.events, ["said: La risposta.", "ready", "ready"]);
});

test("no instruction, help text or legal page tells anyone to change the microphone", () => {
  const change = /change (?:the )?microphone|cambia (?:il )?microfono|chang\w* de microphone|смени(?:ть)? микрофон|换麦克风|マイクを(?:変更|切り替え)|(?:verander|wijzig) de microfoon|microfoon wijzigen|(?:mudar?|mude|trocar) (?:de|o) microfone/i;
  for (const lang of I.ALL_LANGS) for (const k of ["greeting", "greetingTouch", "greetingShort", "greetingShortTouch", "voiceHelp", "voiceHelpTouch", "help", "helpTouch"]) assert.doesNotMatch(String(I.S[lang][k]), change, lang + "/" + k);
  assert.doesNotMatch(JSON.stringify(require("../instructions.js")), change);
  assert.doesNotMatch(JSON.stringify(require("../legal.js").ACCESSIBILITY), change);
});
