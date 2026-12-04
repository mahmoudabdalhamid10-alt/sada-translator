// Sada: live Egyptian Arabic -> English speech translator. Zero dependencies.
const http=require('http'),fs=require('fs'),path=require('path');
const GEM=process.env.GEMINI_API_KEY||'';
const PORT=process.env.PORT||8787, GROQ=process.env.GROQ_API_KEY||'';
const cache=new Map(); let lastErr='';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.json':'application/json'};
async function gemini(q,model){
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',signal:AbortSignal.timeout(4000),
   headers:{'Content-Type':'application/json','x-goog-api-key':GEM},
   body:JSON.stringify({systemInstruction:{parts:[{text:'You are a live interpreter. Translate the Egyptian Arabic speech transcript into natural, fluent spoken English. Understand Egyptian slang and idioms and keep the meaning and tone. Output only the English translation, nothing else.'}]},
   contents:[{role:'user',parts:[{text:q}]}],generationConfig:{temperature:0.2,maxOutputTokens:1000,thinkingConfig:{thinkingLevel:'minimal'}}})});
  if(!r.ok){let m='';try{m=((await r.json()).error||{}).message||''}catch(e){}throw new Error('gemini '+r.status+' '+m.slice(0,120))}
  const j=await r.json(); const t=(((j.candidates||[])[0]||{}).content||{parts:[]}).parts.map(p=>p.text||'').join('').trim();
  if(!t) throw new Error('empty'); return t;
}
async function translate(q,sl,tl){
  const k=sl+tl+q; if(cache.has(k)) return cache.get(k);
  if(GEM&&sl==='ar'){for(const m of ['gemini-3.1-flash-lite','gemini-3.1-flash-lite','gemini-3.5-flash-lite']){try{const t=await gemini(q,m);cache.set(k,t);return t}catch(e){lastErr=String(e.message||e)}}}
  const u='https://api.mymemory.translated.net/get?q='+encodeURIComponent(q)+'&langpair='+sl+'|'+tl;
  const r=await fetch(u,{signal:AbortSignal.timeout(6000)}); const j=await r.json();
  let t=(j.responseData&&j.responseData.translatedText)||'';
  if(!t||/MYMEMORY WARNING|QUERY LENGTH/i.test(t)) throw new Error('translation unavailable'+(lastErr?' ('+lastErr+')':''));
  t=t.replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&amp;/g,'&');
  if(cache.size>500) cache.clear(); cache.set(k,t); return t;
}
async function stt(buf,type){ // optional Whisper path (Groq whisper-large-v3-turbo)
  const fd=new FormData(); fd.append('file',new Blob([buf],{type}),'a.webm');
  fd.append('model','whisper-large-v3-turbo'); fd.append('language','ar'); fd.append('response_format','json');
  const r=await fetch('https://api.groq.com/openai/v1/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+GROQ},body:fd});
  if(!r.ok) throw new Error('stt '+r.status); return (await r.json()).text||'';
}
function body(req){return new Promise(r=>{const c=[];req.on('data',d=>c.push(d));req.on('end',()=>r(Buffer.concat(c)))})}
http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://x'); const send=(c,o)=>{res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o))};
  try{
    if(u.pathname==='/api/config') return send(200,{whisper:!!GROQ,gemini:!!GEM});
    if(u.pathname==='/api/translate'&&req.method==='POST'){
      const {text,from='ar',to='en'}=JSON.parse((await body(req)).toString());
      if(!text||text.length>600) return send(400,{error:'bad text'});
      const t0=Date.now(); return send(200,{text:await translate(text.trim(),from,to),ms:Date.now()-t0});
    }
    if(u.pathname==='/api/stt'&&req.method==='POST'){
      if(!GROQ) return send(501,{error:'whisper not configured'});
      return send(200,{text:await stt(await body(req),req.headers['content-type']||'audio/webm')});
    }
    let p=u.pathname==='/'?'/index.html':u.pathname; p=path.normalize(p).replace(/^(\.\.[\/\\])+/,'');
    const f=path.join(__dirname,p);
    if(!['/index.html','/style.css','/app.js'].includes(p)||!fs.existsSync(f)){res.writeHead(404);return res.end('Not found')}
    res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);
  }catch(e){send(502,{error:String(e.message||e)})}
}).listen(PORT,()=>console.log('Sada on :'+PORT));
