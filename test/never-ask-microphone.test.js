// 2026-12-28 owner: "tell it to never ask about this". The assistant must not ask about or bring up
// the microphone unless the user asks about it.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const server=fs.readFileSync(require.resolve('../server.js'),'utf8');
test('the system prompt tells the assistant never to ask about the microphone',()=>{
 const prompt=server.slice(server.indexOf('function systemPrompt('),server.indexOf('if(agent)p+='));
 assert.match(prompt,/Never ask about the microphone/);
});
