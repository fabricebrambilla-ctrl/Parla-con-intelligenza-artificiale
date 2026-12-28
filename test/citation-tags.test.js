// gpt-oss adds source markers such as "【0†text】" or "【3†L10-L15】". A speech synthesizer would read
// them aloud, so they must be removed from every reply (voice and agent API).
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const server=fs.readFileSync(require.resolve('../server.js'),'utf8');
const c=vm.createContext({});
vm.runInContext(server.slice(server.indexOf('// Model source markers')>0?server.indexOf('// Model source markers'):server.indexOf('// Speech synthesizers read symbols literally'),server.indexOf('function cleanMessages(')),c);
test('citation markers are removed before the reply is spoken',()=>{
 assert.equal(c.forSpeech('humidity near 87 %【0†text】.'),'humidity near 87 %.');
 assert.equal(c.forSpeech('Released on 17 September 2025【3†L10-L15】【4†source】 in the US.'),'Released on 17 September 2025 in the US.');
 assert.equal(c.forSpeech('On sale the same day. 【source: VR/AR Wiki】'),'On sale the same day. (source: VR/AR Wiki)');
});
test('the agent API text loses citation markers too',()=>{
 assert.equal(c.withoutCitations('Seven degrees【0†text】.'),'Seven degrees.');
});
