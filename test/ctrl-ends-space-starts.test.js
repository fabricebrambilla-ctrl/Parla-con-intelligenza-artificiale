// 2026-12-28 owner: "Control to stop the recording, just what Esc would do, make Control Esc and remove
// any command with Esc, and space bar to start, NEVER Alt+Shift+T."
// Escape still closes an open language or microphone list (a list key, not a conversation command).
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const app=fs.readFileSync(require.resolve('../public/app.js'),'utf8'),C=require('../public/app-capabilities'),I=require('../public/i18n');
const files=['public/i18n.js','instructions.js','legal.js','public/app-capabilities.js'].map(f=>fs.readFileSync(require.resolve('../'+f),'utf8')).join('\n');

function keys(active){
 const handlers={keydown:[],keyup:[]},calls=[];
 const doc={addEventListener:(t,f)=>{(handlers[t]||(handlers[t]=[])).push(f)}};
 const btn={addEventListener(){},focus(){calls.push('focus')}};
 const c=vm.createContext({OWN:false,C,document:doc,window:{addEventListener(){}},talkBtn:btn,endBtn:{addEventListener(){}},active,
  startConversation:()=>calls.push('start'),togglePause:()=>calls.push('pause'),endConversation:()=>calls.push('end'),
  afterSpeech:()=>false,isOtherControl:el=>!!(el&&el.control)});
 vm.runInContext(app.slice(app.indexOf('  function onTalkPress()'),app.indexOf('  langBtn.addEventListener("click"')),c);
 const fire=(type,e)=>handlers[type].forEach(f=>f({repeat:false,altKey:false,shiftKey:false,ctrlKey:false,metaKey:false,preventDefault(){},target:{},...e}));
 return {fire,calls};
}
test('a lone Ctrl tap ends the conversation, as Escape used to',()=>{
 const k=keys(true);k.fire('keydown',{key:'Control',code:'ControlLeft'});k.fire('keyup',{key:'Control',code:'ControlLeft'});
 assert.deepEqual(k.calls,['end']);
});
test('Escape no longer ends the conversation',()=>{
 const k=keys(true);k.fire('keydown',{key:'Escape'});assert.deepEqual(k.calls,[]);
});
test('Alt+Shift+T does nothing',()=>{
 const k=keys(false);k.fire('keydown',{key:'T',code:'KeyT',altKey:true,shiftKey:true});assert.deepEqual(k.calls,[]);
});
test('Space starts the conversation from the page, but not on another control or while talking',()=>{
 let k=keys(false);k.fire('keydown',{key:' ',code:'Space'});assert.ok(k.calls.includes('start'));
 k=keys(false);k.fire('keydown',{key:' ',code:'Space',target:{control:true}});assert.deepEqual(k.calls,[]);
 k=keys(true);k.fire('keydown',{key:' ',code:'Space'});assert.deepEqual(k.calls,[]);
});
test('no text says Ctrl pauses or resumes, or that Escape ends the session',()=>{
 for(const old of ['Press Ctrl to pause.','Press the button or Ctrl to resume.','use the button or Ctrl to resume','resume with the button or Ctrl',
  'Premi Ctrl per mettere in pausa.','Appuyez sur Ctrl pour mettre en pause.','Нажмите Ctrl для паузы.','按 Ctrl 暂停。','Ctrl で一時停止できます。',
  'Druk op Ctrl om te pauzeren.','Prima Ctrl para pausar.','Pressione Ctrl para pausar.','Натиснете Ctrl за пауза.','press Escape to end the session'])
  assert.ok(!files.includes(old),old);
 for(const lang of I.LANGS)assert.match(I.S[lang].help,/Ctrl/,lang);
 assert.match(I.S.en.help,/end the conversation/);
});
