"use strict";
// The private page: a secret address plus a password, for one person the owner chooses.
// Off (404 like any unknown page) unless both variables are set on Render:
//   PRIVATE_PATH      the secret part of the address: 24+ letters, digits, - or _
//   PRIVATE_PASSWORD  4+ characters
// The password is typed once per browser. After that a signed cookie, unreadable by scripts,
// remembers it for 400 days (the most browsers allow), renewed at every visit. Changing either variable
// signs everyone out. Never commit, log or link the address.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");

const COOKIE = "private_access";
const MAX_AGE_S = 400 * 24 * 3600;

const TEXT = {
  en: { h1: "Private access", intro: "Type the password once. This browser will remember it.", ai: "Here your questions are answered by Claude, an AI by the American company Anthropic, which receives the text of the conversation.", memory: "It can remember what you tell it about yourself, for this private page only. Ask what it remembers, or tell it to forget.", label: "Password", button: "Enter", wrong: "Wrong password. Try again.", wait: "Too many attempts. Wait a minute, then try again.", refused: "I can't help with that question." },
  it: { h1: "Accesso privato", intro: "Scrivi la password una sola volta. Questo browser la ricorderà.", ai: "Qui alle tue domande risponde Claude, un'intelligenza artificiale della società americana Anthropic, che riceve il testo della conversazione.", memory: "Può ricordare ciò che le dici di te, solo per questa pagina privata. Chiedile che cosa ricorda, oppure dille di dimenticare.", label: "Password", button: "Entra", wrong: "Password sbagliata. Riprova.", wait: "Troppi tentativi. Aspetta un minuto e riprova.", refused: "Non posso aiutarti con questa domanda." },
  fr: { h1: "Accès privé", intro: "Saisissez le mot de passe une seule fois. Ce navigateur s'en souviendra.", ai: "Ici, Claude, une IA de la société américaine Anthropic, répond à vos questions et reçoit le texte de la conversation.", memory: "Elle peut se souvenir de ce que vous lui dites sur vous, uniquement pour cette page privée. Demandez-lui ce qu'elle retient, ou dites-lui d'oublier.", label: "Mot de passe", button: "Entrer", wrong: "Mot de passe incorrect. Réessayez.", wait: "Trop de tentatives. Attendez une minute, puis réessayez.", refused: "Je ne peux pas répondre à cette question." },
  bg: { h1: "Личен достъп", intro: "Въведете паролата само веднъж. Този браузър ще я запомни.", ai: "Тук на въпросите ви отговаря Claude, изкуствен интелект на американската компания Anthropic, която получава текста на разговора.", memory: "Може да помни какво му казвате за себе си, само за тази частна страница. Попитайте какво помни или му кажете да забрави.", label: "Парола", button: "Вход", wrong: "Грешна парола. Опитайте отново.", wait: "Твърде много опити. Изчакайте една минута и опитайте отново.", refused: "Не мога да помогна с този въпрос." },
  ru: { h1: "Личный доступ", intro: "Введите пароль один раз. Этот браузер его запомнит.", ai: "Здесь на ваши вопросы отвечает Claude, искусственный интеллект американской компании Anthropic, которая получает текст разговора.", memory: "Он может запоминать то, что вы рассказываете о себе, только для этой закрытой страницы. Спросите, что он помнит, или попросите забыть.", label: "Пароль", button: "Войти", wrong: "Неверный пароль. Попробуйте ещё раз.", wait: "Слишком много попыток. Подождите минуту и попробуйте снова.", refused: "Я не могу помочь с этим вопросом." },
  zh: { h1: "私人访问", intro: "只需输入一次密码，此浏览器会记住。", ai: "在这里，由美国公司 Anthropic 的人工智能 Claude 回答您的问题，该公司会收到对话文字。", memory: "它可以记住您告诉它的个人情况，仅用于此私人页面。您可以问它记得什么，或让它忘记。", label: "密码", button: "进入", wrong: "密码错误，请重试。", wait: "尝试次数过多。请等待一分钟后重试。", refused: "我无法回答这个问题。" },
  ja: { h1: "個人用アクセス", intro: "パスワードの入力は一度だけです。このブラウザーが記憶します。", ai: "ここでは、米国企業 Anthropic の AI「Claude」が質問に答えます。会話の文章は同社に送信されます。", memory: "あなたが自分について話したことを、この非公開ページのためだけに記憶できます。何を覚えているか尋ねたり、忘れるように頼んだりできます。", label: "パスワード", button: "入る", wrong: "パスワードが違います。もう一度お試しください。", wait: "試行回数が多すぎます。1分待ってからもう一度お試しください。", refused: "その質問にはお答えできません。" },
  nl: { h1: "Privétoegang", intro: "Typ het wachtwoord één keer. Deze browser onthoudt het.", ai: "Hier beantwoordt Claude, een AI van het Amerikaanse bedrijf Anthropic, uw vragen. Dat bedrijf ontvangt de tekst van het gesprek.", memory: "Claude kan onthouden wat u over uzelf vertelt, alleen voor deze privépagina. Vraag wat Claude onthoudt, of zeg dat het vergeten moet worden.", label: "Wachtwoord", button: "Openen", wrong: "Verkeerd wachtwoord. Probeer het opnieuw.", wait: "Te veel pogingen. Wacht een minuut en probeer het opnieuw.", refused: "Ik kan niet helpen met die vraag." },
  pt: { h1: "Acesso privado", intro: "Escreva a palavra-passe uma única vez. Este navegador vai lembrar-se dela.", ai: "Aqui quem responde às suas perguntas é o Claude, uma IA da empresa americana Anthropic, que recebe o texto da conversa.", memory: "Pode lembrar-se do que lhe disser sobre si, apenas para esta página privada. Pergunte-lhe o que recorda ou peça-lhe para esquecer.", label: "Palavra-passe", button: "Entrar", wrong: "Palavra-passe errada. Tente novamente.", wait: "Demasiadas tentativas. Aguarde um minuto e tente novamente.", refused: "Não posso ajudar com essa pergunta." },
  "pt-BR": { h1: "Acesso privado", intro: "Digite a senha uma única vez. Este navegador vai se lembrar dela.", ai: "Aqui quem responde às suas perguntas é o Claude, uma IA da empresa americana Anthropic, que recebe o texto da conversa.", memory: "Ele pode se lembrar do que você contar sobre si, apenas para esta página privada. Pergunte o que ele lembra ou peça para esquecer.", label: "Senha", button: "Entrar", wrong: "Senha errada. Tente novamente.", wait: "Muitas tentativas. Aguarde um minuto e tente novamente.", refused: "Não posso ajudar com essa pergunta." },
};
const text = (lang) => TEXT[lang] || TEXT.en;

