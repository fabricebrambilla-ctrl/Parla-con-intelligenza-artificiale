"use strict";
// Instructions and accessibility text for the private page (Italian only): Space or the button starts
// and stops; there is no Ctrl, pause, language or microphone control there (owner, 2026-12-28).
const KEYS = "Premi la barra spaziatrice, oppure il pulsante principale, per iniziare la conversazione. Premi di nuovo per terminarla: la voce si ferma subito e il microfono si spegne.";
const STOP = "Per far smettere di parlare l’assistente senza terminare, di’ «stop», «basta», «stoppati», «smettila di parlare», «silenzio» o una frase simile: tace subito e torna ad ascoltarti.";

function instructions(page) {
  const install = page.sections.at(-1);
  return { ...page, sections: [
    ["Inizia e termina", KEYS + " Consenti il microfono quando il browser lo chiede."],
    ["Parla e interrompi", "Parla liberamente; parlando interrompi l’assistente. " + STOP],
    ["Comandi vocali", "Di’ «parla più veloce», «parla più lentamente», «ripeti», «mostra l’ultima risposta» o «ripeti le istruzioni». Chiedi come funziona qualsiasi funzione. Di’ arrivederci per terminare."],
    install,
  ] };
}
function accessibility(page) {
  const own = {
    "Come si usa": "Parla liberamente. Chiedi orari dei treni, ristoranti o notizie attuali. " + KEYS + " " + STOP,
    "Comandi per il tuo lettore di schermo": "Usa Tab o Maiusc+Tab tra le opzioni del browser, poi Invio. " + KEYS,
    "Limiti noti": "Altoparlanti e lettori di schermo possono causare eco. I controlli automatici non sostituiscono le prove con utenti ciechi.",
  };
  return { ...page, sections: page.sections.map(([h, p]) => [h, own[h] || (Array.isArray(p)
    ? p.filter((x) => !/Cambia lingua|In pausa/.test(x)).concat("«Stop» o «basta»: l’assistente smette subito di parlare.") : p)]) };
}
module.exports = { instructions, accessibility };
