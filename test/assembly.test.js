const {test,before,after,beforeEach}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs');
let status={},seen=[];
const s=http.createServer((q,r)=>{const b=[];q.on('data',d=>b.push(d));q.on('end',()=>{const k=q.headers.authorization,st=status[k]||200;seen.push({k,url:q.url,model:q.headers['x-aai-model'],body:Buffer.concat(b).toString('latin1')});r.writeHead(st,{'Content-Type':'application/json'});r.end(JSON.stringify(st===200?{text:'Che ore sono?'}:{title:'no'}));});});
before(async()=>{await new Promise(r=>s.listen(0,'127.0.0.1',r));process.env.ASSEMBLYAI_BASE_URL='http://127.0.0.1:'+s.address().port;});
after(()=>s.close());
const wav=Buffer.alloc(100);let A;
beforeEach(()=>{for(const n of ['',1,2,3,4,5])delete process.env['ASSEMBLYAI_API_KEY'+n];status={};seen=[];delete require.cache[require.resolve('../assembly')];A=require('../assembly');});
const set=(...k)=>k.forEach((v,i)=>{process.env['ASSEMBLYAI_API_KEY'+(i+1)]=v;});

test('without a key nothing is sent; with one, Italian is asked for',async()=>{
 assert.equal(await A.transcribe(wav,'it'),null);assert.equal(seen.length,0);assert.equal(A.enabled(),false);
 set('a');assert.equal(await A.transcribe(wav,'it'),'Che ore sono?');
 assert.equal(seen[0].url,'/v1/transcribe');assert.equal(seen[0].model,'universal-3-6-pro');assert.match(seen[0].body,/"language_codes":\["it"\]/);
});
test('the keys are used in order, a refused one rests, and the last failure falls back',async()=>{
 set('a','b','c','d','e');
 await A.transcribe(wav,'it');assert.deepEqual(seen.map(x=>x.k),['a']);
 status={a:402,b:401};seen=[];assert.equal(await A.transcribe(wav,'it'),'Che ore sono?');assert.deepEqual(seen.map(x=>x.k),['a','b','c']);
 seen=[];await A.transcribe(wav,'it');assert.deepEqual(seen.map(x=>x.k),['c']);
 status={c:402,d:403,e:429};seen=[];assert.equal(await A.transcribe(wav,'it'),null);assert.deepEqual(seen.map(x=>x.k),['c','d','e']);
});
test('a fault of the service or a repeated key does not try the others',async()=>{
 set('a','a','b');assert.equal(A.count(),2);status={a:500};assert.equal(await A.transcribe(wav,'it'),null);assert.deepEqual(seen.map(x=>x.k),['a']);
});
test('only the private page can reach it, before the free recogniser',()=>{
 const server=fs.readFileSync(require.resolve('../server.js'),'utf8');
 assert.match(server,/if \(own\) \{\s*const words = await assembly\.transcribe/);assert.equal(server.split('assembly.transcribe').length,2);
});
