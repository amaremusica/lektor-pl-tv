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
 return{refresh:function(){pace=L.base;if(cur&&!cur.z)set(vol*L.duck);},stop:function(){clearInterval(timer);stop();video.removeEventListener('volumechange',onVol);}};};
root.Lektor=L;if(typeof module!=='undefined')module.exports=L;
})(typeof window!=='undefined'?window:globalThis);
/* Głos: pobiera nagrania z programu pomocniczego na telewizorze (service.js) i odtwarza je. */
(function(root){'use strict';
var AC=root.AudioContext||root.webkitAudioContext,ac=null;
// gdzie w nagraniu zaczyna się i kończy mowa (sekundy); ciszę na brzegach pomijamy
root.LektorCisza=function(d,rate){var n=Math.max(1,Math.round(rate/100)),a=-1,b=-1;for(var i=0;i+n<=d.length;i+=n){var m=0;for(var j=i;j<i+n;j++){var x=d[j]<0?-d[j]:d[j];if(x>m)m=x;}if(m>0.01){if(a<0)a=i;b=i+n;}}
 return a<0?null:{from:Math.max(0,a/rate-0.03),to:Math.min(d.length/rate,b/rate+0.08)};};
function edges(blob,cb){if(!AC||!blob.arrayBuffer)return cb(null);var over=false;function fin(x){if(!over){over=true;cb(x);}}setTimeout(function(){fin(null);},1500);
 try{ac=ac||new AC();blob.arrayBuffer().then(function(b){return ac.decodeAudioData(b);}).then(function(x){fin(root.LektorCisza(x.getChannelData(0),x.sampleRate));}).catch(function(){fin(null);});}catch(e){fin(null);}}
root.LektorGlos=function(base,onErr){var m={},order=[];
 function drop(){while(order.length>12){var k=order.shift(),e=m[k];if(e&&e.playing){order.push(k);return;}if(e&&e.url)URL.revokeObjectURL(e.url);delete m[k];}}
 function load(t){var e=m[t]={state:'pending',at:Date.now(),tries:(m[t]&&m[t].tries||0)+1};if(order.indexOf(t)<0)order.push(t);drop();
  function bad(why){if(m[t]!==e)return;e.state=e.tries<2?'retry':'error';e.at=Date.now();onErr&&onErr(String(why));}
  fetch(base+'/glos',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(t.charAt(0)==='\u0001'?{t:t.slice(1),k:1}:{t:t})}).then(function(r){if(!r.ok)throw new Error('głos HTTP '+r.status);return r.blob();}).then(function(b){if(m[t]!==e)return;
   if(!b.size)throw new Error('pusty głos');e.url=URL.createObjectURL(b);var a=e.audio=new Audio();a.preload='auto';
   a.onloadedmetadata=function(){var full=isFinite(a.duration)?a.duration:0;edges(b,function(x){e.from=x?x.from:0;e.to=x?x.to:0;e.dur=x?x.to-x.from:full;e.state='ready';});};a.onerror=function(){bad('odtwarzacz '+(a.error&&a.error.code));};a.src=e.url;}).catch(function(x){bad(x&&x.message||x);});}
 return{reset:function(){order=order.filter(function(k){var e=m[k];if(e&&e.playing)return true;if(e&&e.url)URL.revokeObjectURL(e.url);delete m[k];return false;});},
  prepare:function(t){var e=m[t];if(!e||(e.state==='retry'&&Date.now()-e.at>1500))load(t);},
  state:function(t){var e=m[t];return e?(e.state==='retry'?'pending':e.state):'pending';},
  duration:function(t){return m[t]&&m[t].dur||0;},
  play:function(t,speed,done){var e=m[t],a=e.audio,over=false;var tm=e.to?setInterval(function(){if(a.currentTime>=e.to){a.pause();fin();}},40):0;function fin(){if(over)return;over=true;clearInterval(tm);e.playing=false;a.onended=null;done();}
   e.playing=true;a.currentTime=e.from||0;a.volume=root.Lektor?root.Lektor.loud:1;a.preservesPitch=true;a.playbackRate=speed;a.onended=fin;var stoi=false;function graj(){var p=a.play();if(p&&p.catch)p.catch(function(x){if(!over&&!stoi){onErr&&onErr('play '+x.name);fin();}});}graj();
   return{pauza:function(){stoi=true;a.pause();},dalej:function(){if(over)return;stoi=false;graj();},stop:function(){over=true;clearInterval(tm);e.playing=false;a.onended=null;a.pause();}};}};};
})(window);
/* Poprawki polskiego tekstu przed czytaniem: liczebniki (2 godziny -> dwie godziny) i formy rodzaju (zrobiłem -> zrobiłam). */
(function(root){'use strict';
function zb(s){var o={};s.split(/\s+/).forEach(function(x){o[x]=1;});return o;}
function jak(w,n){return w.charAt(0)!==w.charAt(0).toLowerCase()?n.charAt(0).toUpperCase()+n.slice(1):n;}
// --- liczebniki
var ZEN=zb('godziny minuty sekundy doby osoby rzeczy części noce kobiety dziewczyny dziewczynki siostry córki matki żony strony klasy książki firmy szkoły butelki puszki łyżki łyżeczki szklanki filiżanki porcje kromki próby metody drogi ręce nogi historie wojny grupy drużyny bramki gry płyty karty kartki mapy ściany szafy półki rolki paczki torby walizki śruby deski rury kanapki pizze kawy herbaty piwnice ulice stolice różnice granice połowy ćwiartki warstwy linie rundy walki wygrane przegrane nagrody oferty ceny liczby cyfry litery zasady reguły rady wskazówki uwagi sprawy przyczyny skutki_ kategorie kopie fotografie baterie lampy kamery anteny wtyczki gniazdka_ śrubki nakrętki kropki kreski gwiazdki planety gwiazdy rakiety wyspy rzeki góry wieże bomby kule armie bitwy dywizje rodziny pary parki_ maszyny witaminy tabletki pigułki dawki operacje krople łodzie łódki ciężarówki taksówki rowerki_ hulajnogi opony przerwy piosenki sceny role rozmowy umowy ustawy partie kary ofiary postacie postaci twarze myśli wizyty wycieczki podróże lekcje prace zmiany wady zalety cechy odmiany formy kolumny tablice zakładki strefy trasy mile stopy uncje korony złotówki kolejki szanse okazje stawki stacje kategorie małpy krowy kozy kury ryby pszczoły muchy świnie owce kaczki żaby sowy sarny kotki suczki marchewki cebule cytryny pomarańcze kostki listwy blachy płytki cegły'),
 MES=zb('dni tygodnie miesiące dolary centy_ funty kilogramy gramy kilometry metry litry centymetry milimetry mililitry procent miliony miliardy tysiące biliony razy domy samochody punkty gole telefony komputery koty psy konie ptaki stopnie kroki etapy poziomy powody sposoby przykłady rodzaje typy problemy kraje stany narody światy filmy odcinki sezony mecze sety rzędy boki końce kawałki plastry składniki produkty przedmioty obiekty projekty modele warianty kolory rozmiary pliki foldery ekrany monitory przyciski kable silniki pociągi samoloty statki okręty rowery motocykle autobusy czołgi karabiny pokoje stoły stołki łóżka_ obrazy listy zeszyty artykuły rozdziały tomy wieki kwartały semestry lata posiłki obiady ząbki zęby palce wirusy rekordy procesory rdzenie wiersze akapity warunki kierunki wnioski dodatki przypadki początki środki znaki błędy testy kursy zestawy pakiety dolce kubki talerze garnki noże widelce klucze zamki wątki cele plany pomysły zespoły kluby albumy utwory koncerty budynki mosty tunele baki_ kilowaty waty wolty ampery megabajty gigabajty terabajty piksele cale akry hektary jardy');
var ZL=/(cje|sje|zje|gie|fie|ości|ówki|eczki|liczki|ice|ury|yjki)$/,ZLN=zb('mury sznury garnitury kontury'),MIES=/^(stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|września|października|listopada|grudnia)$/;
var DOP=/(?:^|[^\p{L}])(?:od|do|z|ze|bez|około|koło|dla|u|spośród|ciągu|powyżej|poniżej|blisko|wśród|oprócz|wobec|po|o|w|we|na przestrzeni)\s+$/iu,DOPS=/(?:^|[^\p{L}])(?:od|do|bez|około|koło|dla|u|spośród|ciągu|powyżej|poniżej|blisko|wśród|oprócz)\s+$/iu;
var J=['','jeden','dwa','trzy','cztery','pięć','sześć','siedem','osiem','dziewięć','dziesięć','jedenaście','dwanaście','trzynaście','czternaście','piętnaście','szesnaście','siedemnaście','osiemnaście','dziewiętnaście'],JD=['','jeden','dwóch','trzech','czterech','pięciu','sześciu','siedmiu','ośmiu','dziewięciu','dziesięciu','jedenastu','dwunastu','trzynastu','czternastu','piętnastu','szesnastu','siedemnastu','osiemnastu','dziewiętnastu'];
var D=['','','dwadzieścia','trzydzieści','czterdzieści','pięćdziesiąt','sześćdziesiąt','siedemdziesiąt','osiemdziesiąt','dziewięćdziesiąt'],DD=['','','dwudziestu','trzydziestu','czterdziestu','pięćdziesięciu','sześćdziesięciu','siedemdziesięciu','osiemdziesięciu','dziewięćdziesięciu'],S=['','sto','dwieście','trzysta','czterysta','pięćset','sześćset','siedemset','osiemset','dziewięćset'],SD=['','stu','dwustu','trzystu','czterystu','pięciuset','sześciuset','siedmiuset','ośmiuset','dziewięciuset'];
// p: 'm' dwa, 'z' dwie, 'd' dopełniacz i miejscownik, 'c' celownik, 'n' narzędnik
function slownie(n,p){var d=p!=='m'&&p!=='z',s=n/100|0,r=n%100,o=[];if(s)o.push((d?SD:S)[s]);if(r>=20){o.push((d?DD:D)[r/10|0]);r%=10;}
 if(r)o.push(p==='z'&&r===2?'dwie':p==='c'&&r>1&&r<5?['dwóm','trzem','czterem'][r-2]:p==='n'&&r>1&&r<5?['dwoma','trzema','czterema'][r-2]:p==='n'&&r>4&&r<20&&!s&&n<20?JD[r].replace(/u$/,'oma'):(d?JD:J)[r]);return o.join(' ');}
function rodz(w){w=w.toLowerCase();return ZEN[w]||(ZL.test(w)&&!ZLN[w]&&!MES[w])?'z':MES[w]||/[^i]a$|ia$/.test(w)?'m':'';}
var PRZYM=/^\p{L}+(?:[nwtłrkgsz]|sz|cz|ż)i?e$/u;
function forma(n,przed,w1,w2){var w=w1.toLowerCase(),x=(w2||'').toLowerCase();if(MIES.test(w))return'';
 var kon=n%10===2&&n%100!==12,g;
 if(/(ach|ych|ich)$/.test(w))return/(?:^|[^\p{L}])(?:w|we|o|po|na|przy|od|do|z|ze|bez|około|dla|u|spośród|tych|moich|naszych|ciągu)\s+$/iu.test(przed)||/ach$/.test(w)||n<5?'d':'';
 if(n<20&&/(ami|ymi|imi|ćmi|dźmi|ńmi)$/.test(w))return'n';if(n<20&&/[^d]om$|^osobom$/.test(w)&&w!=='kondom')return'c';
 if(w==='dzieci')return n===2&&!DOPS.test(przed)?'dwoje':'';
 if(/ów$/.test(w)||/^(osób|ludzi|mężczyzn|godzin|minut|sekund|lat|miesięcy|tygodni|kobiet|dziewczyn|stron|książek|firm|szkół|części|rzeczy|dni|nocy|metod|prób|razy)$/.test(w)){if(/^(razy)$/.test(w))return kon?'m':'';if(DOP.test(przed)&&!/(?:^|\s)(po|o|w|we|na przestrzeni)\s+$/i.test(przed))return'd';if(/^(części|rzeczy)$/.test(w))return kon?'z':'';if(w==='dni')return kon?'m':'';return n%10>1&&n%10<5&&n<5?'d':'';}
 if(!kon)return'';g=rodz(w);if(g&&!(PRZYM.test(w)&&x&&rodz(x)&&!ZEN[w]&&!MES[w]))return g;return PRZYM.test(w)&&x?rodz(x):'';}
function liczby(t){
 t=t.replace(/(^|[^\p{L}\d.,:\/+$€£#-])(\d{1,3})(?= (\p{L}+)(?: (\p{L}+))?)/gu,function(all,a,n,w1,w2,poz){var przed=t.slice(0,poz)+a;if(/\d\s$/.test(przed)||n.charAt(0)==='0')return all;n=+n;
  if(n===1){var w=w1.toLowerCase();return a+(/^(godzina|minuta|sekunda|osoba|rzecz|kobieta|strona|książka|firma|szkoła|część|noc|łyżka|łyżeczka|szklanka)$/.test(w)?'jedna':/^(godzinę|minutę|sekundę|osobę|stronę|książkę|firmę|szkołę|łyżkę|łyżeczkę|szklankę)$/.test(w)?'jedną':/^(godziny|minuty|sekundy|osoby|strony)$/.test(w)&&DOPS.test(przed)?'jednej':'1');}
  var f=forma(n,przed,w1,w2);return a+(f==='dwoje'?f:f?slownie(n,f):String(n));});
 // to samo, gdy napisy mają zły rodzaj słowem
 return t.replace(/(^|[^\p{L}])(dwa|dwie)(?= (\p{L}+))/giu,function(all,a,d,w){w=w.toLowerCase();return a+(ZEN[w]&&/a$/i.test(d)?jak(d,'dwie'):MES[w]&&/e$/i.test(d)?jak(d,'dwa'):d);});}
// --- rodzaj żeński i męski
// rzeczowniki na -ł, -ło: „kanałem” to nie czasownik
var RZ=zb('stó sto kośció kościo dó do wó wo anio popió popio żywio zespó zespo ogó ogo szczegó szczego protokó protoko podzia udzia dzia wydzia oddzia przedzia rozdzia materia kana wa zawa nawa kryszta sygna fina orygina kapita idea memoria rytua potencja arsena genera kardyna admira trybuna libera specja sza strza wystrza postrza upa zapa kawa chora karnawa interwa peda pomys umys zmys zamys przemys wymys domys artyku tytu modu mu węz koz or os kot pos aposto diab bawo bawó szk cia dzie źród świat mas myd krzes czo ko has rzemios wios t sad skrzyd siod gard pud żąd z ciep piek c god byd kowad zwierciad straszyd wahad ża zakła mia_ styl_ kawia bó bo mó mo o wokó oko chochó chocho gó go po pó półko przyczó tyta ska ba morsza michał micha pawe paw rafa rafał personel_ detal_ trója fragmen_ kwarta urywa_ skanda_ bestsel_ wzó mate_ supe_ wesó arty_');
function rzecz(r){return RZ[r.toLowerCase()]===1;}
// rdzeń czasu przeszłego: z formy męskiej (bez -ł) na żeńską
function rdz(r){var m=/^(.*)szed$/i.exec(r);if(m){var p=m[1];if(p&&/[^aeiouyóąę]$/i.test(p)&&!/^(prz|prze)$/i.test(p))p+='e';return p+(p?'sz':r.charAt(0)==='S'?'Sz':'sz');}return r.replace(/ą$/,'ę').replace(/ó([^aeiouyóąę]*)$/,'o$1');}
var MODAL=/^(żebym|gdybym|abym|bym|jakbym|obym|bylebym|choćbym|ażebym|iżbym|będę)$/i,BYC=/^(jestem|byłam|będę|zostałam|zostanę|byłabym|zostałabym|czuję|czułam|stałam|stanę|bywam|bywałam|wydaję|pozostaję|pozostałam|poczułam|czułabym)$/i;
var KR={pewien:'pewna',gotów:'gotowa',ciekaw:'ciekawa',świadom:'świadoma',wart:'warta',zdrów:'zdrowa',pełen:'pełna',rad:'rada',sam:'sama',godzien:'godna',winien:'winna',taki:'taka'};
var NIEP=zb('przy czy gdy kiedy wtedy my wy ty trzy cztery oni nigdy jakby aby żeby niby gdyby ani poza który wszyscy tamci ci tacy inni jacy chociażby choćby dzięki mimo zanim taki_ razy dni wtorki niedzieli rzeczy strony chwili czasy lekarzy dobroci tysiące w z na do od za po o u i a że bo to tu tam te ten ta tej tym');
var ADV=/^(bardzo|naprawdę|tak|całkiem|trochę|dość|nie|już|też|zawsze|również|absolutnie|niesamowicie|strasznie|szczerze|zbyt|za|się|tym|tego|nadal|wciąż|jeszcze|teraz|dziś|dzisiaj|wtedy|po|prostu|w|pełni|totalnie|całkowicie|zupełnie|niezwykle|ogromnie|głęboko|wtedy|bardziej|najbardziej|mniej|równie|tylko|także|nieco|prawie|kompletnie|okropnie|po|raczej|chyba|oczywiście|wręcz|dosyć|zaledwie|jedynie|mega|super|dumnie|ja|więc|zarówno|coraz|znów|znowu|tu|szczególnie|niezmiernie|dwa|trzy|kilka|lata|lat|rok|zasadzie|ciebie|niej|niego|was|nich|z|o|to|pewien|sposób|ostatnio|kiedyś|aż|jednak|zatem|właśnie|po|raz|wystarczająco|wyjątkowo|autentycznie|szalenie|wielce|osobiście|może|pewnie|akurat|jedyny|sobą|mu|jej|im|mi)$/i;
function przym(w){var l=w.toLowerCase();if(KR[l])return jak(w,KR[l]);if(l==='zły')return'zła';if(NIEP[l]||l.length<4)return'';if(/(^|[^aeiouyąęó])(by|gruby|słaby)$/.test(l)&&/^(gruby|słaby|chory|szybki)$/.test(l)||/ący$|^chory$|^(naj)?szczęśliwy$/.test(l))return w.slice(0,-1)+'a';if(/(ony|any|ęty|yty|ity|uty|arty|[^aeiouy]ny|wy|ry|ły|dy|szy|czy|ty|pły|chy|py|ży)$/.test(l))return w.slice(0,-1)+'a';if(/(ki|gi)$/.test(l))return w.slice(0,-1)+'a';if(/^(nie)?(świadomy|znajomy|widomy|ruchomy)$/.test(l))return w.slice(0,-1)+'a';if(/^(głupi|trzeci)$/.test(l))return w+'a';if(/(dni|tni|śni)$/.test(l))return w+'a';return'';}
function zenskie(t){var a=t.split(/([\p{L}]+)/u),i,j,zm={};
 function slowo(k){return a[k]||'';}
 for(i=1;i<a.length;i+=2){var w=a[i],m;
  if((m=/^(\p{L}*)łem$/u.exec(w))&&m[1]&&!rzecz(m[1])){a[i]=rdz(m[1])+'łam';zm[i]=1;}
  else if((m=/^(\p{L}+)łbym$/u.exec(w))){a[i]=rdz(m[1])+'łabym';zm[i]=1;}
  else if(/^powinienem$/i.test(w)){a[i]=jak(w,'powinnam');zm[i]=1;if(/^(był)$/.test(slowo(i+2))&&a[i+1]===' ')a[i+2]='była';}
  else if(MODAL.test(w)){for(j=i+2;j<Math.min(a.length,i+14);j+=2){if(/[.;!?:,–—]/.test(a[j-1]))break;if((m=/^(\p{L}+)ł$/u.exec(a[j]))&&!rzecz(m[1])){a[j]=rdz(m[1])+'ła';zm[i]=zm[j]=1;for(var q=j+2;q<Math.min(a.length,j+14)&&a[q-1]===' ';q+=2)if(/^(i|lub|albo|oraz)$/i.test(a[q])){var r=q+2;while(r<q+8&&a[r-1]===' '&&/^(się|nie|to|go|ją|je|ich|tam|mu|jej|im|potem|też|wtedy)$/i.test(slowo(r)))r+=2;if(a[r-1]===' '&&(m=/^(\p{L}+)ł$/u.exec(slowo(r)))&&!rzecz(m[1])){a[r]=rdz(m[1])+'ła';q=r;}else break;}break;}if(/(ć|c)$/.test(a[j])&&/^będę$/i.test(w))break;}}
 }
 for(i=1;i<a.length;i+=2)if(/^sam$/i.test(a[i])){j=i+2;if(/^nie$/i.test(slowo(j)))j+=2;if(/^ja$/i.test(slowo(i-2))&&a[i-1]===' '||a[i+1]===' '&&a[j-1]===' '&&!/^się$/i.test(slowo(j))&&/^(\p{L}+ę|wiem|mam|jestem|umiem|rozumiem|uważam|pamiętam|znam|czytam|gram)$/u.test(slowo(j)))a[i]=jak(a[i],'sama');}
 var byc=-99;for(i=1;i<a.length;i+=2){if(/^(czuję|czułam|stałam|stanę|wydaję|poczułam|czułabym)$/i.test(a[i])&&!/^się$/i.test(slowo(i+2))&&!/^się$/i.test(slowo(i-2)))continue;if(BYC.test(a[i])||(zm[i]&&/^była$/.test(a[i]))||(i-byc<=8&&/^(być|zostać|czuć)$/i.test(a[i]))||/^sam$/i.test(a[i])&&(zm[i-2]&&a[i-1]===' '||zm[i+2]&&a[i+1]===' ')){
  if(/^sam$/i.test(a[i])){a[i]=jak(a[i],'sama');continue;}
  for(j=i+2;j<Math.min(a.length,i+16);j+=2){if(!/^[ ]$|^, $/.test(a[j-1])||(a[j-1]===', '&&!zm['p'+(j-2)]&&!(a[j]===a[j-2]||/^(bardzo|naprawdę|tak|zbyt)$/i.test(a[j-2]))))break;var p=/^(w|na|o|po|ten|z|ze|do|od|u)$/i.test(a[j-2])||a[j+1]===' '&&/^(raz|dzień|tydzień|miesiąc|rok|czas|wieczór|człowiek|facet|gość|kraj|świat)$/i.test(slowo(j+2))?'':przym(a[j]);if(p){a[j]=p;zm['p'+j]=1;if(/^taka$/i.test(p))continue;if(/^(i|oraz|ale|lub|albo|a|czy|jak)$/i.test(slowo(j+2))&&a[j+1]===' '){j+=2;zm['p'+j]=1;continue;}if(a[j+1]===', '){continue;}break;}if(!ADV.test(a[j]))break;}
 }else if(zm[i])byc=i;}
 return a.join('');}
var NIEL=zb('siła szkoła skała chwała pała strzała mała cała miła biała stała wspaniała zła dojrzała doskonała okazała trwała ciepła ospała skóra'),PEW={pewna:'pewien',ciekawa:'ciekaw',warta:'wart',pełna:'pełen',sama:'sam',winna:'winny',powinna:'powinien',zła:'zły',głupia:'głupi',ostatnia:'ostatni',taka:'taki'};
function mprzym(w){var l=w.toLowerCase();if(PEW[l])return jak(w,PEW[l]);if(l.length<4||/^(tylko|mama|baba|osoba|kobieta|matka|żona|córka|siostra|dziewczyna|trochę|chwila|która|jedna|każda|żadna|moja|twoja|nasza|dwa|kilka|lata|ta)$/.test(l))return'';if(/[^aeiouyąęó](ka|ga)$/.test(l))return w.slice(0,-1)+'i';return/(na|ta|wa|ra|ła|da|sza|cza|ąca|cha|pa|ża)$/.test(l)?w.slice(0,-1)+'y':'';}
function meskie(t){var a=t.split(/([\p{L}]+)/u),i,j,m,zm={};
 for(i=1;i<a.length;i+=2){var w=a[i];if(/^powinnam$/i.test(w)){a[i]=jak(w,'powinienem');zm[i]=1;if(/^była$/.test(a[i+2]||''))a[i+2]='był';}
  else if((m=/^(\p{L}*)łam$/u.exec(w))){if(!/^(|k|z|za|prze|wy|po|roz|od|na|ob|do|s|sk|ok)$/i.test(m[1])){a[i]=mes(m[1])+'łem';zm[i]=1;}}
  else if((m=/^(\p{L}+)łabym$/u.exec(w))&&!/^(nie)?s$/i.test(m[1])){a[i]=mesl(m[1])+'łbym';zm[i]=1;}
  else if(MODAL.test(w))for(j=i+2;j<Math.min(a.length,i+14);j+=2){if(/[.;!?:,–—]/.test(a[j-1]))break;if((m=/^(\p{L}+)ła$/u.exec(a[j]))&&!NIEL[a[j].toLowerCase()]){a[j]=mesl(m[1])+'ł';zm[i]=1;break;}if(/(ć|c)$/.test(a[j])&&/^będę$/i.test(w))break;}}
 for(i=1;i<a.length;i+=2){if(/^sama$/i.test(a[i])&&a[i-1]===' '&&(/^ja$/i.test(a[i-2]||'')||zm[i-2])||/^sama$/i.test(a[i])&&a[i+1]===' '&&zm[i+2]){a[i]=jak(a[i],'sam');continue;}
  if(!/^(jestem|byłem|będę|zostałem|zostanę|byłbym|bywam|czuję|czułem|poczułem|stałem)$/i.test(a[i]))continue;
  for(j=i+2;j<Math.min(a.length,i+16);j+=2){if(!/^[ ]$|^, $/.test(a[j-1])||(a[j-1]===', '&&!zm['p'+(j-2)]))break;var p=ADV.test(a[j])||/^(w|na|o|po|z|ze|do|od|u|jak|jako)$/i.test(a[j-2])?'':mprzym(a[j]);if(p){a[j]=p;zm['p'+j]=1;if(/^taki$/i.test(p))continue;if(/^(i|oraz|ale|lub|albo|a|czy)$/i.test(a[j+2]||'')&&a[j+1]===' '){j+=2;zm['p'+j]=1;continue;}if(a[j+1]===', ')continue;break;}if(!ADV.test(a[j]))break;}}
 return a.join('');}
function mesl(r){return mes(r).replace(/og$/i,'óg').replace(/(ni|w|pl|gni)os$/i,'$1ós').replace(/wioz$/i,'wióz').replace(/(pr)os$/i,'$1os');}
function mes(r){var m=/^(.*)sz$/i.exec(r);if(m)return m[1].replace(/^(w|z|od|pod|roz|ob|nad)e$/i,'$1')+(m[1]?'szed':r.charAt(0)==='S'?'Szed':'szed');return r.replace(/ę$/,'ą');}
root.LektorSlowa={liczby:liczby,zenskie:zenskie,meskie:meskie};
if(typeof module!=='undefined')module.exports=root.LektorSlowa;
})(typeof window!=='undefined'?window:this);
/* Kto mówi: kobieta czy mężczyzna. Liczone na telewizorze z dźwięku, który odtwarzacz YouTube i tak już pobrał; nic nie jest wysyłane. */
(function(root){'use strict';
var MS=root.MediaSource,SB=root.SourceBuffer,OAC=root.OfflineAudioContext||root.webkitOfflineAudioContext,W=[0.594,3.0764,0.2753,0.8723,-0.1371,-0.626,-0.0997,0.2243,-0.1225,1.9059,1.488,-3.1711,-1.3728,-8.3667,5.9411,3.3,-3.0378,-4.7182,5.4077,-2.6563,3.3947],B=0.7239,mag=[],P={wl:false,log:null,bledy:0,koszt:0,sek:0,dlaczego:''};root.LektorPlec=P;
P.mag=mag;P.dziala=function(){return !!(MS&&SB&&OAC)&&!P.dlaczego;};
if(!MS||!SB||!OAC||!SB.prototype||!SB.prototype.appendBuffer){P.dlaczego='brak MediaSource';return;}
// --- kopia dźwięku podawanego odtwarzaczowi; błąd tutaj nigdy nie zatrzyma filmu
var as0=MS.prototype.addSourceBuffer,ab0=SB.prototype.appendBuffer;
MS.prototype.addSourceBuffer=function(t){var s=as0.apply(this,arguments);try{if(/^audio\/(webm|mp4)/.test(t)){var m={ms:this,sb:s,mp4:/mp4/.test(t),opus:/opus/.test(t),init:null,reszta:null,skala:0,czek:[],kl:[]};s.__lektor=m;mag.push(m);mag=P.mag=mag.filter(function(x){return x===m||x.ms.readyState!=='closed';}).slice(-4);}}catch(e){}return s;};
SB.prototype.appendBuffer=function(d){try{var m=this.__lektor;if(m&&d)dodaj(m,new Uint8Array(d.buffer||d,d.byteOffset||0,d.byteLength),this.timestampOffset||0);}catch(e){}return ab0.apply(this,arguments);};
function sklej(a){var n=0,o,i;for(i=0;i<a.length;i++)n+=a[i].length;o=new Uint8Array(n);n=0;for(i=0;i<a.length;i++){o.set(a[i],n);n+=a[i].length;}return o;}
function be(u,p,n){var v=0;while(n--)v=v*256+u[p++];return v;}
function id4(u,p){return p+4<=u.length?be(u,p,4):0;}
function szukaj(u,x){for(var i=0;i+4<=u.length;i++)if(u[i]===(x>>>24)&&be(u,i,4)===x)return i;return -1;}
var EBML=0x1a45dfa3,KL=0x1f43b675,MOOF=0x6d6f6f66,MDAT=0x6d646174,MOOV=0x6d6f6f76,FTYP=0x66747970;
function dodaj(m,u,off){var x=id4(u,0),y=id4(u,4);
 // nowy ciąg danych (po przewinięciu): niedokończony kawałek wyrzucamy
 if(x===EBML||x===KL||y===FTYP||y===MOOF||y===0x73747970||y===0x73696478)m.reszta=null;
 u=m.reszta?sklej([m.reszta,u]):new Uint8Array(u);m.reszta=null;(m.mp4?mp4:webm)(m,u,off);}
function wpis(m,t,dane){m.czek.push({t:t,d:dane});if(m.czek.length>40)m.czek.shift();}
function webm(m,u,off){var p=0;if(id4(u,0)===EBML){p=szukaj(u,KL);if(p<0){if(u.length<65536)m.reszta=u;return;}m.init=u.slice(0,p);}
 while(p+12<u.length){if(id4(u,p)!==KL)return;var c=u[p+4],l=1;while(l<8&&!(c&(128>>(l-1))))l++;var n=c&((128>>(l-1))-1),i;for(i=1;i<l;i++)n=n*256+u[p+4+i];var h=p+4+l,end=h+n;if(n>4e6)return;if(end>u.length){break;}
  if(u[h]===0xe7){var tl=u[h+1]&127;wpis(m,be(u,h+2,tl)/1000+off,u.slice(p,end));}p=end;}
 if(p<u.length)m.reszta=u.slice(p);}
function mp4(m,u,off){var p=0,init=[],moof=null;while(p+8<=u.length){var n=be(u,p,4),x=id4(u,p+4);if(n<8||n>4e6)return;if(p+n>u.length)break;var b=u.slice(p,p+n);
  if(x===FTYP)init=[b];else if(x===MOOV){init.push(b);m.init=sklej(init);var q=szukaj(b,0x6d646864);if(q>0)m.skala=be(b,q+(b[q+4]?24:16),4);}
  else if(x===MOOF)moof=b;else if(x===MDAT&&moof){var f=szukaj(moof,0x74666474);if(f>0&&m.skala)wpis(m,(moof[f+4]?be(moof,f+8,8):be(moof,f+8,4))/m.skala+off,sklej([moof,b]));moof=null;}p+=n;}
 if(moof||p<u.length)m.reszta=moof?sklej([moof,u.slice(p)]):u.slice(p);}
// nagłówek Opus, gdy odtwarzacz podał go, zanim zaczęliśmy słuchać
var OPUS=(function(){function el(h,d){var i=[],k;for(k=0;k<h.length;k+=2)i.push(parseInt(h.substr(k,2),16));return i.concat([16|0,0,d.length>>8,d.length&255],d);}function s(t){return t.split('').map(function(c){return c.charCodeAt(0);});}
 return new Uint8Array(el('1a45dfa3',el('4286',[1]).concat(el('42f7',[1]),el('42f2',[4]),el('42f3',[8]),el('4282',s('webm')),el('4287',[4]),el('4285',[2]))).concat([0x18,0x53,0x80,0x67,1,255,255,255,255,255,255,255],el('1549a966',el('2ad7b1',[15,66,64]).concat(el('4d80',[97]),el('5741',[97]))),
 el('1654ae6b',el('ae',el('d7',[1]).concat(el('73c5',[1]),el('83',[2]),el('86',s('A_OPUS')),el('63a2',s('OpusHead').concat([1,2,56,1,128,187,0,0,0,0,0])),el('e1',el('b5',[71,59,128,0]).concat(el('9f',[2]))))))));})();
// --- pomiar: wysokość (okno 40 ms co 20 ms, 8 kHz) i barwa (24 pasma z 16 kHz), w małych porcjach
var N=512,HAN=new Float32Array(N),G=[],COS=[],i0,k0;for(i0=0;i0<N;i0++)HAN[i0]=0.5-0.5*Math.cos(6.283185*i0/N);(function(){function mel(f){return 2595*Math.log(1+f/700)/Math.LN10;}var a=mel(100),b=mel(7600),i;for(i=0;i<26;i++)G.push(700*(Math.pow(10,(a+(b-a)*i/25)/2595)-1)*N/16000);})();
for(k0=0;k0<18;k0++){COS[k0]=[];for(i0=0;i0<24;i0++)COS[k0][i0]=Math.cos(Math.PI*(k0+1)*(i0+.5)/24)/12;}
var CR=new Float32Array(N/2),CI=new Float32Array(N/2),BR=new Uint16Array(N);for(i0=0;i0<N/2;i0++){CR[i0]=Math.cos(6.283185307*i0/N);CI[i0]=-Math.sin(6.283185307*i0/N);}for(i0=0;i0<N;i0++){var r0=0;for(k0=0;k0<9;k0++)if(i0&(1<<k0))r0|=256>>k0;BR[i0]=r0;}
var RR=new Float32Array(116),RE=new Float32Array(N),IM=new Float32Array(N);
function ramka(x,y,i,t0){var M=320,A=20,C=114,e0=0,e=0,j,k,s,m=0;for(j=0;j<M;j++)e0+=x[i+j]*x[i+j];if(e0/M<1e-5)return null;for(j=0;j<M;j++)e+=x[i+A-1+j]*x[i+A-1+j];
 for(k=A-1;k<=C+1;k++){if(i+k+M>=x.length){RR[k]=0;continue;}s=0;for(j=0;j<M;j++)s+=x[i+j]*x[i+j+k];RR[k]=s/Math.sqrt(e0*e+1e-12);e+=x[i+k+M]*x[i+k+M]-x[i+k]*x[i+k];if(k>=A&&k<=C&&RR[k]>m)m=RR[k];}
 if(m<0.6)return null;for(k=A;k<=C;k++)if(RR[k]>0.88*m&&RR[k]>=RR[k-1]&&RR[k]>=RR[k+1])break;if(k>C)return null;var hz=8000/k;
 var p=2*i+64,o=new Float32Array(26),q=0;for(j=0;j<N;j++){RE[BR[j]]=((y[p+j]||0)-0.95*(y[p+j-1]||0))*HAN[j];IM[j]=0;}
 for(var L=2;L<=N;L<<=1){var H=L>>1,st=N/L;for(k=0;k<H;k++){var cr=CR[k*st],ci=CI[k*st];for(j=k;j<N;j+=L){var a=RE[j+H]*cr-IM[j+H]*ci,b=RE[j+H]*ci+IM[j+H]*cr;RE[j+H]=RE[j]-a;IM[j+H]=IM[j]-b;RE[j]+=a;IM[j]+=b;}}}
 for(var z=0;z<24;z++){var v=1e-9;for(j=Math.ceil(G[z]);j<G[z+2];j++)v+=(RE[j]*RE[j]+IM[j]*IM[j])*(j<G[z+1]?(j-G[z])/(G[z+1]-G[z]):(G[z+2]-j)/(G[z+2]-G[z+1]));o[z+2]=Math.log(v);q+=o[z+2]/24;}
 for(z=2;z<26;z++)o[z]-=q;o[0]=t0+i/8000;o[1]=Math.log(hz/150)/Math.LN2;return o;}
var FIR=[-0.0318,0,0.2818,0.5,0.2818,0,-0.0318],teraz=root.performance&&performance.now?function(){return performance.now();}:Date.now;
function licz(y,t0,cb){var n=y.length>>1,x=new Float32Array(n),i=0,f=0,o=[],ms=0;(function dalej(){var q=teraz();try{for(;i<n;i++){x[i]=FIR[0]*(y[2*i-3]||0)+FIR[2]*(y[2*i-1]||0)+.5*y[2*i]+FIR[4]*(y[2*i+1]||0)+FIR[6]*(y[2*i+3]||0);if(!(i&1023)&&teraz()-q>6){i++;break;}}
  if(i>=n)for(;f+434<n;f+=160){var r=ramka(x,y,f,t0);if(r)o.push(r);if(teraz()-q>6){f+=160;break;}}}catch(e){return cb(e);}ms+=teraz()-q;if(i>=n&&f+434>=n)return cb(null,o,ms);setTimeout(dalej,12);})();}
function dekoduj(m,c,cb){var proby=[];if(m.init)proby.push(m.init);if(m.opus)proby.push(OPUS);(function go(i,e){if(i>=proby.length)return cb(e||new Error('brak nagłówka'));var kon=false;function fin(e,b){if(kon)return;kon=true;clearTimeout(tm);if(e)go(i+1,e);else cb(null,b);}var tm=setTimeout(function(){fin(new Error('dekodowanie trwa za długo'));},8000);
  try{var p=new OAC(1,16000,16000).decodeAudioData(sklej([proby[i],c.d]).buffer,function(b){fin(null,b);},function(x){fin(x||new Error('dekodowanie'));});if(p&&p.catch)p.catch(function(x){fin(x||new Error('dekodowanie'));});}catch(x){fin(x);}})(0);}
// który strumień należy do tego filmu: ten sam czas trwania
function mojMag(v){for(var i=mag.length-1;i>=0;i--){try{if(mag[i].ms.readyState!=='closed'&&Math.abs(mag[i].ms.duration-v.duration)<1.5)return mag[i];}catch(e){}}return null;}
var zajety=false;
P.krok=function(v){if(!P.wl||zajety||!P.dziala())return;var m=mojMag(v),t=v.currentTime,k=-1,i;if(!m)return;for(i=0;i<m.czek.length;i++){var c=m.czek[i].t;if(c<t-45)continue;if(k<0||(c<t-10)-(m.czek[k].t<t-10)<0||((c<t-10)===(m.czek[k].t<t-10)&&c<m.czek[k].t))k=i;}
 if(k<0)return;var x=m.czek.splice(k,1)[0];zajety=true;dekoduj(m,x,function(e,b){if(e){zajety=false;if(++P.bledy>=3){P.dlaczego='dekodowanie: '+String(e.message||e).slice(0,80);P.log&&P.log({kto:'wyłączone',powod:P.dlaczego});}return;}
  licz(b.getChannelData(0),x.t,function(e,o,ms){zajety=false;if(e){P.bledy++;return;}P.bledy=0;P.koszt+=ms;P.sek+=b.duration;var n={a:x.t,b:x.t+b.duration,r:o};m.kl=m.kl.filter(function(q){return q.b<=n.a+.3||q.a>=n.b-.3;});m.kl.push(n);if(m.kl.length>400)m.kl.shift();
   if(m.kl.length===1||m.kl.length===6)P.log&&P.log({kto:'liczę',sekund:Math.round(P.sek),ms:Math.round(P.koszt),format:m.mp4?'mp4':'webm'});
   // telewizor nie nadąża: pomiar zajmuje ponad jedną czwartą czasu
   if(P.sek>30&&P.koszt/P.sek>250){P.dlaczego='za wolno';P.log&&P.log({kto:'wyłączone',powod:Math.round(P.koszt/P.sek)+' ms na sekundę'});}});});};
// --- decyzja dla zdania: 'K', 'M', '?' (za mało głosu) albo null (dźwięku jeszcze nie ma)
function cechy(m,x){var a=x.s-.1,b=x.e+.1,q=[],pok=0,i,j;for(i=0;i<m.kl.length;i++){var c=m.kl[i];if(c.b<=a||c.a>=b)continue;pok+=Math.min(b,c.b)-Math.max(a,c.a);for(j=0;j<c.r.length;j++)if(c.r[j][0]>=a&&c.r[j][0]<=b)q.push(c.r[j]);}
 if(pok<(b-a)*.9)return null;if(q.length<15)return{n:0};var f=q.map(function(r){return r[1];}).sort(function(p,r){return p-r;}),n=f.length,o=[f[n>>1],f[n*.15|0],f[n*.85|0]],s=[],z=B;for(j=0;j<24;j++){s[j]=0;for(i=0;i<n;i++)s[j]+=q[i][j+2]/n;}
 COS.forEach(function(d){var v=0;for(j=0;j<24;j++)v+=d[j]*s[j];o.push(v);});for(j=0;j<21;j++)z+=W[j]*o[j];return{n:n,x:o,p:z,s:x.s};}
P.kto=function(ss,k,v){var m=mojMag(v);if(!m)return null;var x=ss[k],ja,ok=[],i,j;function c(y){if(y.cm!==m){y.c=null;y.cm=m;}return y.c||(y.c=cechy(m,y));}ja=c(x);if(!ja)return null;if(!ja.n)return'?';
 for(i=0;i<ss.length&&ss[i].s<=x.s+25;i++){var y=c(ss[i]);if(y&&y.n)ok.push(y);}
 var sd=[];for(j=0;j<21;j++){var u=0,w=0;for(i=0;i<ok.length;i++)u+=ok[i].x[j]/ok.length;for(i=0;i<ok.length;i++)w+=(ok[i].x[j]-u)*(ok[i].x[j]-u)/ok.length;sd[j]=Math.sqrt(w)+(ok.length<4?.3:1e-6);}
 var a=0,b=0;ok.forEach(function(y){var d=0;for(j=0;j<21;j++)d+=Math.pow((ja.x[j]-y.x[j])/sd[j],2)*(j<3?2:1);var g=Math.exp(-d/24/.4)*Math.min(1,y.n/80)*(Math.abs(y.s-x.s)<20?2:1);a+=g*Math.max(-2.3,Math.min(3.7,y.p));b+=g;});
 // trzymamy się osoby, która mówiła przed chwilą; do głosu kobiecego potrzeba mocniejszych dowodów niż do męskiego
 var u2=0,w2=0,e,h,p=null;ok.forEach(function(y){if(y.s<x.s-60)return;var g=Math.min(1,y.n/80);u2+=g*Math.max(-2,Math.min(2,y.p));w2+=g;});
 for(j=k-1;j>=0&&x.s-ss[j].e<60;j--)if(ss[j].d){p=ss[j];break;}
 e=a/b*Math.min(1,.4+ja.n/150)+.3*(w2?u2/w2:0)-.7;if(ja.x[0]<-.32)e=-9; // poniżej 120 Hz mówi mężczyzna
 h=!p?0:x.s-p.e<3?1:.5;x.hz=Math.round(150*Math.pow(2,ja.x[0]));x.w=+e.toFixed(1);return x.d=!p?(e>0?'K':'M'):p.d==='M'?(e>h?'K':'M'):(e<-h?'M':'K');};
})(window);
/* Ostrzejsze miniatury. YouTube wysyła telewizorowi obrazki 320x180 i je powiększa. Większy (1280x720) wczytujemy obok
   i podmieniamy dopiero, gdy jest gotowy; film bez większego zostaje przy swoim. */
(function(){'use strict';
if(window.top!==window||!/(^|\.)youtube\.com$/.test(location.hostname)||window.__lektorMini)return;
var M=window.__lektorMini={ile:0,brak:0},stan={},kolejka=[],trwa=0,czeka=null;
// tylko zwykła miniatura; warianty (hqdefault_custom_2 itp.) nie mają większej wersji
var RE=/https?:\/\/i\d*\.ytimg\.com\/vi(?:_webp)?\/([\w-]{11})\/(?:hq|mq|sd)default\.(?:jpg|webp)[^"')]*/;
function duzy(id){return 'https://i.ytimg.com/vi/'+id+'/hq720.jpg';}
function adres(e){var s=e.tagName==='IMG'?e.src:e.style&&e.style.backgroundImage;return s?RE.exec(s):null;}
function podmien(e,id){var m=adres(e);if(!m||m[1]!==id)return;if(e.tagName==='IMG')e.src=duzy(id);else e.style.backgroundImage=e.style.backgroundImage.replace(m[0],duzy(id));M.ile++;}
function dalej(){while(trwa<4&&kolejka.length)wczytaj(kolejka.pop());}
function wczytaj(id){var s=stan[id],i=new Image();trwa++;function koniec(ok){if(!i)return;i.onload=i.onerror=null;i=null;clearTimeout(t);trwa--;s.ok=ok;if(!ok)M.brak++;var l=s.el;s.el=[];if(ok)l.forEach(function(e){podmien(e,id);});dalej();}
 var t=setTimeout(function(){koniec(false);},15000);i.onload=function(){koniec(i.naturalWidth>=640);};i.onerror=function(){koniec(false);};i.src=duzy(id);}
function sprawdz(e){var m=adres(e);if(!m)return;var w=e.offsetWidth,h=e.offsetHeight,id=m[1],s=stan[id];
 // małe obrazki i pionowe Shorts zostawiamy
 if(w<330||w/h<1.6||w/h>1.95)return;
 if(s&&s.ok)return podmien(e,id);if(s&&s.ok===false)return;
 if(!s){s=stan[id]={el:[]};kolejka.push(id);}if(s.el.indexOf(e)<0)s.el.push(e);dalej();}
function przejrzyj(){czeka=null;var l=document.querySelectorAll('[style*="ytimg.com/vi"],img[src*="ytimg.com/vi"]');for(var i=0;i<l.length;i++)sprawdz(l[i]);}
function start(){new MutationObserver(function(){if(!czeka)czeka=setTimeout(przejrzyj,120);}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['style','src']});przejrzyj();}
if(document.documentElement)start();else document.addEventListener('DOMContentLoaded',start);
})();
/* Pomijanie wstawek sponsorów. Miejsca oznaczają widzowie w otwartej bazie SponsorBlock (sponsor.ajay.app).
   Wysyłamy tylko 4 znaki skrótu identyfikatora filmu, a właściwy film wybieramy z odpowiedzi już tutaj. */
(function(){'use strict';
if(window.top!==window||!/(^|\.)youtube\.com$/.test(location.hostname)||window.__lektorSponsor)return;
var STAN='http://127.0.0.1:8096/stan',API='https://sponsor.ajay.app/api/skipSegments/',Q='?categories=%5B%22sponsor%22%5D&actionTypes=%5B%22skip%22%5D';
var P=window.__lektorSponsor={film:'',l:[],pominiete:0},pytam=false;
function player(){return document.getElementById('movie_player')||document.querySelector('.html5-video-player');}
function reklama(p){return p.classList.contains('ad-showing')||p.classList.contains('ad-interrupting')||(p.getAdState&&p.getAdState()===1);}
function skrot(id){return crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)).then(function(b){return Array.prototype.map.call(new Uint8Array(b).slice(0,2),function(x){return('0'+x.toString(16)).slice(-2);}).join('');});}
function pobierz(id,razy){skrot(id).then(function(s){return fetch(API+s+Q,{credentials:'omit',referrerPolicy:'no-referrer'});}).then(function(r){if(r.status===404)return[];if(!r.ok)throw new Error(r.status);return r.json();}).then(function(x){if(P.film!==id)return;
  var f=x.filter(function(i){return i.videoID===id;})[0];P.l=(f?f.segments:[]).filter(function(s){return s.category==='sponsor'&&s.actionType==='skip'&&s.votes>-2&&s.segment[1]-s.segment[0]>=3;}).map(function(s){return{a:s.segment[0],b:s.segment[1],dl:s.videoDuration||0,byl:false};});
 }).catch(function(){if(P.film===id&&razy<2)setTimeout(function(){if(P.film===id)pobierz(id,razy+1);},10000);});}
// wyłącznik ze strony ustawień sprawdzamy tuż przed pominięciem, więc działa od razu
function wolno(){return fetch(STAN).then(function(r){return r.json();}).then(function(s){return !!(s.ustawienia&&s.ustawienia.sponsor);}).catch(function(){return false;});}
function czas(s){s=Math.round(s);return Math.floor(s/60)+':'+('0'+s%60).slice(-2);}
setInterval(function(){var p=player(),v=p&&p.querySelector('video')||document.querySelector('video');if(!p||!v||!p.getVideoData)return;
 var d=p.getVideoData()||{},id=d.video_id;if(!id||reklama(p))return;
 if(id!==P.film){P.film=id;P.l=[];if(!d.isLive)pobierz(id,0);return;}
 if(pytam||v.paused||v.seeking)return;var t=v.currentTime;
 P.l.forEach(function(s){if(pytam||s.byl||t<s.a||t>s.b-1)return;
  // po przemontowaniu filmu oznaczenia już nie pasują
  if(s.dl&&isFinite(v.duration)&&Math.abs(s.dl-v.duration)>3){s.byl=true;return;}
  pytam=true;wolno().then(function(ok){pytam=false;if(!ok||P.film!==id||reklama(p)||v.currentTime<s.a||v.currentTime>s.b)return;
   // każdą wstawkę pomijamy raz: po cofnięciu można ją obejrzeć
   var ile=s.b-v.currentTime,cel=Math.min(s.b,(v.duration||s.b)-0.3);s.byl=true;if(p.seekTo)p.seekTo(cel,true);else v.currentTime=cel;P.pominiete++;
   var S=window.__lektorPL;if(S&&S.toast)S.toast('Pominięto sponsora ('+czas(ile)+')');});});
},400);
})();
/* Połączenie z odtwarzaczem YouTube. Czyta wyłącznie napisy, które odtwarzacz sam pobrał. */
(function(){'use strict';
if(window.top!==window||!/(^|\.)youtube\.com$/.test(location.hostname)||window.__lektorPL)return;
var BASE='http://127.0.0.1:8096',KEY=405,PL={languageCode:'pl',languageName:'Polish'},L=window.Lektor,caps={},vid=null,run=null,job=0,on=localStorage.getItem('lektorPL')!=='0',lastMsg='',voice=null,imie='Marek',W=window.LektorSlowa,P=window.LektorPlec,zdania=[],mowi='bez',kobieta='';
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
function stop(){if(run){run.stop();run=null;}voice=null;hide(false);}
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
  function translated(tr){return capture(p,tr,id,'').then(function(o){if(wciemno&&!good(o))return null;var base=good(o)?L.parse(o.body):null;
   return (function again(n){if(!mine())throw 0;return capture(p,tr,id,'pl').then(function(c){if(!good(c)){send({blad:'tłumaczenie',status:c?c.status:'brak'});return n<1?wait(5000).then(function(){return capture(p,tr,id,'').then(function(){return again(n+1);});}):null;}
     var q=L.parse(c.body),left=base?L.untranslated(base,q):0;send({nieprzetlumaczone:Math.round(left*100)+'%',proba:n+1});
     if(left>0.02&&n<2)return wait(4000).then(function(){return capture(p,tr,id,'').then(function(){return again(n+1);});});
     // resztek po angielsku nie czytamy polskim głosem
     if(left>0){var set={};base.forEach(function(x){set[x.t]=1;});q=q.filter(function(x){return !(set[x.t]&&x.t.length>12);});}return q;});})(0);});}
 }).then(function(q){if(!mine())throw 0;if(!q||!q.length){end('Lektor: YouTube nie podał polskiego tekstu');return;}
  var ss=L.sentences(q);if(W)ss.forEach(function(x){x.t=W.liczby(x.t);x.o=x.t;});zdania=ss;end();var g=window.LektorGlos(BASE,function(e){send({glos:e});});
  voice=g;run=L.start(video,ss,g,function(o){send(o);},function(){return ad(p);});toast('Lektor: '+imie+' ('+ss.length+' zdań)');
 }).catch(function(e){if(e!==0){send({wyjatek:String(e&&e.message||e)});end('Lektor: błąd, szczegóły w zapisie');}});}
