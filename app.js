const $=id=>document.getElementById(id);
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const bars=$('bars');for(let i=0;i<28;i++)bars.appendChild(document.createElement('i'));
const mic=$('mic'),stage=document.querySelector('.stage');
let rec,on=false,queue=Promise.resolve(),voices=[],actx,analyser,raf;
function setStatus(t,a){$('status').textContent=t;$('status').classList.toggle('on',!!a)}
function loadVoices(){voices=speechSynthesis.getVoices().filter(v=>/^en/i.test(v.lang));const s=$('voice');s.innerHTML='';
 voices.forEach((v,i)=>{const o=document.createElement('option');o.value=i;o.textContent=v.name+' ('+v.lang+')';s.appendChild(o)});
 const best=voices.findIndex(v=>/natural|neural|google us|samantha|aria|jenny/i.test(v.name));if(best>=0)s.value=best}
if('speechSynthesis' in window){loadVoices();speechSynthesis.onvoiceschanged=loadVoices}
function speak(t){if(!$('speak').checked||!('speechSynthesis' in window))return;const u=new SpeechSynthesisUtterance(t);
 const v=voices[$('voice').value];if(v){u.voice=v;u.lang=v.lang}else u.lang='en-US';u.rate=1.02;speechSynthesis.speak(u)}
async function translate(text){const t0=performance.now();
 let r,j;for(let i=0;i<2;i++){r=await fetch('/api/translate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text})});j=await r.json();if(r.ok)break}
 if(!r.ok)throw new Error(j.error);return{text:j.text,ms:Math.round(performance.now()-t0)}}
function commit(ar){ar=ar.trim();if(!ar)return;
 queue=queue.then(async()=>{try{const r=await translate(ar);$('en').textContent=r.text;$('lat').textContent=r.ms+' ms';
  const li=document.createElement('li');li.innerHTML='<div class="a"></div><div class="e"></div>';li.children[0].textContent=ar;li.children[1].textContent=r.text;$('log').prepend(li);speak(r.text)}
  catch(e){$('en').textContent='Translation is unavailable right now. Try again in a moment.'}})}
// level meter
async function meter(){try{const s=await navigator.mediaDevices.getUserMedia({audio:true});actx=new (window.AudioContext||window.webkitAudioContext)();
 const src=actx.createMediaStreamSource(s);analyser=actx.createAnalyser();analyser.fftSize=64;src.connect(analyser);const d=new Uint8Array(analyser.frequencyBinCount),el=bars.children;
 (function loop(){analyser.getByteFrequencyData(d);for(let i=0;i<el.length;i++){el[i].style.height=Math.max(6,d[i%d.length]/255*56)+'px'}raf=requestAnimationFrame(loop)})();
 meter.stream=s}catch(e){}}
function stopMeter(){cancelAnimationFrame(raf);if(meter.stream)meter.stream.getTracks().forEach(t=>t.stop());if(actx)actx.close();[...bars.children].forEach(b=>b.style.height='6px')}
function start(){if(!SR){$('hint').textContent='Open this page in Chrome to use the microphone.';return}
 rec=new SR();rec.lang='ar-EG';rec.continuous=true;rec.interimResults=true;let sent=0;
 rec.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const r=e.results[i];
   if(r.isFinal){$('ar').textContent=r[0].transcript;$('ar').classList.remove('interim');commit(r[0].transcript)}else interim+=r[0].transcript}
  if(interim){$('ar').textContent=interim;$('ar').classList.add('interim')}}
 rec.onend=()=>{if(on)try{rec.start()}catch(e){}};rec.onerror=e=>{if(e.error==='not-allowed'){on=false;ui()}};
 on=true;rec.start();meter();ui()}
function stop(){on=false;try{rec.stop()}catch(e){}stopMeter();ui()}
function ui(){stage.classList.toggle('on-air',on);$('hint').textContent=on?'Listening. Speak in Egyptian Arabic.':'Tap to start';setStatus(on?'Live':'Ready',on)}
mic.onclick=()=>on?stop():start();$('clear').onclick=()=>{$('log').innerHTML=''}
