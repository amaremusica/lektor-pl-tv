/* Lektor PL – program pomocniczy działający na telewizorze (Node.js, bez zależności).
   127.0.0.1:8096 – głos dla strony YouTube.   Sieć domowa :8097 – jednorazowa konfiguracja i podgląd zapisu.
   Token Home Assistant zapisuje się tylko na telewizorze i nigdy nie jest pokazywany. */
(function(){'use strict';
var http=require('http'),https=require('https'),url=require('url'),fs=require('fs'),os=require('os'),crypto=require('crypto');
var env=(typeof process!=='undefined'&&process.env)||{},FILE=env.LEKTOR_CONFIG||'/home/owner/share/lektorPL.json',P1=+(env.LEKTOR_P1||8096),P2=+(env.LEKTOR_P2||8097),SETF=FILE.replace(/\.json$/,'')+'-ustawienia.json';
var ORIGINS=['https://www.youtube.com','https://youtube.com'],pin=newPin(),wrong=0,log=[],fails=0,piperUntil=0,cfg=null,last='';
function newPin(){return String(100000+crypto.randomBytes(4).readUInt32BE(0)%900000);}
// ustawienia: [najmniej, najwięcej, domyślnie] w procentach
var RANGE={glos:[80,130,100],nadganianie:[0,50,20],film:[0,100,45],lektor:[30,100,100]},set={};
function clean(o){var r={},k;for(k in RANGE){var v=Math.round(+(o&&o[k]));r[k]=o&&o[k]!==undefined&&o[k]!==''&&isFinite(v)?Math.min(RANGE[k][1],Math.max(RANGE[k][0],v)):(set[k]===undefined?RANGE[k][2]:set[k]);}return r;}
set=clean();try{set=clean(JSON.parse(fs.readFileSync(SETF,'utf8')));}catch(e){}
var MAREK={engine_id:'tts.home_assistant_cloud',language:'pl-PL',options:{voice:'MarekNeural'}},PIPER={engine_id:'tts.piper',language:'pl_PL'};
try{cfg=JSON.parse(fs.readFileSync(FILE,'utf8'));}catch(e){}
function note(o){var j=JSON.stringify(o);if(j===last)return;last=j;log.push(new Date().toISOString().slice(11,19)+' '+JSON.stringify(o).slice(0,400));if(log.length>300)log.shift();}
function body(q,cb){var a=[],n=0;q.on('data',function(d){n+=d.length;if(n>16384){q.destroy();return;}a.push(d);});q.on('end',function(){cb(Buffer.concat(a).toString('utf8'));});}
function ha(c,method,path,data,cb){var u=url.parse(c.url),lib=u.protocol==='https:'?https:http,done=false,b=data?JSON.stringify(data):'';function fin(e,s,buf,t){if(done)return;done=true;cb(e,s,buf,t);}
 var h={Authorization:'Bearer '+c.token};if(b){h['Content-Type']='application/json';h['Content-Length']=Buffer.byteLength(b);}
 var r=lib.request({hostname:u.hostname,port:u.port||(u.protocol==='https:'?443:80),path:path,method:method,headers:h},function(s){var a=[];s.on('data',function(d){a.push(d);});s.on('end',function(){fin(null,s.statusCode,Buffer.concat(a),s.headers['content-type']);});s.on('error',fin);});
 r.setTimeout(12000,function(){r.abort();fin(new Error('timeout'));});r.on('error',fin);r.end(b);}
function speak(v,t,cb){ha(cfg,'POST','/api/tts_get_url',{engine_id:v.engine_id,language:v.language,options:v.options||{},message:t,cache:false},function(e,s,b){if(!e&&s===401){cfg=null;pin=newPin();wrong=0;note({token:'odrzucony przez Home Assistant'});}if(e||s!==200)return cb(e||new Error('HA '+s));var p;try{p=JSON.parse(b.toString()).path;}catch(x){}
  if(!/^\/api\/tts_proxy\/[\w.\-]+$/.test(p||''))return cb(new Error('zła odpowiedź HA'));ha(cfg,'GET',p,null,function(e2,s2,b2,ct){if(e2||s2!==200||!b2.length)return cb(e2||new Error('nagranie '+s2));cb(null,b2,ct);});});}
// najwyżej dwa nagrania naraz
var queue=[],busy=0;function next(){if(busy>=2||!queue.length)return;var j=queue.shift();busy++;j(function(){busy--;next();});next();}
function voice(t,cb){queue.push(function(free){if(!cfg){free();return cb(new Error('brak konfiguracji'));}function out(e,b,ct){free();cb(e,b,ct);}
 function piper(){speak(PIPER,t,out);}if(Date.now()<piperUntil)return piper();
 speak(MAREK,t,function(e,b,ct){if(e&&!cfg)return out(e);if(!e){fails=0;return out(null,b,ct);}note({marek:e.message});if(++fails>=3){piperUntil=Date.now()+30*60000;fails=0;note({glos:'Piper przez 30 minut'});}piper();});});next();}
function send(r,s,t,b,h){h=h||{};h['Content-Type']=t;h['Content-Length']=Buffer.byteLength(b);h['Cache-Control']='no-store';r.writeHead(s,h);r.end(b);}
function lan(){var n=os.networkInterfaces(),k,i;for(k in n)for(i=0;i<n[k].length;i++)if(n[k][i].family==='IPv4'&&!n[k][i].internal)return n[k][i].address;return '127.0.0.1';}
var J='application/json';
http.createServer(function(q,r){var o=q.headers.origin;if(ORIGINS.indexOf(o)<0)return send(r,403,'text/plain','');var h={'Access-Control-Allow-Origin':o,'Vary':'Origin'};
 if(q.method==='OPTIONS'){h['Access-Control-Allow-Headers']='Content-Type';h['Access-Control-Allow-Private-Network']='true';return send(r,204,'text/plain','',h);}
 if(q.method==='GET'&&q.url==='/stan')return send(r,200,J,JSON.stringify(cfg?{gotowy:true,ustawienia:set}:{ustawienia:set,gotowy:false,pin:pin,adres:'http://'+lan()+':'+P2}),h);
 if(q.method==='POST'&&q.url==='/log')return body(q,function(b){try{note(JSON.parse(b));}catch(e){}send(r,204,'text/plain','',h);});
 if(q.method==='POST'&&q.url==='/glos')return body(q,function(b){var t;try{t=String(JSON.parse(b).t).slice(0,400).trim();}catch(e){}if(!cfg||!t)return send(r,400,'text/plain','',h);
  voice(t,function(e,buf,ct){if(e){note({glosBlad:e.message});return send(r,502,'text/plain','',h);}h['Content-Type']=ct||'audio/mpeg';h['Content-Length']=buf.length;r.writeHead(200,h);r.end(buf);});});
 send(r,404,'text/plain','',h);}).listen(P1,'127.0.0.1');
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return'&#'+c.charCodeAt(0)+';';});}
var LABEL={glos:['Szybkość głosu','Zwykłe tempo czytania'],nadganianie:['Nadganianie filmu','O ile lektor może przyspieszyć, gdy nie nadąża. 0% oznacza stałe tempo, ale część zdań może zostać pominięta'],film:['Głośność filmu pod lektorem','Jak głośno słychać oryginał, gdy lektor mówi'],lektor:['Głośność lektora','']};
function sliders(){var h='',k;for(k in LABEL)h+='<label>'+LABEL[k][0]+' <output id="o-'+k+'">'+set[k]+'%</output><input type="range" name="'+k+'" min="'+RANGE[k][0]+'" max="'+RANGE[k][1]+'" step="5" value="'+set[k]+'"><small>'+LABEL[k][1]+'</small></label>';return h;}
var JS="var f=document.getElementById('u'),s=document.getElementById('s'),t;function save(){var b=[];[].forEach.call(f.querySelectorAll('input'),function(i){b.push(i.name+'='+i.value);});fetch('/ustawienia',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:b.join('&')}).then(function(r){s.textContent=r.ok?'Zapisano. Zmiana zadziała od następnego zdania.':'Nie udało się zapisać.';}).catch(function(){s.textContent='Telewizor nie odpowiada.';});}f.addEventListener('input',function(e){document.getElementById('o-'+e.target.name).textContent=e.target.value+'%';clearTimeout(t);t=setTimeout(save,300);});document.getElementById('r').addEventListener('click',function(){[].forEach.call(f.querySelectorAll('input'),function(i){i.value=D[i.name];document.getElementById('o-'+i.name).textContent=i.value+'%';});save();});";
function page(m,nonce,addr){var D={},k;for(k in RANGE)D[k]=RANGE[k][2];
 return '<!DOCTYPE html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Lektor PL</title><style>:root{color-scheme:light dark}body{font:17px system-ui,sans-serif;max-width:560px;margin:24px auto;padding:0 16px}label{display:block;margin:0 0 22px}output{float:right;font-weight:600}input{width:100%;font:inherit;margin:8px 0 4px;box-sizing:border-box}input:not([type=range]){padding:10px}small{opacity:.7}button{font:inherit;padding:12px 22px}#s{min-height:1.4em}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}</style><h1>Lektor PL</h1><p><b>'+esc(m||(cfg?'Połączono z Home Assistant.':'Brak połączenia z Home Assistant.'))+'</b></p>'
 +(cfg?'':'<form method="post" action="/zapisz" autocomplete="off"><label>PIN z ekranu telewizora<input name="pin" inputmode="numeric" required></label><label>Adres Home Assistant<input name="url" placeholder="http://192.168.1.10:8123" value="'+esc(addr||'')+'" required></label><label>Token dostępu<input name="token" type="password" required></label><button>Zapisz</button></form>')
 +'<h2>Ustawienia</h2><form id="u">'+sliders()+'<button type="button" id="r">Przywróć domyślne</button></form><p id="s" role="status"></p>'
 +'<details><summary>Zapis działania</summary><pre>'+esc(log.slice(-120).join('\n'))+'</pre></details>'+(cfg?'<p><small>Aby zmienić token, usuń obecny w Home Assistant. Telewizor poprosi wtedy o nowy.</small></p>':'')+'<script nonce="'+nonce+'">var D='+JSON.stringify(D)+';'+JS+'</script></html>';}
