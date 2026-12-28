// Private page only (owner, 2026-12-28): Space starts and stops, no Ctrl, no pause, Italian stop words.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const app=fs.readFileSync(require.resolve('../public/app.js'),'utf8'),C=require('../public/app-capabilities'),I=require('../public/i18n'),SR=require('../public/screen-reader');
const OWN=require('../own-pages'),INSTRUCTIONS=require('../instructions'),LEGAL=require('../legal');

test('every listed phrase stops the answer; questions and other requests do not',()=>{
 for(const p of C.STOP_IT)assert.equal(C.isStop(p),true,p);
 for(const p of ['Stoppati!','Smettila di parlare, per favore.','Ok, basta così, grazie.','Basta, basta, basta!','Stai zitta adesso.','No, fermati!','Non parlare più.','Va bene, stop.','Stop Party','Smetila di parlare.'])assert.equal(C.isStop(p),true,p);
 for(const p of ['','Grazie.','Sì.','Ok','Un caffè','A che ora si ferma il treno?','Basta un documento per viaggiare?','Come si dice stai zitto in inglese?','Ferma la musica','Quanto basta di sale','Arrivederci','Annulla la prenotazione'])assert.equal(C.isStop(p),false,p);
 assert.equal(C.isStop('il treno delle otto parte da stoppati',true),true);
 assert.equal(C.isStop('Come si dice smettila',true),false);
 assert.equal(C.isEndIt('Termina la conversazione.'),true);assert.equal(C.isEndIt('Basta'),false);
});

function harness(text,state){
 const events=[],c=vm.createContext({OWN:true,SR,C,I,resaid:'',ownBlocked:()=>false,session:1,state,active:true,continuous:true,choosing:false,lang:'it',member:null,mics:[],transcript:[],
  echoUntil:0,spokenEcho:'Il treno parte alle otto',performance:{now:()=>10000},paused:false,muteUntil:0,noise:.004,ctx:{sampleRate:16000},
  stopThinking(){},startThinking(){},setState:s=>{c.state=s},stopSpeaking:()=>events.push('silent'),goReady:()=>events.push('ready'),
  api:async()=>({text}),chat:async()=>{events.push('chat');return {text:'ok'}},say:async t=>{events.push('said')},encodeWav:()=>'wav',
  privateMemory(){},keepPrivateMemory(){},rememberAnswer(){},device:{},context:'',readingPage:null,isGoodbye:()=>false,voiceCommand:()=>null,PAGE_COMMANDS:{},failures:0,explanations:{},
  tt:k=>I.t('it',k),tk:k=>I.t('it',k),fail:k=>events.push(k)});
 const load=(a,b)=>vm.runInContext(app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a))),c);
 load('  async function handleUtterance(','  function announcePause(');load('  var SEVEN_SECONDS','  function encodeWav');
 return {c,events};
}
const loud=new Float32Array(320).fill(.1),quiet=new Float32Array(320);
const settle=()=>new Promise(r=>setImmediate(r));

test('a stop word over the answer: silent within a fifth of a second, no reply, never said again',async()=>{
 const {c,events}=harness('Stoppati!','speaking');
 c.rec={auto:false,frames:[],elapsed:0,voiced:0,silence:0,speechFrames:0,speechStarted:false};
 for(let i=0;i<10;i++)c.onFrame(loud);
 assert.deepEqual(events,['silent']);
 await c.handleUtterance({},undefined,'Il treno parte alle otto');
 assert.deepEqual(events,['silent','ready']);
});
test('a stop word while the answer is being prepared cancels it; other words do not',async()=>{
 for(const [text,stops] of [['Smettila di parlare.',true],['E anche per Roma',false]]){
  const {c,events}=harness(text,'processing');c.transcript.push({role:'user',content:'x'});
  for(let i=0;i<15;i++)c.onFrame(loud);
  for(let i=0;i<25;i++)c.onFrame(quiet);
  await settle();
  assert.equal(events.includes('ready'),stops);assert.equal(c.session,stops?2:1);assert.equal(c.transcript.length,stops?0:1);
 }
});
test('the public page does not listen for stop words while preparing an answer',async()=>{
 const {c,events}=harness('stop','processing');c.OWN=false;
 for(let i=0;i<60;i++)c.onFrame(i<15?loud:quiet);
 await settle();assert.deepEqual(events,[]);
});

