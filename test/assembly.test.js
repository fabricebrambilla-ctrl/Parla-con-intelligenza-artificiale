const {test,after}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs');
let status=200,seen=null;
const s=http.createServer((q,r)=>{const b=[];q.on('data',d=>b.push(d));q.on('end',()=>{seen={url:q.url,headers:q.headers,body:Buffer.concat(b).toString('latin1')};r.writeHead(status,{'Content-Type':'application/json'});r.end(JSON.stringify(status===200?{text:'Che ore sono?'}:{title:'no'}));});});
after(()=>s.close());
const A=require('../assembly');
test('AssemblyAI is used only with a key, in Italian, and any failure falls back',async()=>{
 await new Promise(r=>s.listen(0,'127.0.0.1',r));process.env.ASSEMBLYAI_BASE_URL='http://127.0.0.1:'+s.address().port;
 delete process.env.ASSEMBLYAI_API_KEY;assert.equal(await A.transcribe(Buffer.alloc(100),'it'),null);assert.equal(seen,null);
 process.env.ASSEMBLYAI_API_KEY='test-key';
 assert.equal(await A.transcribe(Buffer.alloc(100),'it'),'Che ore sono?');
 delete process.env.ASSEMBLYAI_API_KEY;process.env.ASSEMBLYAI_API_KEY1='test-key';assert.equal(A.enabled(),true);
 assert.equal(seen.url,'/v1/transcribe');assert.equal(seen.headers.authorization,'test-key');assert.equal(seen.headers['x-aai-model'],'universal-3-6-pro');assert.match(seen.body,/"language_codes":\["it"\]/);
 status=402;assert.equal(await A.transcribe(Buffer.alloc(100),'it'),null);
});
test('only the private page can reach it, before the free recogniser',()=>{
 const server=fs.readFileSync(require.resolve('../server.js'),'utf8');
 assert.match(server,/if \(own\) \{\s*const words = await assembly\.transcribe/);assert.equal(server.split('assembly.transcribe').length,2);
});
