/* Połączenie z odtwarzaczem YouTube. Czyta wyłącznie napisy, które odtwarzacz sam pobrał. */
(function(){'use strict';
if(window.top!==window||!/(^|\.)youtube\.com$/.test(location.hostname)||window.__lektorPL)return;
var BASE='http://127.0.0.1:8096',KEY=405,PL={languageCode:'pl',languageName:'Polish'},L=window.Lektor,caps={},vid=null,run=null,job=0,on=localStorage.getItem('lektorPL')!=='0',lastMsg='',voice=null,imie='Marek',W=window.LektorSlowa,P=window.LektorPlec,M=window.LektorMiary,miary=true,T=window.LektorTlumacz,lepsze=true,yt=[],ds=[],stopDs=null,zdania=[],mowi='bez',kobieta='';
var S=window.__lektorPL={status:'start',log:[]};
function send(o){S.log.push(o);if(S.log.length>200)S.log.shift();try{fetch(BASE+'/log',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(o)}).catch(function(){});}catch(e){}}
var box=null,boxT;function toast(t,long){if(t===lastMsg&&!long)return;lastMsg=t;S.status=t;if(!long)send({status:t,film:vid});if(!document.body)return;if(!box){box=document.createElement('div');box.style.cssText='position:fixed;z-index:99999;right:3vw;top:3vw;padding:1vw 1.6vw;border-radius:1vw;background:rgba(0,0,0,.8);color:#fff;font:2vw sans-serif;max-width:40vw';document.body.appendChild(box);}box.textContent=t;box.style.display='block';clearTimeout(boxT);boxT=setTimeout(function(){box.style.display='none';},long?20000:4000);}
S.toast=function(t){toast(t);lastMsg='';};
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
 return new Promise(function(ok){var raz=false;(function look(){var c=caps[k];if(!c&&!raz&&Date.now()-t0>4000){raz=true;p.setOption('captions','track',o);}if(c&&(c.at>=t0||Date.now()-t0>4000))return ok(c);if(Date.now()-t0>9000)return ok(null);setTimeout(look,150);})();});}
// lista napisów; gdy odtwarzacz zwraca pustą (napisy automatyczne na telewizorze), bierzemy ją z opisu filmu
function tracks(p){var l=[];try{l=p.getOption('captions','tracklist')||[];}catch(e){}if(l.length)return l;
 try{l=p.getPlayerResponse().captions.playerCaptionsTracklistRenderer.captionTracks||[];}catch(e){l=[];}
 return l.map(function(t){return{languageCode:t.languageCode,kind:t.kind||'',vss_id:t.vssId||''};});}
// język mowy z napisów automatycznych w opisie filmu: lista odtwarzacza na telewizorze ich nie pokazuje
function mowaFilmu(p,id){try{var r=p.getPlayerResponse();if(r.videoDetails&&r.videoDetails.videoId!==id)return'';var a=r.captions.playerCaptionsTracklistRenderer.captionTracks.filter(function(t){return t.kind==='asr';}).map(function(t){return lang(t.languageCode);});
 return a.length&&a.every(function(x){return x===a[0];})?a[0]:'';}catch(e){return'';}}