function keys(active){
 const h={keydown:[],keyup:[]},calls=[],btn={addEventListener:(t,f)=>{btn.press=f},focus(){}};
 const c=vm.createContext({OWN:true,C,document:{addEventListener:(t,f)=>h[t].push(f)},window:{addEventListener(){}},talkBtn:btn,endBtn:{addEventListener(){}},active,
  startConversation:()=>{calls.push('start');c.active=true},togglePause:()=>calls.push('pause'),endConversation:()=>{calls.push('end');c.active=false},afterSpeech:()=>false,isOtherControl:el=>!!(el&&el.control)});
 vm.runInContext(app.slice(app.indexOf('  function onTalkPress()'),app.indexOf('  langBtn.addEventListener("click"')),c);
 return {calls,btn,fire:(t,e)=>h[t].forEach(f=>f({repeat:false,altKey:false,shiftKey:false,ctrlKey:false,metaKey:false,preventDefault(){},target:{},...e}))};
}
test('Space starts, Space again ends; holding it is one press; Ctrl does nothing; the button never pauses',()=>{
 const k=keys(false),space={key:' ',code:'Space'};
 k.fire('keydown',space);k.fire('keydown',{...space,repeat:true});assert.deepEqual(k.calls,['start']);
 k.fire('keydown',{key:'Control',code:'ControlLeft'});k.fire('keyup',{key:'Control',code:'ControlLeft'});assert.deepEqual(k.calls,['start']);
 k.fire('keydown',{...space,target:{control:true}});assert.deepEqual(k.calls,['start']);
 k.fire('keydown',space);assert.deepEqual(k.calls,['start','end']);
 k.btn.press();k.btn.press();assert.deepEqual(k.calls,['start','end','start','end']);
});
test('nothing written for the private page mentions Ctrl, pausing or the language',()=>{
 const own=app.slice(app.indexOf('var OWN_TEXT'),app.indexOf('function ownBlocked'));
 const text=[own,OWN.instructions(INSTRUCTIONS.it),OWN.accessibility(LEGAL.ACCESSIBILITY.it)].map(x=>JSON.stringify(x)).join(' ');
 assert.doesNotMatch(text,/ctrl|in pausa|di’ pausa|«pausa»|riprend|cambia lingua|parla italiano/i);
 const d=C.description({os:'Windows',browser:'Edge'},true);
 assert.doesNotMatch(d,/Ctrl tap|tap Ctrl|saying pause|change language|change microphones/);assert.match(d,/Space/);
 assert.match(C.description({os:'Windows'}),/A lone Ctrl tap/);
});
test('sound is reduced to 16 kHz without folding high noise into the voice',async()=>{
 const c=vm.createContext({Blob});vm.runInContext(app.slice(app.indexOf('  function lowPass('),app.indexOf('  // ----------',app.indexOf('  function encodeWav('))),c);
 for(const rate of [48000,44100]){
  const level=async hz=>{const f=Float32Array.from({length:rate},(_,i)=>.5*Math.sin(2*Math.PI*hz*i/rate));const t0=Date.now();
   const b=Buffer.from(await c.encodeWav([f],rate).arrayBuffer());assert.equal(b.length,44+32000);let s=0;for(let i=2044;i<30044;i+=2)s+=(b.readInt16LE(i)/32768)**2;return Math.sqrt(s/14000)/.3535;};
  assert.ok(await level(1000)>.97);assert.ok(await level(5000)>.8);assert.ok(await level(11000)<.03);
 }
});
test('a key press does not cut a hole in a sentence already begun',()=>{
 const {c}=harness('','listening');c.rec={auto:false,frames:[],elapsed:0,voiced:0,silence:0,speechFrames:0,speechStarted:false};
 for(let i=0;i<12;i++)c.onFrame(loud);const n=c.rec.frames.length;c.muteUntil=11000;c.onFrame(loud);assert.equal(c.rec.frames.length,n+1);
 c.OWN=false;c.onFrame(loud);assert.equal(c.rec.frames.length,n+1);
});
