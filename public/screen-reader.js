/* Removes what a screen reader (JAWS, NVDA) or the browser said into the microphone, keeping what the person said. */
(function (root) {
  "use strict";
  // Chrome's and Edge's spoken microphone notices, as written in Chromium's own language files (2026-12-28).
  var NOTICES = [
    "This page is accessing your microphone.", "This page has been blocked from accessing your microphone.", "Change this setting in the address bar.", "This page is accessing your camera and microphone.", "This tab is using your microphone", "Microphone allowed", "Microphone in use", "Microphone not allowed",
    "Questa pagina sta accedendo al microfono.", "Questa pagina sta effettuando l'accesso al tuo microfono.", "Modificare questa impostazione nella barra degli indirizzi.", "A questa pagina è stato impedito l'accesso al microfono.", "Cambia questa impostazione nella barra degli indirizzi.", "Questa pagina sta accedendo alla webcam e al microfono.", "Questa scheda sta usando il microfono", "Microfono consentito", "Microfono in uso", "Microfono non consentito",
    "Cette page a accès à votre micro", "L'accès à votre micro est bloqué pour cette page", "Modifiez ce paramètre dans la barre d'adresse.", "Cette page accède à votre caméra et à votre micro", "Cet onglet utilise votre micro", "Micro autorisé", "Micro utilisé", "Micro non autorisé",
    "Тази страница осъществява достъп до микрофона ви.", "Достъпът на тази страница до микрофона ви е блокиран.", "Променете тази настройка от адресната лента.", "Тази страница осъществява достъп до камерата и микрофона ви.", "Този раздел използва микрофона ви", "Достъпът до микрофона е разрешен", "Микрофонът се използва", "Достъпът до микрофона не е разрешен",
    "Этой странице разрешен доступ к вашему микрофону", "Доступ к вашему микрофону для этой страницы заблокирован.", "Измените эту настройку в адресной строке.", "Этот сайт может использовать ваши камеру и микрофон", "На этой вкладке используется ваш микрофон", "Доступ к микрофону разрешен", "Используется микрофон",
    "此网页正在使用您的麦克风。", "系统已阻止此网页使用您的麦克风。", "在地址栏中更改此设置。", "此网页正在使用您的摄像头和麦克风。", "此标签页正在使用您的麦克风", "已允许使用麦克风", "麦克风正在使用中", "已拒绝授予麦克风使用权限",
    "このページはマイクにアクセスしています。", "このページはマイクへのアクセスを禁止されています。", "アドレスバーでこの設定を変更できます。", "このページはカメラとマイクにアクセスしています。", "このタブはマイクを使用しています", "マイクを使用できます", "マイクを使用中", "マイクは許可されていません",
    "Deze pagina heeft toegang tot je microfoon.", "Deze pagina heeft geen toegang tot je microfoon.", "Wijzig deze instelling in de adresbalk.", "Deze pagina heeft toegang tot je camera en microfoon.", "Dit tabblad gebruikt je microfoon", "Microfoon toegestaan", "Microfoon in gebruik", "Microfoon niet toegestaan",
    "Esta página está a aceder ao seu microfone.", "Esta página foi impedida de aceder ao seu microfone.", "Altere esta definição na barra de endereço.", "Esta página está a aceder à sua câmara e microfone.", "Este separador está a usar o seu microfone", "O microfone está a ser usado",
    "Esta página está acessando seu microfone.", "Esta página foi impedida de acessar seu microfone.", "Mude essa configuração na barra de endereço.", "Esta página está acessando sua câmera e seu microfone.", "Esta guia está usando seu microfone", "Microfone permitido", "Microfone em uso", "Acesso ao microfone não permitido"
  ];
  // Whole sentences that only a screen reader says. "Pausa" and other voice commands must never match.
  var SPOKEN = [
    /^(?:desktop|space|spazio|invio|enter|esc|escape|tab|barra spaziatrice)$/,
    /^(?:chiudo|chiudi|chiusura|closing|leaving) (?:il )?menu?s?$/,
    /^(?:apertura|opening) (?:di )?(?:una )?(?:nuova finestra|(?:a )?new window)$/,
    /^(?:casella di (?:ricerca|modifica|testo)(?: (?:edita|editazione|modifica|di))*|(?:search )?edit|search box|edit combo)$/,
    /^(?:digitate|digitare|digita) (?:del |il )?testo$/, /^type (?:in )?text$/,
    /^per (?:spostarsi|spostarmi|attivare|navigare|scegliere)(?: \S+)? (?:usare|usa|usate|premere|premi|premete) .{2,40}$/,
    /^(?:to (?:activate|move|navigate|choose|click)) .{0,20}(?:press|use) .{2,40}$/,
    // A menu or list item: "Taglia CTRL+X 1 di 5".
    /^(?=.*(?:ctrl|control|alt|shift|maiusc|menu|elenco|list|pulsante|button|link|collegamento)).* \d+ (?:di|of) \d+(?: per spostarmi| per spostarsi)?$/,
    // "Pausa pulsante", but not "dov'è il pulsante".
    /^(?!.*\b(?:il|un|del|al|sul|quel|questo|the|a|an|this|that|which|what|where|quale|dove|come)\b)(?:\S+ ){1,5}(?:pulsante|button)$/
  ];
  // The page's own words that a screen reader reads out. Never button names: those are also voice commands.
  var PAGE_KEYS = ["title", "h1", "ownTitle", "help", "shortcutHelp", "paused", "micGuide", "micShort", "micGuideKeyboard", "pauseKey"];
  var CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
  var WORD = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[^\P{L}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+|\p{N}+/gu;

  function words(s) {
    return Array.from(String(s || "").matchAll(WORD)).map(function (m) { return { w: m[0].toLowerCase(), from: m.index, to: m.index + m[0].length }; });
  }
  function bare(s) { return words(s).map(function (x) { return x.w; }).join(" "); }
  function sentences(s) { return String(s || "").split(/(?<=[.!?。！？…])\s*|\s[–—]\s|\n+/u).filter(function (x) { return x.trim(); }); }
  // Speech recognition may mishear one letter of a longer word.
  function alike(a, b) {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
    var i = 0; while (i < a.length && a[i] === b[i]) i++;
    var j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    return Math.max(a.length, b.length) - i - j <= 1;
  }

  var noticeWords = NOTICES.map(words);

  // pageTexts: the strings of the page in the current language (I18N.S[lang]).
  function strip(text, pageTexts) {
    text = String(text || "");
    var page = PAGE_KEYS.map(function (k) { return pageTexts && pageTexts[k]; }).filter(Boolean);
    var known = noticeWords.map(function (p) { return { p: p, min: 4 }; })
      .concat(page.reduce(function (all, t) { return all.concat(sentences(t)); }, []).map(function (t) { return { p: words(t), min: 6 }; }));
    var heard = words(text), out = "", at = 0, cut = false;
    for (var i = 0; i < heard.length;) {
      var best = 0;
      known.forEach(function (k) {
        // A run of words from a known phrase, also when it was cut off at either end.
        var min = CJK.test(k.p.map(function (x) { return x.w; }).join("")) ? 7 : k.min;
        for (var s = 0; s + min <= k.p.length; s++) {
          var n = 0;
          while (i + n < heard.length && s + n < k.p.length && alike(heard[i + n].w, k.p[s + n].w)) n++;
          if (n >= min && n > best) best = n;
        }
      });
      if (best) { out += text.slice(at, heard[i].from) + "\n"; at = heard[i + best - 1].to; i += best; cut = true; }
      else i++;
    }
    out += text.slice(at);
    var whole = new Set(NOTICES.concat(page, page.reduce(function (all, t) { return all.concat(sentences(t)); }, [])).map(bare).filter(function (b) { return CJK.test(b) ? b.length > 7 : b.indexOf(" ") > 0; }));
    var kept = sentences(out).filter(function (s) {
      var b = bare(s);
      if (b && !whole.has(b) && !SPOKEN.some(function (r) { return r.test(b); })) return true;
      cut = true;
      return false;
    });
    return cut ? kept.map(function (s) { return s.replace(/^[\s.,;:!?。，、！？]+/u, "").trim(); }).filter(Boolean).join(" ") : text;
  }

  var api = { strip: strip, NOTICES: NOTICES };
  if (typeof module === "object" && module.exports) module.exports = api; else root.ScreenReader = api;
})(this);
