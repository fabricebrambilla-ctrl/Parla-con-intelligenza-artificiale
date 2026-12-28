// 2026-12-28 owner: "limit the usage in the backend without changing anything in the frontend".
// Groq's free tier allows 8,000 tokens per minute per account; one research answer used 9,000 to 12,000.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),http=require('node:http'),{spawn}=require('node:child_process'),path=require('node:path');
const server=fs.readFileSync(require.resolve('../server.js'),'utf8');

test('conversation history sent to the model is capped, newest messages kept',()=>{
 const c=vm.createContext({});
 vm.runInContext(server.slice(server.indexOf('function cleanMessages('),server.indexOf('// Recognizable current-information requests')),c);
 const long=i=>({role:i%2?'assistant':'user',content:String(i).repeat(1900)});
 const kept=c.capHistory(Array.from({length:20},(_,i)=>long(i)).concat([{role:'user',content:'latest question'}]));
 const total=kept.reduce((n,m)=>n+m.content.length,0);
 assert.ok(total<=8000,`kept ${total} characters`);
 assert.equal(kept.at(-1).content,'latest question');
 assert.equal(kept[0].role,'user','starts with a user message');
 assert.deepEqual(c.capHistory([{role:'user',content:'x'.repeat(2000)}]).length,1,'a single long question is always kept');
});

test('the research rules no longer repeat the "read a long article aloud" sentence',()=>{
 const rules=server.slice(server.indexOf('const READING_RULES ='),server.indexOf('// Model source markers'));
 assert.equal(rules.split('To read a long article aloud').length-1,1);
 assert.match(rules,/Shall I continue\?/);assert.match(rules,/answer only the questions in that part/);
});

test('when tools are switched off for the last call, the tool list is not sent',async()=>{
 const bodies=[];
 const fake=http.createServer((req,res)=>{let b='';req.on('data',d=>b+=d).on('end',()=>{res.setHeader('content-type','application/json');
  if(req.url.includes('/search'))return res.end(JSON.stringify({results:[{title:'T',url:'https://example.org/'+bodies.length,content:'Some text.'}]}));
  if(req.url.includes('/extract'))return res.end(JSON.stringify({results:[{url:'https://example.org/1',raw_content:'Page text.'}]}));
  if(req.url.includes('/models'))return res.end(JSON.stringify({data:[{id:'openai/gpt-oss-120b'},{id:'openai/gpt-oss-20b'},{id:'whisper-large-v3-turbo'}]}));
  if(req.url.includes('/chat/completions')){const body=JSON.parse(b);bodies.push(body);
   const msg=body.tools&&body.tool_choice!=='none'?{role:'assistant',content:'',tool_calls:[{id:'c'+bodies.length,type:'function',function:{name:'web_search',arguments:JSON.stringify({query:'q'+bodies.length})}}]}:{role:'assistant',content:'Final answer.'};
   return res.end(JSON.stringify({choices:[{message:msg,finish_reason:'stop'}],usage:{prompt_tokens:1,completion_tokens:1}}));}
  res.end('{}');});}).listen(3974);
 const app=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:'3975',GROQ_API_KEY:'x',TAVILY_API_KEY:'y',
  GROQ_BASE_URL:'http://localhost:3974/openai/v1',TAVILY_BASE_URL:'http://localhost:3974/search',NEW_LANGUAGES:''},stdio:'ignore'});
 try{
  for(let i=0;i<50;i++){try{await fetch('http://localhost:3975/health');break;}catch{await new Promise(r=>setTimeout(r,100));}}
  const r=await fetch('http://localhost:3975/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({lang:'en',messages:[{role:'user',content:'Tell me about something'}]})});
  const text=await r.text();assert.match(text,/Final answer/);
  const last=bodies.at(-1);
  assert.equal(last.tools,undefined,'no tool list on the final call');assert.equal(last.tool_choice,undefined);
  assert.ok(bodies.slice(0,-1).every(b=>Array.isArray(b.tools)),'earlier calls keep their tools');
 }finally{app.kill();fake.close();}
});

test('a forced tool call sends only that tool',()=>{
 const turn=server.slice(server.indexOf('const toolChoice = mustSearch'),server.indexOf('stop, waitBudget);',server.indexOf('const toolChoice = mustSearch')));
 assert.match(turn,/TOOLS\.filter\(t => t\.function\.name === toolChoice\.function\.name\)/);
});
