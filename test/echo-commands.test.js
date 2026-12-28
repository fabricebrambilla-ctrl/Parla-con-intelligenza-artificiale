// The microphone can pick up the assistant's own voice from the speakers. The greeting ends with
// "... or change microphone", so a short echo became the "mic" command and the page answered
// "I can find only one microphone". A command that only repeats what the assistant was saying when
// the recording interrupted it is an echo and must be ignored.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const app=fs.readFileSync(require.resolve('../public/app.js'),'utf8'),C=require('../public/app-capabilities'),I=require('../public/i18n');
const greeting='You can say talk faster, change language to English, or change microphone.';

test('isEchoOf: short phrases taken from the assistant speech are echoes, new words are not',()=>{
 assert.equal(C.isEchoOf('Change microphone.',greeting),true);
 assert.equal(C.isEchoOf('change language to English',greeting),true);
 assert.equal(C.isEchoOf('change microphone','The train leaves at ten thirty.'),false);
 assert.equal(C.isEchoOf('change my microphone please',greeting),false);
 assert.equal(C.isEchoOf('',greeting),false);
 assert.equal(C.isEchoOf('change microphone',''),false);
});

function harness(text){
 const events=[],c=vm.createContext({OWN:false,SR:require('../public/screen-reader'),resaid:'',ownBlocked:()=>false,C,I,session:1,state:'speaking',lang:'en',typed:undefined,member:null,mics:[],transcript:[],
  echoUntil:0,spokenEcho:greeting,performance:{now:()=>10000},paused:false,muteUntil:0,noise:.004,stopThinking(){},startThinking(){},
  setState:s=>{c.state=s},stopSpeaking:null,goReady:()=>events.push('ready'),runCommand:async cmd=>events.push('command:'+cmd),
  api:async()=>({text}),isGoodbye:()=>false,chat:async()=>{events.push('chat');return {text:'ok'}},say:async t=>events.push(t),
  tt:k=>I.t('en',k),tk:k=>I.t('en',k),fail:k=>events.push(k),rememberAnswer(){},
  voiceCommand:t=>/microphone/i.test(t)?'mic':null});
 const load=(a,b)=>vm.runInContext(app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a))),c);
 load('  async function handleUtterance(','  function announcePause(');
 load('  var SEVEN_SECONDS','  function encodeWav');
 return {c,events};
}

test('an interruption remembers what the assistant was saying',()=>{
 const {c}=harness('');c.rec={auto:false,frames:[],elapsed:0,voiced:0,silence:0,speechFrames:0,speechStarted:false};
 for(let i=0;i<15;i++)c.onFrame(new Float32Array(320).fill(.1));
 assert.equal(c.rec.echo,greeting);
});

test('an echoed command is ignored instead of answering about the microphone',async()=>{
 const {c,events}=harness('Change microphone.');
 await c.handleUtterance({},undefined,greeting);
 assert.deepEqual(events,['ready']);
});

test('the same command said after the assistant finished still works',async()=>{
 const {c,events}=harness('Change microphone.');
 await c.handleUtterance({},undefined,'');
 assert.deepEqual(events,['command:mic']);
});
