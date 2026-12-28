// One research answer shares a single waiting budget across its model calls, so waits cannot add up
// past the browser's 90-second limit.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const server=fs.readFileSync(require.resolve('../server.js'),'utf8');
test('every model call in a turn passes the same waiting budget',()=>{
 const turn=server.slice(server.indexOf('async function runChatTurn('),server.indexOf('\n}\n',server.indexOf('async function runChatTurn(')));
 assert.match(turn,/const waitBudget = \{ ms: \d+ \}/);
 const calls=turn.match(/groqAnswer\([^;]*?\)\s*;/gs)||[];
 assert.ok(calls.length>=3,'three model calls');
 for(const c of calls)assert.match(c,/waitBudget\)\s*;$/,c.slice(0,80));
 const ms=Number(/const waitBudget = \{ ms: (\d+) \}/.exec(turn)[1]);assert.ok(ms<=45000,'leaves time inside 90 s');
});
