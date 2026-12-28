// 2026-12-28 owner: "it should be press space to start not alt shift t". Space activates the focused
// Start button natively; the help text and the screen-reader shortcut hint must say Space.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const I=require('../public/i18n.js');
const html=fs.readFileSync(require.resolve('../public/index.html'),'utf8');
const SPACE={en:/Space/,it:/barra spaziatrice/,fr:/Espace/,bg:/интервал/,ru:/пробел/,zh:/空格/,ja:/スペース/,nl:/spatiebalk/,pt:/barra de espaço/,'pt-BR':/barra de espaço/};
test('the start instruction says Space in every language, never Alt+Shift+T',()=>{
 for(const lang of Object.keys(SPACE)){
  const s=I.S[lang].shortcutHelp;
  assert.match(s,SPACE[lang],lang);assert.doesNotMatch(s,/Alt/i,lang);
 }
});
test('the Start button no longer announces Alt+Shift+T to screen readers',()=>{
 assert.doesNotMatch(html,/aria-keyshortcuts="Alt\+Shift\+T"/);
});
