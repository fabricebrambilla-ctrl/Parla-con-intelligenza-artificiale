const {test}=require('node:test'),assert=require('node:assert/strict'),express=require('express'),vm=require('node:vm'),fs=require('node:fs');
const {install}=require('../organization');
async function fixture(store,fn){const app=express();let answers=0;install(app,{store,render(){},answer:async()=>{answers++;return {text:'A test answer.'};}});const s=app.listen(0,'127.0.0.1');await require('node:events').once(s,'listening');try{await fn('http://127.0.0.1:'+s.address().port,()=>answers);}finally{await new Promise(r=>s.close(r));}}
const body={sid:'f3cd7a28-9929-4d7d-9a2c-45ba03562912',messages:[{role:'user',content:'Hello'}]};
test('organization readiness catches unavailable storage before recording or model dispatch',()=>fixture({available:async()=>{throw Error('postgres://secret');}},async(base,answers)=>{
 const r=await fetch(base+'/api/org/test/status');assert.equal(r.status,503);assert.equal((await r.json()).error,'organization_unavailable');assert.equal(answers(),0);
}));
test('organization storage failure is specific and never leaks database details',()=>fixture({available:async()=>{throw Error('postgres://secret');}},async(base,answers)=>{
 const r=await fetch(base+'/api/org/test/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,503);const data=await r.json();assert.equal(data.error,'organization_unavailable');assert.doesNotMatch(JSON.stringify(data),/postgres|secret/);assert.equal(answers(),0);
}));
test('ready organization answers and records one turn',()=>{const rows=[];return fixture({available:async()=>{},append:async(...a)=>rows.push(a)},async(base,answers)=>{
 assert.equal((await fetch(base+'/api/org/test/status')).status,200);
 const r=await fetch(base+'/api/org/test/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);assert.equal((await r.json()).text,'A test answer.');assert.equal(answers(),1);assert.equal(rows.length,1);
});});
test('browser maps organization outage to actionable error, not repeated generic apology',async()=>{
 const src=fs.readFileSync(require.resolve('../public/app'),'utf8'),c=vm.createContext({AbortController,setTimeout,clearTimeout,fetch:async()=>({ok:false,status:503,json:async()=>({error:'organization_unavailable'})})});
 vm.runInContext(src.slice(src.indexOf('  async function request('),src.indexOf('  async function api(')),c);
 await assert.rejects(c.request('/api/org/test/chat',{}),e=>e.code==='errOrganization');
});
