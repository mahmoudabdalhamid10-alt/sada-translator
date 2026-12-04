// Sada: live Egyptian Arabic -> English speech translator. Zero dependencies.
const http=require('http'),fs=require('fs'),path=require('path');
const GEM=process.env.GEMINI_API_KEY||'';
const PORT=process.env.PORT||8787, GROQ=process.env.GROQ_API_KEY||'';
const cache=new Map(); let lastErr='';
const mime={'.webmanifest':'application/manifest+json','.png':'image/png','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.json':'application/json'};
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
async function speechOnce(wav,m,ms){
  const prompt='This is a short audio clip of someone speaking Egyptian Arabic. Transcribe exactly what was said in Arabic script, then translate it into natural, fluent spoken English, understanding Egyptian slang and idioms. If there is no clear speech, return empty strings. Reply as JSON: {"ar":"...","en":"..."}';
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+m+':generateContent',{method:'POST',signal:AbortSignal.timeout(ms),
    headers:{'Content-Type':'application/json','x-goog-api-key':GEM},
    body:JSON.stringify({contents:[{role:'user',parts:[{inlineData:{mimeType:'audio/wav',data:wav.toString('base64')}},{text:prompt}]}],
    generationConfig:{temperature:0,maxOutputTokens:600,responseMimeType:'application/json',thinkingConfig:{thinkingLevel:'minimal'}}})});
  if(!r.ok){let e='';try{e=((await r.json()).error||{}).message||''}catch(x){}throw new Error('gemini '+r.status+' '+e.slice(0,100))}
  const j=await r.json(); const t=(((j.candidates||[])[0]||{}).content||{parts:[]}).parts.map(p=>p.text||'').join('');
  const o=JSON.parse(t.replace(/^```json|```$/g,'').trim()); return {ar:String(o.ar||'').trim(),en:String(o.en||'').trim()};
}
// Gemini latency spikes: race hedged requests, first success wins
function speech(wav){
  return new Promise((resolve,reject)=>{
    let fails=0,done=false,last='';const plan=[[0,'gemini-3.1-flash-lite'],[3000,'gemini-3.1-flash-lite'],[6000,'gemini-3-flash-preview']];
    const timers=plan.map(([d,m])=>setTimeout(async()=>{ if(done)return;
      try{const o=await speechOnce(wav,m,9000); if(!done){done=true;timers.forEach(clearTimeout);resolve(o)}}
      catch(e){last=String(e.message||e);if(++fails===plan.length&&!done)reject(new Error('speech unavailable ('+last+')'))}},d));
  });
}
const zlib=require('zlib');
function crc(b){let c,t=crc.t||(crc.t=Array.from({length:256},(_,n)=>{c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;return c>>>0}));c=0xFFFFFFFF;for(const x of b)c=t[(c^x)&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0}
function chunk(t,d){const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c])}
const icons={};
function icon(n){ if(icons[n])return icons[n]; const raw=Buffer.alloc((n*3+1)*n),cx=n/2;
  for(let y=0;y<n;y++){raw[y*(n*3+1)]=0;for(let x=0;x<n;x++){const d=Math.hypot(x+.5-cx,y+.5-cx)/n;let c=[12,15,20];
   if(d<.34)c=[40,32,16];if(d<.24)c=[120,92,40];if(d<.14)c=[232,176,74];
   const dx=Math.abs(x+.5-cx)/n,dy=(y+.5-cx)/n; if(dx<.045&&dy>-.09&&dy<.04)c=[26,20,5]; if(dx<.012&&dy>=.04&&dy<.12)c=[26,20,5];
   if(dy>0.0&&dy<.09&&Math.abs(Math.hypot(dx,dy-.0)-.075)<.012)c=[26,20,5];
   const o=y*(n*3+1)+1+x*3;raw[o]=c[0];raw[o+1]=c[1];raw[o+2]=c[2]}}
  const ih=Buffer.alloc(13);ih.writeUInt32BE(n,0);ih.writeUInt32BE(n,4);ih[8]=8;ih[9]=2;
  return icons[n]=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])}
function body(req){return new Promise(r=>{const c=[];let n=0;req.on('data',d=>{n+=d.length;if(n>3000000){req.destroy();return}c.push(d)});req.on('end',()=>r(Buffer.concat(c)))})}
http.createServer(async(req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
  const u=new URL(req.url,'http://x'); const send=(c,o)=>{res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o))};
  try{
    if(u.pathname==='/api/config') return send(200,{whisper:!!GROQ,gemini:!!GEM});
    if(u.pathname==='/api/translate'&&req.method==='POST'){
      const {text,from='ar',to='en'}=JSON.parse((await body(req)).toString());
      if(!text||text.length>600) return send(400,{error:'bad text'});
      const t0=Date.now(); return send(200,{text:await translate(text.trim(),from,to),ms:Date.now()-t0});
    }
    if(u.pathname==='/api/speech'&&req.method==='POST'){
      if(!GEM) return send(501,{error:'not configured'});
      const b=await body(req); if(b.length<2000||b.length>2500000) return send(400,{error:'bad audio'});
      const t0=Date.now(); const o=await speech(b); return send(200,{...o,ms:Date.now()-t0});
    }
    if(u.pathname==='/api/stt'&&req.method==='POST'){
      if(!GROQ) return send(501,{error:'whisper not configured'});
      return send(200,{text:await stt(await body(req),req.headers['content-type']||'audio/webm')});
    }
    if(u.pathname==='/icon-192.png'||u.pathname==='/icon-512.png'){res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'public, max-age=86400'});return res.end(icon(u.pathname.includes('512')?512:192))}
    let p=u.pathname==='/'?'/index.html':u.pathname; p=path.normalize(p).replace(/^(\.\.[\/\\])+/,'');
    const f=path.join(__dirname,p);
    if(!['/index.html','/style.css','/app.js','/manifest.webmanifest','/sw.js','/icon-192.png','/icon-512.png'].includes(p)||!fs.existsSync(f)){res.writeHead(404);return res.end('Not found')}
    res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);
  }catch(e){send(502,{error:String(e.message||e)})}
}).listen(PORT,()=>console.log('Sada on :'+PORT));