http.createServer(function(q,r){var a=String(q.socket.remoteAddress||'').replace('::ffff:',''),H='text/html; charset=utf-8',nonce=crypto.randomBytes(12).toString('hex'),hd={'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-"+nonce+"'; connect-src 'self'; form-action 'self'",'X-Frame-Options':'DENY'},host=String(q.headers.host||'');
 if(!/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a))return send(r,403,'text/plain','');
 // tylko wejście po adresie z cyframi i tylko z własnej strony
 if(!/^[\d.]+:\d+$/.test(host)||(q.method==='POST'&&q.headers.origin&&q.headers.origin!=='http://'+host))return send(r,403,'text/plain','');
 if(q.method==='GET'&&q.url==='/')return send(r,200,H,page('',nonce),hd);
 if(q.method==='POST'&&q.url==='/ustawienia')return body(q,function(b){set=clean(require('querystring').parse(b));try{fs.writeFileSync(SETF,JSON.stringify(set));}catch(x){return send(r,500,'text/plain','');}note({ustawienia:set});send(r,200,'application/json',JSON.stringify(set));});
 if(q.method==='POST'&&q.url==='/zapisz')return body(q,function(b){var f=require('querystring').parse(b);if(cfg)return send(r,403,H,page('Telewizor jest już połączony.',nonce),hd);
  if(wrong>=5)return send(r,429,H,page('Za dużo błędnych PIN-ów. Uruchom ponownie dodatek.',nonce,f.url),hd);if(String(f.pin).trim()!==pin){wrong++;return send(r,403,H,page('Błędny PIN.',nonce,f.url),hd);}
  var c={url:String(f.url||'').trim().replace(/\/+$/,''),token:String(f.token||'').trim()};if(!/^https?:\/\/[^\/\s]+$/.test(c.url)||!/^[\w.\-]+$/.test(c.token))return send(r,400,H,page('Sprawdź adres i token.',nonce,f.url),hd);
  ha(c,'GET','/api/',null,function(e,s){if(e||s!==200)return send(r,400,H,page(e?'Nie mogę połączyć się z Home Assistant. Użyj adresu z cyframi, na przykład http://192.168.1.10:8123. Telewizor zwykle nie zna nazw .local.':'Home Assistant odrzucił token.',nonce,f.url),hd);
   try{fs.writeFileSync(FILE,JSON.stringify(c),{mode:384});}catch(x){return send(r,500,H,page('Nie udało się zapisać: '+x.message,nonce,f.url),hd);}cfg=c;wrong=0;pin=newPin();note({konfiguracja:'zapisana'});send(r,200,H,page('Zapisano. Wróć do filmu na telewizorze.',nonce,f.url),hd);});});
 send(r,404,'text/plain','');}).listen(P2);
})();