// --- kto mówi: formy żeńskie i osobny głos dla kobiet. Znak \u0001 na początku tekstu oznacza głos kobiecy
function pisz(x){var k=x.p==='K'||x.p==='?'&&x.pg==='K',t=k?W.zenskie(x.o):x.p==='M'?W.meskie(x.o):x.o;x.t=(kobieta&&k?'\u0001':'')+t;}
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
  var a=s.ustawienia.mowi||'bez',b=s.ustawienia.kobieta||'';if(a!==mowi||b!==kobieta){mowi=a;kobieta=b;zdania.forEach(function(x){if(x.o){x.p='';x.d='';x.t=x.o;}});if(voice)voice.reset();}}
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
/* Przycisk „Lektor” w menu odtwarzacza YouTube, obok napisów. YouTube buduje to menu z danych, więc dopisujemy tam jedną pozycję. */
(function(){'use strict';
if(window.top!==window||!/(^|\.)youtube\.com$/.test(location.hostname)||window.__lektorMenu)return;window.__lektorMenu=true;
var NAPIS='Lektor',TYP='TRANSPORT_CONTROLS_BUTTON_TYPE_CAPTIONS',jp=JSON.parse,ost=0;
function dopisz(r){var t=r.transportControls.transportControlsRenderer,l=t&&t.settingActions,i;if(!l||!l.length)return;for(i=0;i<l.length;i++)if(l[i].lektorPL)return;
 for(i=0;i<l.length&&l[i].type!==TYP;i++);l.splice(i<l.length?i+1:0,0,{lektorPL:1,type:'TRANSPORT_CONTROLS_BUTTON_TYPE_LEKTOR',button:{buttonRenderer:{isDisabled:false,text:{runs:[{text:NAPIS}]},icon:{iconType:'AUDIOTRACK'},accessibilityData:{accessibilityData:{label:NAPIS}},command:{signalAction:{signal:'LEKTOR_PL'}}}}});}
JSON.parse=function(){var r=jp.apply(this,arguments);try{if(r&&r.transportControls)dopisz(r);}catch(e){}return r;};
// wciśnięcie OK (albo kliknięcie) na tym przycisku
function nasz(e){for(var n=0;e&&e.getAttribute&&n<6;n++,e=e.parentElement)if(e.getAttribute('aria-label')===NAPIS)return true;return false;}
function wcisniety(e){if(e.type==='keydown'&&e.keyCode!==13||e.repeat)return;var a=document.activeElement;if(!nasz(e.target)&&!nasz(a))return;if(Date.now()-ost<600)return;ost=Date.now();if(window.__lektorPL&&window.__lektorPL.przelacz)window.__lektorPL.przelacz();}
document.addEventListener('keydown',wcisniety,true);document.addEventListener('click',wcisniety,true);
})();
