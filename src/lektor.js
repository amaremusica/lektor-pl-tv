/* Lektor PL – rdzeń. Czyta napisy, które odtwarzacz YouTube sam pobrał. Działa od Chromium 76. */
(function(root){'use strict';
var L={rate:15,duck:0.45,base:1,maxSpeed:1.2,loud:1,maxLag:7,slack:3,window:25,step:0.04,gap:0.15};
// czego nie czytamy: >> (zmiana mówiącego), dopiski jak [muzyka] i nuty
L.clean=function(t){return t.replace(/\[[^\]]*\]|(?:&gt;|[>»›]){2,}|[♪♫]/g,' ').replace(/^\s*[>›]\s+/,'').replace(/,(\s*,)+/g,',').replace(/[\u200b\s]+/g,' ').trim();};
// napisy YouTube (json3) -> [{s,d,t}]
L.parse=function(json){if(/^\s*</.test(json))return L.parseXml(json);return JSON.parse(json).events.filter(function(e){return e.segs;}).map(function(e){return{s:e.tStartMs/1000,d:(e.dDurationMs||0)/1000,t:L.clean(e.segs.map(function(x){return x.utf8;}).join(''))};}).filter(function(x){return x.t;});};
// ten sam format w XML (srv3), gdyby telewizor go używał
L.parseXml=function(x){var out=[],re=/<p\b([^>]*)>([\s\S]*?)<\/p>/g,m;function at(a,n){var q=new RegExp('\\b'+n+'="(\\d+)"').exec(a);return q?+q[1]/1000:0;}
 while((m=re.exec(x))){var t=m[2].replace(/<[^>]+>/g,'').replace(/&#(\d+);/g,function(_,n){return String.fromCharCode(+n);}).replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/&#(\d+);/g,function(_,n){return String.fromCharCode(+n);});t=L.clean(t);if(t)out.push({s:at(m[1],'t'),d:at(m[1],'d'),t:t});}return out;};
// jaka część tekstu została nieprzetłumaczona (0..1)
L.untranslated=function(orig,tr){var o={},a=0,b=0;orig.forEach(function(x){o[x.t]=1;});tr.forEach(function(x){b+=x.t.length;if(o[x.t]&&x.t.length>12)a+=x.t.length;});return b?a/b:1;};
// zająknięcia i dźwięki namysłu („uh”, „eee”, „to to”, „mam na myśli mam na myśli”) czytamy raz albo wcale
var NAMYSL=/(^|[^\p{L}\d-])(?:[Uu]+[hH]+[mM]*|[Uu]+m+|[Ee]e{2,}|[Yy]y{2,}|[Hh]m{2,}|[Mm]m{2,})(?![\p{L}\d-])[,…]*/gu,POWT=/(^|[^\p{L}\d-])((?:[\p{L}]+,? ){0,3}[\p{L}]+)((?:,? |, )\2)+(?![\p{L}\d-])/giu,ZOSTAW=/^(?:ha|he|hi|ho|bla|la|na|da|no)$/i;
L.czysc=function(t){var i=0,p;t=t.replace(NAMYSL,'$1').replace(/\s+/g,' ').replace(/ ([,.!?…])/g,'$1').replace(/([„“"(]) +/g,function(w,c,i,s){return i&&/[\p{L}\d]/u.test(s.charAt(i-1))?w:c;}).replace(/^[\s,]+/,'');
 do{p=t;t=t.replace(POWT,function(w,a,x){
  // „Bora Bora”, „New York New York”: nazwa, nie zająknięcie
  if(ZOSTAW.test(x)||(w.indexOf(',')<0&&w.slice(a.length).split(' ').every(function(s){return s.charAt(0)!==s.charAt(0).toLowerCase();})))return w;return a+x;});}while(t!==p&&++i<4);
 return t;};
function litery(t){return t.toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();}
// łączy urwane wiersze w całe zdania; czas początku liczony z położenia w wierszu
L.sentences=function(cues){var out=[],cur=null,all=cues.map(function(c){return c.t;}).join(' '),sparse=all.length>300&&(all.match(/[.!?…]/g)||[]).length<all.length/300;
 function push(){if(cur){cur.t=cur.t.replace(/\s+([.,!?…])/g,'$1').trim();cur.t=L.czysc(cur.t);var q=out[out.length-1];if(/[\p{L}\d]/u.test(cur.t)&&!(q&&cur.s-q.e<1.5&&litery(q.t)===litery(cur.t)))out.push(cur);}cur=null;}
 cues.forEach(function(c,i){var next=cues[i+1],d=Math.min(c.d||3,next?Math.max(0.3,next.s-c.s):c.d||3);
  if(cur&&(c.s-cur.e>1.2||(sparse&&cur.t.length>90)))push();
  if(/^[\[(♪].*[\])♪]$/.test(c.t))return;
  var parts=c.t.replace(/\s+([.!?…])/g,'$1').match(/.*?[.!?…]+(?=\s|$)|.+$/g)||[],pos=0,len=c.t.length;
  parts.forEach(function(p){var s=c.s+d*pos/len;pos+=p.length;if(!cur)cur={s:s,e:0,t:''};cur.t+=' '+p.trim();cur.e=c.s+d*Math.min(1,pos/len);
   if(/[.!?…]$/.test(p.trim())||(cur.t.length>180&&/[,;:]$/.test(p.trim()))||cur.t.length>260)push();});});
 push();return out;};
// równe tempo: najmniejsze, przy którym w ciągu najbliższych sekund spóźnienie nie przekroczy L.slack; zmienia się najwyżej o L.step na zdanie
// ustawienia ze strony telewizora: glos, nadganianie, film, lektor (procenty)
L.apply=function(u){L.base=u.glos/100;L.maxSpeed=L.base*(1+u.nadganianie/100);L.duck=u.film/100;L.loud=u.lektor/100;};
L.pace=function(ss,i,now,dur,prev){var need=L.base,sum=0;for(var k=i;k<ss.length&&(k===i||ss[k].s-now<L.window);k++){sum+=dur(ss[k].t)+L.gap;if(ss[k+1])need=Math.max(need,sum/Math.max(0.3,ss[k+1].s+L.slack-now));}
 need=Math.min(L.maxSpeed,need);return Math.max(prev-L.step,Math.min(prev+L.step,need));};
// symulacja całego filmu: ile lektor się spóźnia
L.simulate=function(ss){var end=0,lags=[],fast=0,skip=0,v=L.base,top=v;function dur(t){return t.length/L.rate;}ss.forEach(function(x,i){var st=Math.max(x.s,end),lag=st-x.s;if(lag>L.maxLag){skip++;return;}v=L.pace(ss,i,st,dur,v);top=Math.max(top,v);if(v>L.base+0.02)fast++;lags.push(lag);end=st+dur(x.t)/v+L.gap;});
 lags.sort(function(a,b){return a-b;});var q=function(p){return lags.length?+lags[Math.min(lags.length-1,Math.floor(p*lags.length))].toFixed(2):0;};return{sentences:ss.length,skipped:skip,faster:fast,top:+top.toFixed(2),lagMedian:q(.5),lag90:q(.9),lagMax:q(1)};};
// odtwarzanie: voice: prepare(tekst), state(tekst)->'ready'|'pending'|'error', duration(tekst), play(tekst,tempo,done)->{stop()}; blocked() -> true podczas reklamy, lektor wtedy milczy
L.start=function(video,ss,voice,log,blocked){var i=0,cur=null,vol=video.volume,want=null,wasBlocked=false,last=video.currentTime,timer,pace=L.base;
 function dur(t){return voice.duration(t)||t.length/L.rate;}
 function set(v){want=v;video.volume=v;}
 function find(t){for(var k=0;k<ss.length;k++)if(ss[k].s>=t-0.3)return k;return ss.length;}
 function stop(){if(cur){var c=cur;cur=null;c.h.stop();}set(vol);}
 function onVol(){if(want!==null&&Math.abs(video.volume-want)<0.005)return;vol=cur&&!cur.z&&L.duck>0.05?Math.min(1,video.volume/L.duck):video.volume;}
 function tick(){var t=video.currentTime;
  if(blocked&&blocked()){if(cur)stop();wasBlocked=true;return;}
  if(wasBlocked){wasBlocked=false;last=t;i=find(t);}
  if(Math.abs(t-last)>2){stop();i=find(t);log&&log({seek:t,next:i});}last=t;
  if(video.paused){if(cur&&!cur.z){cur.z=true;cur.h.pauza();set(vol);}return;}
  // po pauzie kończymy przerwane zdanie, zamiast zaczynać je od nowa
  if(cur&&cur.z){cur.z=false;set(vol*L.duck);cur.h.dalej();}
  for(var k=i;k<Math.min(ss.length,i+4);k++)if(ss[k].s-t<30&&(!L.decyduj||L.decyduj(ss,k,video)))voice.prepare(ss[k].t);
  if(cur||i>=ss.length||t<ss[i].s)return;
  while(i<ss.length&&t-ss[i].s>L.maxLag){log&&log({skip:i});i++;}
  if(i>=ss.length||t<ss[i].s)return;
  if(L.decyduj&&!L.decyduj(ss,i,video))return;var state=voice.state(ss[i].t);if(state==='error'){log&&log({error:i});i++;return;}if(state!=='ready')return;
  var x=ss[i],me={i:i};cur=me;var v=pace=L.pace(ss,i,t,dur,pace);i++;set(vol*L.duck);
  me.h=voice.play(x.t,v,function(){if(cur===me){cur=null;var n=ss[i];if(!n||n.s-video.currentTime>0.6)set(vol);}});
  log&&log({say:me.i,lag:+(t-x.s).toFixed(2),speed:+v.toFixed(2),dur:+dur(x.t).toFixed(1),zn:x.t.length,kto:x.p,hz:x.hz,w:x.w});}
 i=find(last);video.addEventListener('volumechange',onVol);timer=setInterval(tick,100);
 // podmiana zdań w trakcie filmu; te na najbliższe sekundy zostają, bo ich nagrania są już gotowe
 function zmien(n){var t=video.currentTime,z=[],k,a,b;for(k=i;k<ss.length&&ss[k].s<t+6;k++)z.push(ss[k]);b=z.length?z[z.length-1].e:i>0?ss[i-1].e:0;a=z.length?z[0].s:b;
  var p=n.filter(function(x){return x.s<a-0.3&&z.indexOf(x)<0;}),d=n.filter(function(x){return x.s>=b-0.3&&x.s>=a-0.3&&z.indexOf(x)<0&&p.indexOf(x)<0;});ss.length=0;p.concat(z,d).forEach(function(x){ss.push(x);});i=p.length;}
 return{zmien:zmien,refresh:function(){pace=L.base;if(cur&&!cur.z)set(vol*L.duck);},stop:function(){clearInterval(timer);stop();video.removeEventListener('volumechange',onVol);}};};
root.Lektor=L;if(typeof module!=='undefined')module.exports=L;
})(typeof window!=='undefined'?window:globalThis);
