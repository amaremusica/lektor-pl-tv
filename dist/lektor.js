/* Lektor PL – rdzeń. Czyta napisy, które odtwarzacz YouTube sam pobrał. Działa od Chromium 76. */
(function(root){'use strict';
var L={rate:15,duck:0.45,maxSpeed:1.5,maxLag:6};
// napisy YouTube (json3) -> [{s,d,t}]
L.parse=function(json){if(/^\s*</.test(json))return L.parseXml(json);return JSON.parse(json).events.filter(function(e){return e.segs;}).map(function(e){return{s:e.tStartMs/1000,d:(e.dDurationMs||0)/1000,t:e.segs.map(function(x){return x.utf8;}).join('').replace(/[\u200b\s]+/g,' ').trim()};}).filter(function(x){return x.t;});};
// ten sam format w XML (srv3), gdyby telewizor go używał
L.parseXml=function(x){var out=[],re=/<p\b([^>]*)>([\s\S]*?)<\/p>/g,m;function at(a,n){var q=new RegExp('\\b'+n+'="(\\d+)"').exec(a);return q?+q[1]/1000:0;}
 while((m=re.exec(x))){var t=m[2].replace(/<[^>]+>/g,'').replace(/&#(\d+);/g,function(_,n){return String.fromCharCode(+n);}).replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/&#(\d+);/g,function(_,n){return String.fromCharCode(+n);}).replace(/[\u200b\s]+/g,' ').trim();if(t)out.push({s:at(m[1],'t'),d:at(m[1],'d'),t:t});}return out;};
// jaka część tekstu została nieprzetłumaczona (0..1)
L.untranslated=function(orig,tr){var o={},a=0,b=0;orig.forEach(function(x){o[x.t]=1;});tr.forEach(function(x){b+=x.t.length;if(o[x.t]&&x.t.length>12)a+=x.t.length;});return b?a/b:1;};
// łączy urwane wiersze w całe zdania; czas początku liczony z położenia w wierszu
L.sentences=function(cues){var out=[],cur=null,all=cues.map(function(c){return c.t;}).join(' '),sparse=all.length>300&&(all.match(/[.!?…]/g)||[]).length<all.length/300;
 function push(){if(cur){cur.t=cur.t.replace(/\s+([.,!?…])/g,'$1').trim();if(/[\p{L}\d]/u.test(cur.t))out.push(cur);}cur=null;}
 cues.forEach(function(c,i){var next=cues[i+1],d=Math.min(c.d||3,next?Math.max(0.3,next.s-c.s):c.d||3);
  if(cur&&(c.s-cur.e>1.2||(sparse&&cur.t.length>90)))push();
  if(/^[\[(♪].*[\])♪]$/.test(c.t))return;
  var parts=c.t.replace(/\s+([.!?…])/g,'$1').match(/.*?[.!?…]+(?=\s|$)|.+$/g)||[],pos=0,len=c.t.length;
  parts.forEach(function(p){var s=c.s+d*pos/len;pos+=p.length;if(!cur)cur={s:s,e:0,t:''};cur.t+=' '+p.trim();cur.e=c.s+d*Math.min(1,pos/len);
   if(/[.!?…]$/.test(p.trim())||(cur.t.length>180&&/[,;:]$/.test(p.trim()))||cur.t.length>260)push();});});
 push();return out;};
// tempo potrzebne, żeby zdążyć przed następnym zdaniem
L.speed=function(dur,now,next){var room=next?next.s-now-0.1:1e9;return room<=0?L.maxSpeed:Math.min(L.maxSpeed,Math.max(1,dur/room));};
// symulacja całego filmu: ile lektor się spóźnia
L.simulate=function(ss){var end=0,lags=[],fast=0,skip=0;ss.forEach(function(x,i){var st=Math.max(x.s,end),lag=st-x.s;if(lag>L.maxLag){skip++;return;}var d=x.t.length/L.rate,v=L.speed(d,st,ss[i+1]);if(v>1.02)fast++;lags.push(lag);end=st+d/v+0.1;});
 lags.sort(function(a,b){return a-b;});var q=function(p){return lags.length?+lags[Math.min(lags.length-1,Math.floor(p*lags.length))].toFixed(2):0;};return{sentences:ss.length,skipped:skip,faster:fast,lagMedian:q(.5),lag90:q(.9),lagMax:q(1)};};
// odtwarzanie: voice: prepare(tekst), state(tekst)->'ready'|'pending'|'error', duration(tekst), play(tekst,tempo,done)->{stop()}; blocked() -> true podczas reklamy, lektor wtedy milczy
L.start=function(video,ss,voice,log,blocked){var i=0,cur=null,vol=video.volume,want=null,wasBlocked=false,last=video.currentTime,timer;
 function set(v){want=v;video.volume=v;}
 function find(t){for(var k=0;k<ss.length;k++)if(ss[k].s>=t-0.3)return k;return ss.length;}
 function stop(){if(cur){var c=cur;cur=null;c.h.stop();}set(vol);}
 function onVol(){if(want!==null&&Math.abs(video.volume-want)<0.005)return;vol=cur?Math.min(1,video.volume/L.duck):video.volume;}
 function tick(){var t=video.currentTime;
  if(blocked&&blocked()){if(cur)stop();wasBlocked=true;return;}
  if(wasBlocked){wasBlocked=false;last=t;i=find(t);}
  if(Math.abs(t-last)>2){stop();i=find(t);log&&log({seek:t,next:i});}last=t;
  if(video.paused){if(cur){i=cur.i;stop();}return;}
  for(var k=i;k<Math.min(ss.length,i+4);k++)if(ss[k].s-t<30)voice.prepare(ss[k].t);
  if(cur||i>=ss.length||t<ss[i].s)return;
  while(i<ss.length&&t-ss[i].s>L.maxLag){log&&log({skip:i});i++;}
  if(i>=ss.length||t<ss[i].s)return;
  var state=voice.state(ss[i].t);if(state==='error'){log&&log({error:i});i++;return;}if(state!=='ready')return;
  var x=ss[i],me={i:i};cur=me;var v=L.speed(voice.duration(x.t)||x.t.length/L.rate,t,ss[i+1]);i++;set(vol*L.duck);
  me.h=voice.play(x.t,v,function(){if(cur===me){cur=null;var n=ss[i];if(!n||n.s-video.currentTime>0.6)set(vol);}});
  log&&log({say:me.i,lag:+(t-x.s).toFixed(2),speed:+v.toFixed(2)});}
 i=find(last);video.addEventListener('volumechange',onVol);timer=setInterval(tick,100);
 return{stop:function(){clearInterval(timer);stop();video.removeEventListener('volumechange',onVol);}};};
root.Lektor=L;if(typeof module!=='undefined')module.exports=L;
})(typeof window!=='undefined'?window:globalThis);
/* Głos: pobiera nagrania z programu pomocniczego na telewizorze (service.js) i odtwarza je. */
(function(root){'use strict';
root.LektorGlos=function(base,onErr){var m={},order=[];
 function drop(){while(order.length>12){var k=order.shift(),e=m[k];if(e&&e.playing){order.push(k);return;}if(e&&e.url)URL.revokeObjectURL(e.url);delete m[k];}}
 function load(t){var e=m[t]={state:'pending',at:Date.now(),tries:(m[t]&&m[t].tries||0)+1};if(order.indexOf(t)<0)order.push(t);drop();
  function bad(why){e.state=e.tries<2?'retry':'error';e.at=Date.now();onErr&&onErr(String(why));}
  fetch(base+'/glos',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({t:t})}).then(function(r){if(!r.ok)throw new Error('głos HTTP '+r.status);return r.blob();}).then(function(b){
   if(!b.size)throw new Error('pusty głos');e.url=URL.createObjectURL(b);var a=e.audio=new Audio();a.preload='auto';
   a.onloadedmetadata=function(){e.dur=isFinite(a.duration)?a.duration:0;e.state='ready';};a.onerror=function(){bad('odtwarzacz '+(a.error&&a.error.code));};a.src=e.url;}).catch(function(x){bad(x&&x.message||x);});}
 return{prepare:function(t){var e=m[t];if(!e||(e.state==='retry'&&Date.now()-e.at>1500))load(t);},
  state:function(t){var e=m[t];return e?(e.state==='retry'?'pending':e.state):'pending';},
  duration:function(t){return m[t]&&m[t].dur||0;},
  play:function(t,speed,done){var e=m[t],a=e.audio,over=false;function fin(){if(over)return;over=true;e.playing=false;a.onended=null;done();}
   e.playing=true;a.currentTime=0;a.volume=1;a.preservesPitch=true;a.playbackRate=speed;a.onended=fin;var p=a.play();if(p&&p.catch)p.catch(function(x){if(!over){onErr&&onErr('play '+x.name);fin();}});
   return{stop:function(){over=true;e.playing=false;a.onended=null;a.pause();}};}};};
})(window);
/* Połączenie z odtwarzaczem YouTube. Czyta wyłącznie napisy, które odtwarzacz sam pobrał. */
(function(){'use strict';
if(window.top!==window||!/(^|\.)youtube\.com$/.test(location.hostname)||window.__lektorPL)return;
var BASE='http://127.0.0.1:8096',KEY=405,PL={languageCode:'pl',languageName:'Polish'},L=window.Lektor,caps={},vid=null,run=null,job=0,on=localStorage.getItem('lektorPL')!=='0',lastMsg='';
var S=window.__lektorPL={status:'start',log:[]};
function send(o){S.log.push(o);if(S.log.length>200)S.log.shift();try{fetch(BASE+'/log',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(o)}).catch(function(){});}catch(e){}}
var box=null,boxT;function toast(t,long){if(t===lastMsg&&!long)return;lastMsg=t;S.status=t;send({status:t,film:vid});if(!document.body)return;if(!box){box=document.createElement('div');box.style.cssText='position:fixed;z-index:99999;right:3vw;top:3vw;padding:1vw 1.6vw;border-radius:1vw;background:rgba(0,0,0,.8);color:#fff;font:2vw sans-serif;max-width:40vw';document.body.appendChild(box);}box.textContent=t;box.style.display='block';clearTimeout(boxT);boxT=setTimeout(function(){box.style.display='none';},long?20000:4000);}
// --- napisy pobrane przez odtwarzacz
function keep(u,status,body){try{var q=new URL(u,location.href).searchParams;caps[[q.get('v'),q.get('lang'),q.get('kind')||'',q.get('tlang')||''].join('|')]={status:status,body:body||'',at:Date.now()};send({napisy:q.get('lang'),na:q.get('tlang'),status:status,bajty:(body||'').length});}catch(e){}}
function isTT(u){return String(u).indexOf('/api/timedtext')>=0;}
var xo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){if(isTT(u)){var x=this;x.addEventListener('loadend',function(){var b='';try{b=x.responseType===''||x.responseType==='text'?x.responseText:x.responseType==='json'?JSON.stringify(x.response):x.responseType==='arraybuffer'?new TextDecoder().decode(x.response):'';}catch(e){}keep(u,x.status,b);});}return xo.apply(this,arguments);};
var f0=window.fetch;if(f0)window.fetch=function(i){var u=i&&i.url||i,p=f0.apply(this,arguments);if(isTT(u))p.then(function(r){return r.clone().text().then(function(b){keep(u,r.status,b);});}).catch(function(){});return p;};
// --- pomocnicze
function wait(ms){return new Promise(function(r){setTimeout(r,ms);});}
function player(){return document.getElementById('movie_player')||document.querySelector('.html5-video-player');}
function ad(p){return p.classList.contains('ad-showing')||p.classList.contains('ad-interrupting')||(p.getAdState&&p.getAdState()===1);}
function info(t){try{return t.getLanguageInfo?t.getLanguageInfo():{};}catch(e){return{};}}
function lang(c){return String(c||'').split(/[-_.]/)[0].toLowerCase();}
function hide(v){var s=document.getElementById('lektorPL-css');if(v&&!s){s=document.createElement('style');s.id='lektorPL-css';s.textContent='.caption-window,.ytp-caption-window-container{visibility:hidden!important}';document.head.appendChild(s);}else if(!v&&s)s.remove();}
function capture(p,track,id,tl){var k=[id,track.languageCode,track.kind||'',tl||''].join('|'),t0=Date.now();var o={};for(var a in track)o[a]=track[a];delete o.translationLanguage;if(tl)o.translationLanguage=PL;p.setOption('captions','track',o);
 return new Promise(function(ok){(function look(){var c=caps[k];if(c&&(c.at>=t0||Date.now()-t0>4000))return ok(c);if(Date.now()-t0>9000)return ok(null);setTimeout(look,150);})();});}
function good(c){return c&&c.status===200&&c.body.length>50;}
function stop(){if(run){run.stop();run=null;}hide(false);}
// --- jeden film
function begin(p,video,id,my){var before={};function mine(){return my===job&&on;}
 function end(msg){try{p.setOption('captions','track',before&&before.languageCode?before:{});}catch(e){}setTimeout(function(){if(my===job)hide(false);},800);if(msg)toast(msg);}
 if(!p.getOption||!p.setOption){toast('Lektor: odtwarzacz nie udostępnia napisów');return;}
 return Promise.resolve().then(function(){
  var d=p.getVideoData&&p.getVideoData()||{};if(d.isLive){toast('Lektor: transmisja na żywo, pomijam');throw 0;}
  var at=p.getAvailableAudioTracks&&p.getAvailableAudioTracks()||[],cur=p.getAudioTrack&&p.getAudioTrack(),orig=at.filter(function(t){return /\.4$/.test(info(t).id||'');})[0];
  send({sciezki:at.map(function(t){return info(t).id;}).slice(0,40),gra:cur&&info(cur).id});
  if(orig&&lang(info(orig).id)==='pl'){toast('Lektor: film jest po polsku');throw 0;}
  if(orig&&cur&&lang(info(cur).id)==='pl'&&p.setAudioTrack){p.setAudioTrack(orig);send({przelaczam:info(orig).id});}
  S.orig=orig?lang(info(orig).id):'';if(p.loadModule)p.loadModule('captions');return wait(1500);
 }).then(function look(n){n=typeof n==='number'?n:0;if(!mine())throw 0;var tl=p.getOption('captions','tracklist')||[];if(tl.length||n>=6)return tl;return wait(1000).then(function(){return look(n+1);});
 }).then(function(tl){before=p.getOption('captions','track')||{};
  var asr=tl.filter(function(t){return t.kind==='asr';})[0],src=S.orig||(asr&&lang(asr.languageCode))||'en';
  if(src==='pl'){toast('Lektor: film jest po polsku');throw 0;}
  var pl=tl.filter(function(t){return lang(t.languageCode)==='pl'&&t.kind!=='asr';})[0],from=tl.filter(function(t){return lang(t.languageCode)===src&&t.kind!=='asr';})[0]||asr||tl[0];
  if(!from&&!pl){toast('Lektor: film nie ma napisów');throw 0;}hide(true);
  if(pl)return capture(p,pl,id,'').then(function(c){if(good(c))return L.parse(c.body);if(!from)return null;return translated(from);});
  return translated(from);
  function translated(tr){return capture(p,tr,id,'').then(function(o){var base=good(o)?L.parse(o.body):null;
   return (function again(n){if(!mine())throw 0;return capture(p,tr,id,'pl').then(function(c){if(!good(c)){send({blad:'tłumaczenie',status:c?c.status:'brak'});return n<1?wait(5000).then(function(){return capture(p,tr,id,'').then(function(){return again(n+1);});}):null;}
     var q=L.parse(c.body),left=base?L.untranslated(base,q):0;send({nieprzetlumaczone:Math.round(left*100)+'%',proba:n+1});
     if(left>0.02&&n<2)return wait(4000).then(function(){return capture(p,tr,id,'').then(function(){return again(n+1);});});
     // resztek po angielsku nie czytamy polskim głosem
     if(left>0){var set={};base.forEach(function(x){set[x.t]=1;});q=q.filter(function(x){return !(set[x.t]&&x.t.length>12);});}return q;});})(0);});}
 }).then(function(q){if(!mine())throw 0;if(!q||!q.length){end('Lektor: YouTube nie podał polskiego tekstu');return;}
  var ss=L.sentences(q);end();var g=window.LektorGlos(BASE,function(e){send({glos:e});});
  run=L.start(video,ss,g,function(o){send(o);},function(){return ad(p);});toast('Lektor: Marek ('+ss.length+' zdań)');
 }).catch(function(e){if(e!==0){send({wyjatek:String(e&&e.message||e)});end('Lektor: błąd, szczegóły w zapisie');}});}
// --- pilnowanie zmiany filmu
var ready=false,asked=0;
function check(){if(ready||Date.now()-asked<5000)return ready;asked=Date.now();fetch(BASE+'/stan').then(function(r){return r.json();}).then(function(s){ready=s.gotowy;if(!ready)toast('Lektor: otwórz na telefonie '+s.adres+' i wpisz PIN '+s.pin,true);}).catch(function(){toast('Lektor: program pomocniczy nie działa');});return ready;}
setInterval(function(){var p=player(),v=p&&p.querySelector('video')||document.querySelector('video');if(!p||!v||!p.getVideoData){return;}
 var id=(p.getVideoData()||{}).video_id;if(!id)return;if(id!==vid&&!ad(p)){job++;stop();vid=id;lastMsg='';S.started=false;}
 if(on&&!S.started&&id===vid&&!ad(p)&&!v.paused&&v.currentTime>0.2&&check()){S.started=true;begin(p,v,id,job);}},500);
document.addEventListener('keydown',function(e){if(e.keyCode!==KEY)return;e.preventDefault();e.stopPropagation();on=!on;localStorage.setItem('lektorPL',on?'1':'0');job++;stop();S.started=false;lastMsg='';toast(on?'Lektor włączony':'Lektor wyłączony');},true);
send({start:navigator.userAgent.slice(0,160)});
})();
