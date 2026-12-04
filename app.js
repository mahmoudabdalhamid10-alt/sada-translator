const $=id=>document.getElementById(id);
const bars=$('bars');for(let i=0;i<17;i++)bars.appendChild(document.createElement('i'));
const mic=$('mic'),stage=document.body;
const API=/github\.io$/.test(location.hostname)?'https://sada-translator.onrender.com':'';
fetch(API+'/api/config').catch(()=>{});
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
let best=null,on=false,voices=[],ctx,stream,proc,src,ana,raf,queue=Promise.resolve();
// voice activity settings
const START=0.018, STOP=0.012, HANG_MS=650, MIN_MS=450, MAX_MS=14000;
function setStatus(t,a){$('status').textContent=t;$('status').classList.toggle('on',!!a)}
function hint(t,err){$('hint').textContent=t;$('hint').style.color=err?'#e86a5a':''}
function loadVoices(){if(!('speechSynthesis' in window))return;voices=speechSynthesis.getVoices().filter(v=>/^en/i.test(v.lang));best=voices.find(v=>/natural|neural|google us|samantha|aria|jenny/i.test(v.name))||voices.find(v=>/en-US/i.test(v.lang))||voices[0]}
loadVoices();if('speechSynthesis' in window)speechSynthesis.onvoiceschanged=loadVoices;
function unlockSpeech(){try{const u=new SpeechSynthesisUtterance(' ');u.volume=0;speechSynthesis.speak(u)}catch(e){}}
function speak(t){if(!$('speak').checked||!('speechSynthesis' in window))return;const u=new SpeechSynthesisUtterance(t);
 const v=best;if(v){u.voice=v;u.lang=v.lang}else u.lang='en-US';u.rate=1.02;speechSynthesis.speak(u)}
function wavFrom(chunks,rate){let n=0;chunks.forEach(c=>n+=c.length);const ratio=rate/16000,len=Math.floor(n/ratio),pcm=new Int16Array(len);
 const all=new Float32Array(n);let o=0;chunks.forEach(c=>{all.set(c,o);o+=c.length});
 for(let i=0;i<len;i++){const a=all[Math.floor(i*ratio)]||0;pcm[i]=Math.max(-1,Math.min(1,a))*32767}
 const buf=new ArrayBuffer(44+len*2),v=new DataView(buf),w=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i))};
 w(0,'RIFF');v.setUint32(4,36+len*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
 v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,len*2,true);
 new Int16Array(buf,44).set(pcm);return new Blob([buf],{type:'audio/wav'})}
function send(blob){
 $('ar').textContent='...';$('ar').classList.add('interim');setStatus('Translating',true);
 queue=queue.then(async()=>{
  try{let j,r;for(let i=0;i<2;i++){const t0=performance.now();r=await fetch(API+'/api/speech',{method:'POST',headers:{'Content-Type':'audio/wav'},body:blob});j=await r.json();if(r.ok){j.ms=Math.round(performance.now()-t0);break}}
   if(!r.ok)throw new Error(j.error||'failed');
   $('ar').classList.remove('interim');
   if(!j.ar){$('ar').textContent='...';return}
   $('ar').textContent=j.ar;$('en').textContent=j.en;$('lat').textContent=(j.ms/1000).toFixed(1)+' s';
   const li=document.createElement('li');li.innerHTML='<div class="a"></div><div class="e"></div>';li.children[0].textContent=j.ar;li.children[1].textContent=j.en;$('log').prepend(li);speak(j.en)
  }catch(e){$('ar').classList.remove('interim');$('en').textContent='Could not translate that. Check your connection and try again.'}
  finally{setStatus(on?'Live':'Ready',on)}})}
async function start(){
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){hint('This browser cannot use the microphone. Open the page in Chrome or Safari over https.',true);return}
 unlockSpeech();
 try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})}
 catch(e){const n=e&&e.name;hint(n==='NotAllowedError'||n==='SecurityError'?'Microphone is blocked. Allow it in the browser address bar or site settings, then tap again.':n==='NotFoundError'?'No microphone found on this device.':'Could not open the microphone ('+(n||'error')+').',true);return}
 ctx=new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')await ctx.resume();
 src=ctx.createMediaStreamSource(stream);ana=ctx.createAnalyser();ana.fftSize=64;src.connect(ana);
 proc=ctx.createScriptProcessor(4096,1,1);src.connect(proc);proc.connect(ctx.destination);
 let chunks=[],speaking=false,lastVoice=0,t0=0;const el=bars.children,d=new Uint8Array(ana.frequencyBinCount);
 proc.onaudioprocess=e=>{if(!on)return;const x=new Float32Array(e.inputBuffer.getChannelData(0));let s=0;for(let i=0;i<x.length;i++)s+=x[i]*x[i];const rms=Math.sqrt(s/x.length),now=performance.now();
  if(!speaking&&rms>START){speaking=true;t0=now;chunks=[];lastVoice=now;$('ar').textContent='Listening...';$('ar').classList.add('interim')}
  if(speaking){chunks.push(x);if(rms>STOP)lastVoice=now;
   if(now-lastVoice>HANG_MS||now-t0>MAX_MS){speaking=false;const dur=lastVoice-t0;const c=chunks;chunks=[];if(dur>=MIN_MS)send(wavFrom(c,ctx.sampleRate));else{$('ar').textContent='...';$('ar').classList.remove('interim')}}}};
 let lf=0;(function loop(t){raf=requestAnimationFrame(loop);if(t-lf<45)return;lf=t;ana.getByteFrequencyData(d);for(let i=0;i<el.length;i++)el[i].style.transform='scaleY('+Math.max(.15,d[i+1]/255)+')'})();
 on=true;ui();hint('Listening. Speak in Egyptian Arabic, then pause.')}
function stop(){on=false;cancelAnimationFrame(raf);try{proc.disconnect();src.disconnect()}catch(e){}if(stream)stream.getTracks().forEach(t=>t.stop());if(ctx)ctx.close();[...bars.children].forEach(b=>b.style.transform='scaleY(.15)');ui();hint('Tap the microphone and speak')}
function ui(){stage.classList.toggle('on-air',on);setStatus(on?'Live':'Ready',on)}
mic.onclick=()=>on?stop():start();$('clear').onclick=()=>{$('log').innerHTML=''};$('hist').onclick=()=>{$('panel').hidden=false};$('close').onclick=()=>{$('panel').hidden=true}