function good(c){return c&&c.status===200&&c.body.length>50;}
function stop(){if(stopDs){stopDs();stopDs=null;}if(run){run.stop();run=null;}voice=null;hide(false);}
// --- jeden film
function begin(p,video,id,my){var before={},ang=null;function mine(){return my===job&&on;}
 function end(msg){try{p.setOption('captions','track',before&&before.languageCode?before:{});}catch(e){}setTimeout(function(){if(my===job)hide(false);},800);if(msg)toast(msg);}
 if(!p.getOption||!p.setOption){toast('Lektor: odtwarzacz nie udostępnia napisów');return;}
 return Promise.resolve().then(function(){
  var d=p.getVideoData&&p.getVideoData()||{};if(d.isLive){toast('Lektor: transmisja na żywo, pomijam');throw 0;}
  var at=p.getAvailableAudioTracks&&p.getAvailableAudioTracks()||[],cur=p.getAudioTrack&&p.getAudioTrack(),orig=at.filter(function(t){return /\.4$/.test(info(t).id||'');})[0];
  send({sciezki:at.map(function(t){return info(t).id;}).slice(0,40),gra:cur&&info(cur).id});
  if(orig&&lang(info(orig).id)==='pl'){toast('Lektor: film jest po polsku');throw 0;}
  if(orig&&cur&&lang(info(cur).id)==='pl'&&p.setAudioTrack){p.setAudioTrack(orig);send({przelaczam:info(orig).id});}
  S.orig=orig?lang(info(orig).id):'';S.dub=at.some(function(t){return lang(info(t).id)==='pl';});if(p.loadModule)p.loadModule('captions');return wait(1500);
 }).then(function look(n){n=typeof n==='number'?n:0;if(!mine())throw 0;var tl=tracks(p);if(tl.length||n>=6)return tl;return wait(1000).then(function(){return look(n+1);});
 }).then(function(tl){before=p.getOption('captions','track')||{};
  var dub=S.dub,auto=tl.filter(function(t){return t.kind==='asr';});
  // telewizor nic nie podał: próbujemy napisów automatycznych w ciemno
  var wciemno=!tl.length;if(wciemno){send({napisy:'brak listy, próbuję automatycznych'});auto=(dub?['pl']:[]).concat(S.orig||'en').map(function(x){return{languageCode:x,kind:'asr'};});}
  var asr=auto.filter(function(t){return lang(t.languageCode)===S.orig;})[0]||auto[0],src=S.orig||(asr&&lang(asr.languageCode))||mowaFilmu(p,id)||'en';send({mowaFilmu:src});
  if(src==='pl'){toast('Lektor: film jest po polsku');throw 0;}
  var pl=tl.filter(function(t){return lang(t.languageCode)==='pl'&&t.kind!=='asr';})[0]||auto.filter(function(t){return lang(t.languageCode)==='pl';})[0],from=tl.filter(function(t){return lang(t.languageCode)===src&&t.kind!=='asr';})[0]||asr||tl[0];
  if(!from&&!pl){toast('Lektor: film nie ma napisów');throw 0;}hide(true);send({wybrane:pl?'pl '+(pl.kind||'gotowe'):lang(from.languageCode)+' '+(from.kind||'gotowe')+' -> pl'});
  if(pl)return capture(p,pl,id,'').then(function(c){if(good(c))return L.parse(c.body);if(!from)return null;return translated(from);});
  return translated(from);
  function translated(tr){return capture(p,tr,id,'').then(function(o){if(wciemno&&!good(o))return null;var base=good(o)?L.parse(o.body):null;if(base&&src==='en'&&lang(tr.languageCode)==='en')ang=base;
   return (function again(n){if(!mine())throw 0;return capture(p,tr,id,'pl').then(function(c){if(!good(c)){send({blad:'tłumaczenie',status:c?c.status:'brak'});return n<1?wait(5000).then(function(){return capture(p,tr,id,'').then(function(){return again(n+1);});}):null;}
     var q=L.parse(c.body);var left=base?L.untranslated(base,q):0;send({nieprzetlumaczone:Math.round(left*100)+'%',proba:n+1});
     if(left>0.02&&n<2)return wait(4000).then(function(){return capture(p,tr,id,'').then(function(){return again(n+1);});});
     // resztek po angielsku nie czytamy polskim głosem
     if(left>0){var set={};base.forEach(function(x){set[x.t]=1;});q=q.filter(function(x){return !(set[x.t]&&x.t.length>12);});}return q;});})(0);});}
 }).then(function(q){if(!mine())throw 0;var lep=lepsze&&T&&ang;if(!q||!q.length){if(!lep){end('Lektor: YouTube nie podał polskiego tekstu');return;}q=[];}
  var ss=L.sentences(q);ss.forEach(function(x){x.r=x.t;});yt=ss.slice();ds=[];przygotuj(ss);zdania=ss;end();var g=window.LektorGlos(BASE,function(e){send({glos:e});});
  voice=g;run=L.start(video,ss,g,function(o){send(o);},function(){return ad(p);});toast(ss.length?'Lektor: '+imie+' ('+ss.length+' zdań)':'Lektor: czekam na tłumaczenie');
  if(lep)tlumacz(video,(p.getVideoData()||{}).title||'',L.sentences(ang),ss);
 }).catch(function(e){if(e!==0){send({wyjatek:String(e&&e.message||e)});end('Lektor: błąd, szczegóły w zapisie');}});}
// tekst do czytania: nasze miary (gdy włączone), potem liczebniki
function przygotuj(ss){var a=ss.map(function(x){return x.r||'';}),c=miary&&M?M.cechy(yt.concat(ds).map(function(x){return x.r||'';})):null;if(c)a=a.map(function(t){try{return M.przelicz(t,c);}catch(e){return t;}});ss.forEach(function(x,i){x.o=W?W.liczby(a[i]):a[i];x.t=W?W.wymowa(x.o):x.o;x.p='';x.d='';});}
// lepsze tłumaczenie z domowego serwera; przy każdym kłopocie zostaje tekst YouTube
function tlumacz(video,tytul,zd,ss){var raz=false,r=run;ds=zd;zd.forEach(function(x){x.r=undefined;});
 stopDs=T.start({tytul:tytul,zd:zd,video:video,log:send,pytaj:function(o){return fetch(BASE+'/tlumacz',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(o)}).then(function(a){return a.text().then(function(b){var x=null;try{x=JSON.parse(b);}catch(e){}return{status:a.status,x:x};});});},
  nowe:function(n){if(run!==r)return;var t=video.currentTime,z=[];n.forEach(function(k){var x=zd[k];if(x.r!==undefined&&x.s<t+6&&x.e>t-10)return;x.r=L.czysc(x.nowy.replace(/(^|\n)\s*[-–—]\s*/g,'$1').replace(/\s+/g,' ').trim());z.push(x);});przygotuj(z);r.zmien(T.zloz(yt,zd));if(!raz){raz=true;send({tlumacz:'pierwsze zdania',film:Math.round(t)});toast('Lektor: '+imie+', naturalne tłumaczenie');}},
  koniec:function(b){send({tlumacz:'przerwane',powod:b||'serwer nie odpowiada'});if(b||!ss.length)toast(ss.length?'Lektor: czytam tłumaczenie YouTube ('+b+')':'Lektor: nie ma polskiego tekstu');}});}
