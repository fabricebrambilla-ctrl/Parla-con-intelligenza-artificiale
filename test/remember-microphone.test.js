// 2026-12-28 owner: "have a command where it remembers the microphone request forever if asked once".
// A page cannot make the browser remember a permission; only the browser can. The command speaks the
// exact steps that make the browser allow the microphone for this site from now on, only when asked.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const app=fs.readFileSync(require.resolve('../public/app.js'),'utf8'),I=require('../public/i18n'),C=require('../public/app-capabilities');
const SAY={en:'remember the microphone',it:'ricorda il microfono',fr:'retiens le microphone',bg:'запомни микрофона',ru:'запомни микрофон',
 zh:'记住麦克风',ja:'マイクを記憶して',nl:'onthoud de microfoon',pt:'memoriza o microfone','pt-BR':'lembre do microfone'};
function ctx(device){
 const said=[];const c=vm.createContext({OWN:false,C,I,device,lang:'en',session:1,mics:[],member:null,lastSaid:'',speed:1,
  tt:k=>I.t('en',k),tk:k=>I.t('en',k),say:async t=>{said.push(t);return false},goReady(){},setState(){},
  window:{},navigator:{userAgent:''},renderTexts(){},set(){},get(){}});
 vm.runInContext(app.slice(app.indexOf('  var COMMANDS = {'),app.indexOf('  async function runCommand(')),c);
 vm.runInContext(app.slice(app.indexOf('  async function runCommand('),app.indexOf('\n  }\n',app.indexOf('  async function runCommand('))+4),c);
 return {c,said};
}
test('every language has the command and both sets of steps',()=>{
 for(const lang of I.LANGS){
  assert.ok(I.S[lang].micRemember && I.S[lang].micRememberApple,lang);
  assert.match(I.S[lang].micRemember,/(Shift|Maiusc|Maj)\+Tab/,lang);
 }
 const {c}=ctx({os:'Windows',browser:'Chrome'});
 for(const [lang,phrase] of Object.entries(SAY))assert.equal(c.voiceCommand(phrase),'remembermic',lang);
});
test('the command speaks the browser steps; Safari and iPhone get the Apple steps',async()=>{
 let h=ctx({os:'Windows',browser:'Chrome'});await h.c.runCommand('remembermic');assert.deepEqual(h.said,[I.t('en','micRemember')]);
 h=ctx({os:'iPhone',browser:'Safari'});await h.c.runCommand('remembermic');assert.deepEqual(h.said,[I.t('en','micRememberApple')]);
 h=ctx({os:'Mac',browser:'Safari'});await h.c.runCommand('remembermic');assert.deepEqual(h.said,[I.t('en','micRememberApple')]);
});
test('the assistant can run it when asked in other words',()=>{
 assert.ok(C.commands.includes('remember_microphone'));
 assert.match(app,/remember_microphone: "remembermic"/);
});