// A whole web address or quotes pasted into Render by mistake are accepted too.
const secretPath = String(process.env.PRIVATE_PATH || "").trim().replace(/^["']+|["']+$/g, "").replace(/\/+$/, "").split("/").pop();
const password = String(process.env.PRIVATE_PASSWORD || "").trim();
const pathOk = /^[\w-]{24,200}$/.test(secretPath);
const enabled = pathOk && password.length >= 4;
if (!enabled && (secretPath || password)) {
  console.warn("private page: off. PRIVATE_PATH needs 24+ letters, digits, - or _; PRIVATE_PASSWORD needs 4+ characters.");
}
const signingKey = enabled ? crypto.scryptSync(password, "private-access:" + secretPath, 32) : null;
const sha = (s) => crypto.createHash("sha256").update(s).digest();
const sign = (exp) => crypto.createHmac("sha256", signingKey).update(String(exp)).digest("base64url");

// True when this browser has already given the password.
function allowed(req) {
  if (!enabled) return false;
  const m = new RegExp("(?:^|;\\s*)" + COOKIE + "=(\\d{1,12})\\.([\\w-]{43})(?:;|$)").exec(String(req.get("cookie") || ""));
  if (!m || Number(m[1]) < Date.now() / 1000) return false;
  return crypto.timingSafeEqual(Buffer.from(m[2]), Buffer.from(sign(m[1])));
}

// SameSite=Lax: the address may be opened from an email or a message; other sites still cannot use it.
function remember(res) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_S;
  res.append("Set-Cookie", `${COOKIE}=${exp}.${sign(exp)}; Path=/; Max-Age=${MAX_AGE_S}; HttpOnly; Secure; SameSite=Lax`);
}

// `page(req, res)` shows the ordinary voice page; `lang(req)` and `htmlLang(lang)` give the language.
// The private page itself, for its owner: the only page that offers the private app.
const isPrivatePage = (req) => enabled && req.path === "/" + secretPath && allowed(req);

function install(app, { page, lang, htmlLang, memory }) {
  const url = "/" + secretPath;
  // Right address, password missing or too short: say so instead of a puzzling "Not found".
  if (pathOk && !enabled) {
    app.get(url, (req, res) => res.status(503).set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" }).type("text")
      .send(`The private page is not ready: PRIVATE_PASSWORD on Render is ${password ? "too short (it needs at least 4 characters)" : "missing"}.`));
  }
  if (!enabled) return;
  let minute = 0, failures = 0; // no visitor address is kept

  function form(req, res, status, error) {
    const l = lang(req), t = text(l);
    res.set("Content-Security-Policy", "default-src 'none'; style-src 'self'; img-src data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    res.status(status).type("html").send(`<!doctype html>
<html lang="${htmlLang(l)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${error ? t[error] + " " : ""}${t.h1}</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <main class="history">
    <h1>${t.h1}</h1>
    <form method="post" action="${url}">
      <p id="info">${error ? t[error] + " " : ""}${t.intro} ${t.ai} ${t.memory}</p>
      <p><label for="password">${t.label}</label> <input id="password" name="password" type="password" autocomplete="current-password" required autofocus aria-describedby="info"></p>
      <button type="submit">${t.button}</button>
    </form>
  </main>
</body>
</html>`);
  }

  app.use(url, (req, res, next) => {
    res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" });
    next();
  });
  // The private page as an app of its own. It opens here, and asks for the password once on each device.
  app.get(url + "/app.webmanifest", (req, res) => {
    if (!allowed(req)) return res.status(404).type("text").send("Not found");
    const base = JSON.parse(fs.readFileSync(path.join(__dirname, "public", "manifest.webmanifest"), "utf8"));
    const name = String(process.env.PRIVATE_NAME || "").trim().slice(0, 60);
    res.type("application/manifest+json").send(JSON.stringify({ ...base, id: url, start_url: url, scope: url, ...(name ? { name, short_name: name } : {}) }));
  });
  // The account's memory, for whoever knows the password: GET shows it, PUT { "notes": [...] } replaces it.
  app.all(url + "/memory", express.json({ limit: "64kb" }), async (req, res) => {
    if (!allowed(req)) return res.status(401).json({ error: "password needed" });
    if (!["GET", "PUT"].includes(req.method)) return res.status(405).json({ error: "GET or PUT" });
    if (!memory?.configured()) return res.status(503).json({ error: "no database is set" });
    if (req.method === "PUT" && !Array.isArray(req.body?.notes)) return res.status(400).json({ error: "notes must be a list" });
    try {
      if (req.method === "PUT") await memory.change(() => ({ notes: req.body.notes }));
      res.json({ notes: await memory.read() });
    } catch (err) {
      const code = /^[A-Z0-9_]{2,32}$/.test(err?.code) ? err.code : "unavailable";
      console.error("private memory: " + code);
      res.status(503).json({ error: "database unreachable: " + code });
    }
  });
  app.get(url, (req, res) => {
    if (!allowed(req)) return form(req, res, 200);
    remember(res);
    page(req, res);
  });
  app.post(url, express.urlencoded({ extended: false, limit: "2kb", parameterLimit: 5 }), (req, res) => {
    const now = Math.floor(Date.now() / 60000);
    if (now !== minute) { minute = now; failures = 0; }
    if (failures >= 10) return form(req, res, 429, "wait");
    const given = typeof req.body?.password === "string" ? req.body.password.trim() : "";
    if (!crypto.timingSafeEqual(sha(given), sha(password))) {
      failures++;
      return form(req, res, 401, "wrong");
    }
    remember(res);
    res.redirect(303, url);
  });
}

module.exports = { isPrivatePage, install, allowed, remember, enabled, text, TEXT };
