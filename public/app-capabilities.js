/* Shared, maintained description and pure controls. No identifiers or storage. */
(function(root){
 'use strict';
 function detectDevice(n,coarse){
  n=n||{};var ua=n.userAgent||'',data=n.userAgentData||{},os='Unknown',browser='Unknown',major=null;
  function platform(p){if(/iPad/.test(p))return 'iPad';if(/iPhone|iPod/.test(p))return 'iPhone';if(/Android/.test(p))return 'Android';if(/Win/.test(p))return 'Windows';if(/Mac/.test(p))return 'Mac';if(/Linux/.test(p))return 'Linux';return 'Unknown';}
  os=platform(data.platform||'');
  if(os==='Unknown')os=platform(ua);
  if(os==='Unknown')os=platform(n.platform||'');
  if(os==='Mac'&&n.maxTouchPoints>1)os='iPad';
  var brands=Array.isArray(data.brands)?data.brands:[];
  ['Microsoft Edge','Google Chrome'].some(function(b){var x=brands.find(function(v){return v&&v.brand===b;});if(!x)return false;browser=b==='Microsoft Edge'?'Edge':'Chrome';major=parseInt(x.version,10)||null;return true;});
  if(browser==='Unknown'){
   var patterns=[['Edge',/Edg(?:A|iOS)?\/(\d+)/],['Opera',/OPR\/(\d+)/],['Samsung Internet',/SamsungBrowser\/(\d+)/],['Firefox',/(?:Firefox|FxiOS)\/(\d+)/],['Chrome',/(?:Chrome|CriOS)\/(\d+)/],['Safari',/Version\/(\d+).*Safari/]];
   patterns.some(function(x){var m=ua.match(x[1]);if(!m)return false;browser=x[0];major=Number(m[1]);return true;});
   if(browser==='Unknown'){var chromium=brands.find(function(v){return v&&v.brand==='Chromium';});if(chromium){browser='Chrome';major=parseInt(chromium.version,10)||null;}}
  }
  var md=n.mediaDevices||{},supported={};
  try{if(typeof md.getSupportedConstraints==='function')supported=md.getSupportedConstraints()||{};}catch(_){}
  return {os:os,browser:browser,major:major,mobile:/iPhone|iPad|Android/.test(os)||(os==='Unknown'&&!!coarse),capabilities:{microphone:typeof md.getUserMedia==='function',enumerateDevices:typeof md.enumerateDevices==='function',serviceWorker:!!n.serviceWorker,echoCancellation:!!supported.echoCancellation,noiseSuppression:!!supported.noiseSuppression,autoGainControl:!!supported.autoGainControl}};
 }
 function clampSpeed(v){return Number.isFinite(v)?Math.round(Math.min(1.6,Math.max(.6,v))*10)/10:1;}
 function createCtrlTap(callback){var armed=false,held=new Set();return {
  keydown:function(e){var id=e.code||e.key;if(e.repeat)return;if(e.key==='Control')armed=held.size===0&&!e.altKey&&!e.shiftKey&&!e.metaKey;else armed=false;held.add(id);},
  keyup:function(e){held.delete(e.code||e.key);if(e.key==='Control'){var fire=armed&&held.size===0&&!e.ctrlKey&&!e.altKey&&!e.shiftKey&&!e.metaKey;armed=false;if(fire)callback();}},
  reset:function(){armed=false;held.clear();}
 };}
 function tokens(s){return Array.from(String(s||'').matchAll(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{L}\p{N}]+/gu)).flatMap(function(m){
  // Split CJK runs even when a preceding Latin token consumed them.
  return Array.from(m[0].matchAll(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu)).map(function(t){return {word:t[0].toLowerCase(),end:m.index+t.index+t[0].length};});
 });}
 function similar(a,b){if(a===b)return true;if(Math.min(a.length,b.length)<4||Math.abs(a.length-b.length)>1)return false;var i=0,j=0,errors=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++errors>1)return false;if(a.length>=b.length)i++;if(b.length>=a.length)j++;}return true;}
 function stripEcho(text,spoken){
  var a=tokens(text),b=tokens(spoken),best=0,min=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(String(text))?8:5;if(a.length<min||b.length<min)return text;
  // Only trim a sufficiently long leading echo. Never remove isolated words or novel suffixes.
  for(var start=0;start<=b.length-min;start++){var k=0,exact=0;while(k<a.length&&start+k<b.length&&similar(a[k].word,b[start+k].word)){if(a[k].word===b[start+k].word)exact++;k++;}if(k>=min&&exact/k>=.8)best=Math.max(best,k);}
  return best?String(text).slice(a[best-1].end).replace(/^[\s.,!?;:，。！？]+/u,''):text;
 }
 // True when every word of `text` appears, in order and together, in what the assistant was saying.
 function isEchoOf(text,spoken){
  var a=tokens(text),b=tokens(spoken);if(!a.length||a.length>b.length)return false;
  for(var start=0;start<=b.length-a.length;start++){var k=0;while(k<a.length&&similar(a[k].word,b[start+k].word))k++;if(k===a.length)return true;}
  return false;
 }
 // The private page (Italian only): words that make the assistant stop talking at once.
 // The whole sentence must be a request to stop, so "a che ora si ferma il treno" is still a question.
 var STOP_IT=['stop','stoppa','stoppati','stop party','stop parti','stop ati','stop ti','stoppa ti','stoppa di','stopparti','stoppate','stoppatti','stoppalo','stoppala','basta','basta cosi','basta parlare','basta parole','ferma','fermo','fermati','fermate','fermatevi','ferma la voce','fermati subito',
  'smettila','smetti','smettetela','smettila di parlare','smetti di parlare','smettete di parlare','puoi smettere','puoi smettere di parlare','puoi fermarti','devi fermarti','devi smettere','devi smettere di parlare','vuoi smettere','vuoi smetterla','la smetti','la vuoi smettere',
  'finiscila','finiscila di parlare','falla finita','piantala','piantala di parlare','dacci un taglio','taglia corto','non parlare','non parlare piu','non dire altro','non dire piu niente','non dire piu nulla','non continuare','non andare avanti','non leggere piu','smetti di leggere','smettila di leggere',
  'silenzio','fai silenzio','fa silenzio','fate silenzio','un po di silenzio','silenziati','zitto','zitta','zitti','stai zitto','stai zitta','sta zitto','sta zitta','state zitti','stai in silenzio','stai buono','stai buona','taci','tacete','muto','muta','azzittisciti','zittisciti','zittati','chiudi la bocca','chiudi il becco','tappati la bocca','acqua in bocca',
  'interrompi','interrompiti','interrompi la risposta','interrompi la lettura','blocca','bloccati','blocca la risposta','blocca la voce','pausa','in pausa','metti in pausa','fai una pausa','fai pausa','annulla','cancella','lascia stare','lascia perdere','lascialo perdere',
  'aspetta','aspetta un attimo','aspetta un momento','un attimo','un momento','alt','ho capito basta','va bene cosi','e abbastanza','abbastanza','puo bastare','mi basta','mi basta cosi','stop parlare','stop talking','shut up','stop it'];
 var STOP_FILLER=['ok','okay','oh','eh','ehi','hey','ehm','dai','no','si','ora','adesso','subito','immediatamente','per favore','per piacere','ti prego','ti ho detto','ti ho detto di','ho detto','ho detto di','ho capito','capito','va bene','bene','grazie','e','allora','un po','un attimo','lilla','assistente','claude','per carita','insomma','oddio','mamma mia'];
 var STRONG_IT=['stoppati','stop party','stop parti','stoppa ti','stopparti','fermati','smettila','smettila di parlare','smetti di parlare','stai zitto','stai zitta','sta zitto','sta zitta','non parlare piu','piantala','finiscila','silenzio','zitto','zitta','taci','basta parlare','stop'];
 function plainIt(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').replace(/([a-z])\1+/g,'$1').trim();} // double letters are often misheard: "smetila"
 function phrases(list){return list.map(plainIt).sort(function(a,b){return b.length-a.length;}).join('|');}
 var STOP_ALL=new RegExp('^(?:(?:'+phrases(STOP_IT.concat(STOP_FILLER))+')(?: |$))+$');
 var STOP_ANY=new RegExp('(?:^| )(?:'+phrases(STOP_IT)+')(?: |$)');
 var STOP_EDGE=new RegExp('^(?:'+phrases(STRONG_IT)+')(?: |$)|(?:^| )(?:'+phrases(STRONG_IT)+')$');
 // `talking`: said over the assistant's voice, so some of that voice may have been picked up around the words.
 function isStop(text,talking){var t=plainIt(text);if(!t)return false;return STOP_ALL.test(t)&&STOP_ANY.test(t)||!!talking&&STOP_EDGE.test(t)&&!/^(come|cosa|che|perche|quando|dove|chi|quanto|quale)( |$)/.test(t);}
 function isEndIt(text){var t=plainIt(text);return t.split(' ').length<=5&&/(^| )(arrivederci|addio|ciao ciao|(termina|chiudi|finisci|fine|concludi)( la| dela)? conversazione)( |$)/.test(t);}
 var OWN_BLOCKED=['choose_language','change_microphone','list_microphones','remember_microphone','pause','resume'];
 var commands=['choose_language','show_last_answer','change_microphone','list_microphones','remember_microphone','speed_up','slow_down','pause','resume','read_footer','repeat_instructions','install_app','read_privacy','read_terms','read_about','read_accessibility','read_instructions'];
 function description(d,own){d=d||{};var os=['Windows','Mac','iPhone','iPad','Android','Linux'].includes(d.os)?d.os:'Unknown';var browser=['Chrome','Edge','Firefox','Safari','Opera','Samsung Internet'].includes(d.browser)?d.browser:'Unknown';var install=/iPhone|iPad/.test(os)?'In Safari use Share, Add to Home Screen, then Add.':os==='Mac'&&browser==='Safari'?'In Safari use File, Add to Dock, then Add if available (requires macOS Sonoma or later).':browser==='Edge'?'In Edge open the menu, Apps, Install this site as an app, if available.':browser==='Chrome'?'In Chrome use the available Install button or browser menu Install app/Add to Home screen; desktop Chrome may place installation under Cast, save, and share.':'If your browser offers installation, use its install option. Otherwise open the site in Safari on Apple mobile devices or Chrome/Edge on desktop; you can also bookmark it.';var text='Talk with AI: after Start and browser permission, listen continuously. Speak to interrupt. A lone Ctrl tap ends the conversation and closes the microphone; press Space to start again. The main button or saying pause pauses speech and closes the microphone; press the button again to resume. Voice resume cannot work while the microphone is closed. Screen readers may intercept Ctrl. Ask to repeat instructions, talk faster/slower (0.6 to 1.6, session only), change language, list or change microphones or make the browser remember the microphone (only when asked, never suggest or mention it), show the last answer, hide the last answer, or read the website pages. Say goodbye or tap Ctrl to end the session. Device for this request: '+os+'; browser: '+browser+(Number.isInteger(d.major)&&d.major>0&&d.major<1000?' '+d.major:'')+'. Never claim to control other apps, see the screen, send emails or create downloadable files. Installation: '+install+' Installation may require a physical tap; voice alone cannot grant browser permissions. Offline mode shows connection advice, not AI answers. Use page_command to perform supported controls; named microphone selection is handled by the page.';
  if(own)text=text.replace(/A lone Ctrl tap.*?may intercept Ctrl\. /,'Pressing Space or the main button starts the conversation; pressing it again ends it at once and closes the microphone. There is no pause and no Ctrl key command: never mention them. Saying stop, basta, stoppati or smettila di parlare makes you stop talking at once while the page keeps listening. ').replace(/, change language, list or change microphones.*?mention it\),/,',').replace('Say goodbye or tap Ctrl to end','Say goodbye or press Space to end').replace('; named microphone selection is handled by the page','');
  return text;}
 var api={detectDevice:detectDevice,clampSpeed:clampSpeed,stripEcho:stripEcho,isEchoOf:isEchoOf,createCtrlTap:createCtrlTap,description:description,commands:commands,isStop:isStop,isEndIt:isEndIt,OWN_BLOCKED:OWN_BLOCKED,STOP_IT:STOP_IT};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.AppCapabilities=api;
})(this);