// --- kto mówi: formy żeńskie i osobny głos dla kobiet. Znak \u0001 na początku tekstu oznacza głos kobiecy
function pisz(x){var k=x.p==='K'||x.p==='?'&&x.pg==='K',t=k?W.zenskie(x.o):x.p==='M'?W.meskie(x.o):x.o;x.t=(kobieta&&k?'\u0001':'')+W.wymowa(t);}
L.decyduj=!W?null:function(ss,k,v){var x=ss[k];if(x.p)return true;var r=mowi==='kobieta'?'K':mowi==='mezczyzna'?'M':'?';
 if(mowi==='auto'&&P&&P.dziala()){try{r=P.kto(ss,k,v);}catch(e){r='?';}if(!r){if(x.s-v.currentTime>8)return false;r='?';}}
 // gdy głosu jest za mało, zdanie dostaje głos i formy zdania tuż przed nim
 var y=ss[k-1];x.pg=r==='?'&&y&&x.s-y.e<2?y.p==='?'?y.pg:y.p:r;x.p=r;pisz(x);return true;};
S.kto=function(){return zdania.map(function(x){return{s:x.s,e:x.e,p:x.p||'',t:x.t};});};
setInterval(function(){if(!P)return;P.wl=!!run&&on&&mowi==='auto';if(!P.wl)return;var p=player(),v=p&&p.querySelector('video')||document.querySelector('video');if(v&&!ad(p))P.krok(v);},250);
// --- włącznik: żółty przycisk, menu odtwarzacza i zakładka na telefonie zmieniają ten sam stan
var zmiana=0;
function ustaw(w){on=w;try{localStorage.setItem('lektorPL',on?'1':'0');}catch(e){}job++;stop();S.started=false;lastMsg='';toast(on?'Lektor włączony':'Lektor wyłączony');}
S.przelacz=function(){ustaw(!on);zmiana=Date.now()+8000;fetch(BASE+'/wlacz',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({w:on?1:0})}).then(function(){zmiana=Date.now()+1500;}).catch(function(){});};
// --- pilnowanie zmiany filmu
var ready=false,asked=0,setKey='',mowa='';
function take(s){ready=s.gotowy;var c=s.ustawienia&&s.ustawienia.czyta;if(c!==undefined&&Date.now()>zmiana&&!!c!==on)ustaw(!!c);var k=JSON.stringify(s.ustawienia||0);if(s.ustawienia&&k!==setKey){setKey=k;L.apply(s.ustawienia);if(run)run.refresh();
  var a=s.ustawienia.mowi||'bez',b=s.ustawienia.kobieta||'';var m=s.ustawienia.miary!==0;lepsze=s.ustawienia.lepsze!==0;if(a!==mowi||b!==kobieta||m!==miary){if(m!==miary){miary=m;przygotuj(yt.concat(ds));}mowi=a;kobieta=b;yt.concat(ds).forEach(function(x){if(x.o){x.p='';x.d='';x.t=x.o;}});if(voice)voice.reset();}}
 // nowy głos: nagrania pobrane na zapas starym głosem wyrzucamy
 var w=s.ustawienia&&s.ustawienia.mowa;if(w&&w!==mowa){if(mowa&&voice){voice.reset();toast('Lektor: '+s.imie);}mowa=w;}imie=s.imie||imie;}
function check(){if(ready||Date.now()-asked<5000)return ready;asked=Date.now();fetch(BASE+'/stan').then(function(r){return r.json();}).then(function(s){take(s);if(!ready)toast('Lektor: otwórz na telefonie '+s.adres+' i wpisz PIN '+s.pin,true);}).catch(function(){toast('Lektor: program pomocniczy nie działa');});return ready;}
setInterval(function(){var p=player(),v=p&&p.querySelector('video')||document.querySelector('video');if(!p||!v||!p.getVideoData){return;}
 var id=(p.getVideoData()||{}).video_id;if(!id)return;if(id!==vid&&!ad(p)){job++;stop();vid=id;lastMsg='';S.started=false;}
 if(on&&!S.started&&id===vid&&!ad(p)&&!v.paused&&v.currentTime>0.2&&check()){S.started=true;begin(p,v,id,job);}},500);
// zmiany ze strony ustawień działają od razu, także w trakcie filmu
setInterval(function(){fetch(BASE+'/stan').then(function(r){return r.json();}).then(function(s){take(s);if(!ready){job++;stop();S.started=false;}}).catch(function(){});},3000);
document.addEventListener('keydown',function(e){if(e.keyCode!==KEY)return;e.preventDefault();e.stopPropagation();S.przelacz();},true);
if(P)P.log=send;
send({start:navigator.userAgent.slice(0,160)});
})();
