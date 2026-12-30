/* Lektor PL – program pomocniczy działający na telewizorze (Node.js, bez zależności).
   127.0.0.1:8096 – głos dla strony YouTube.   Sieć domowa :8097 – jednorazowa konfiguracja i podgląd zapisu.
   Token Home Assistant zapisuje się tylko na telewizorze i nigdy nie jest pokazywany. */
(function(){'use strict';
var http=require('http'),https=require('https'),url=require('url'),fs=require('fs'),os=require('os'),crypto=require('crypto');
var env=(typeof process!=='undefined'&&process.env)||{},FILE=env.LEKTOR_CONFIG||'/home/owner/share/lektorPL.json',P1=+(env.LEKTOR_P1||8096),P2=+(env.LEKTOR_P2||8097);
var ORIGINS=['https://www.youtube.com','https://youtube.com'],pin=String(100000+crypto.randomBytes(4).readUInt32BE(0)%900000),wrong=0,log=[],fails=0,piperUntil=0,cfg=null;
var MAREK={engine_id:'tts.home_assistant_cloud',language:'pl-PL',options:{voice:'MarekNeural'}},PIPER={engine_id:'tts.piper',language:'pl_PL'};
try{cfg=JSON.parse(fs.readFileSync(FILE,'utf8'));}catch(e){}
function note(o){log.push(new Date().toISOString().slice(11,19)+' '+JSON.stringify(o).slice(0,400));if(log.length>300)log.shift();}
function body(q,cb){var a=[],n=0;q.on('data',function(d){n+=d.length;if(n>16384){q.destroy();return;}a.push(d);});q.on('end',function(){cb(Buffer.concat(a).toString('utf8'));});}
function ha(c,method,path,data,cb){var u=url.parse(c.url),lib=u.protocol==='https:'?https:http,done=false,b=data?JSON.stringify(data):'';function fin(e,s,buf,t){if(done)return;done=true;cb(e,s,buf,t);}
 var h={Authorization:'Bearer '+c.token};if(b){h['Content-Type']='application/json';h['Content-Length']=Buffer.byteLength(b);}
 var r=lib.request({hostname:u.hostname,port:u.port||(u.protocol==='https:'?443:80),path:path,method:method,headers:h},function(s){var a=[];s.on('data',function(d){a.push(d);});s.on('end',function(){fin(null,s.statusCode,Buffer.concat(a),s.headers['content-type']);});s.on('error',fin);});
 r.setTimeout(12000,function(){r.abort();fin(new Error('timeout'));});r.on('error',fin);r.end(b);}
function speak(v,t,cb){ha(cfg,'POST','/api/tts_get_url',{engine_id:v.engine_id,language:v.language,options:v.options||{},message:t,cache:false},function(e,s,b){if(e||s!==200)return cb(e||new Error('HA '+s));var p;try{p=JSON.parse(b.toString()).path;}catch(x){}
  if(!/^\/api\/tts_proxy\/[\w.\-]+$/.test(p||''))return cb(new Error('zła odpowiedź HA'));ha(cfg,'GET',p,null,function(e2,s2,b2,ct){if(e2||s2!==200||!b2.length)return cb(e2||new Error('nagranie '+s2));cb(null,b2,ct);});});}
// najwyżej dwa nagrania naraz
var queue=[],busy=0;function next(){if(busy>=2||!queue.length)return;var j=queue.shift();busy++;j(function(){busy--;next();});next();}
function voice(t,cb){queue.push(function(free){function out(e,b,ct){free();cb(e,b,ct);}
 function piper(){speak(PIPER,t,out);}if(Date.now()<piperUntil)return piper();
 speak(MAREK,t,function(e,b,ct){if(!e){fails=0;return out(null,b,ct);}note({marek:e.message});if(++fails>=3){piperUntil=Date.now()+30*60000;fails=0;note({glos:'Piper przez 30 minut'});}piper();});});next();}
function send(r,s,t,b,h){h=h||{};h['Content-Type']=t;h['Content-Length']=Buffer.byteLength(b);h['Cache-Control']='no-store';r.writeHead(s,h);r.end(b);}
function lan(){var n=os.networkInterfaces(),k,i;for(k in n)for(i=0;i<n[k].length;i++)if(n[k][i].family==='IPv4'&&!n[k][i].internal)return n[k][i].address;return '127.0.0.1';}
var J='application/json';
http.createServer(function(q,r){var o=q.headers.origin;if(ORIGINS.indexOf(o)<0)return send(r,403,'text/plain','');var h={'Access-Control-Allow-Origin':o,'Vary':'Origin'};
 if(q.method==='OPTIONS'){h['Access-Control-Allow-Headers']='Content-Type';h['Access-Control-Allow-Private-Network']='true';return send(r,204,'text/plain','',h);}
 if(q.method==='GET'&&q.url==='/stan')return send(r,200,J,JSON.stringify(cfg?{gotowy:true}:{gotowy:false,pin:pin,adres:'http://'+lan()+':'+P2}),h);
 if(q.method==='POST'&&q.url==='/log')return body(q,function(b){try{note(JSON.parse(b));}catch(e){}send(r,204,'text/plain','',h);});
 if(q.method==='POST'&&q.url==='/glos')return body(q,function(b){var t;try{t=String(JSON.parse(b).t).slice(0,400).trim();}catch(e){}if(!cfg||!t)return send(r,400,'text/plain','',h);
  voice(t,function(e,buf,ct){if(e){note({glosBlad:e.message});return send(r,502,'text/plain','',h);}h['Content-Type']=ct||'audio/mpeg';h['Content-Length']=buf.length;r.writeHead(200,h);r.end(buf);});});
 send(r,404,'text/plain','',h);}).listen(P1,'127.0.0.1');
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return'&#'+c.charCodeAt(0)+';';});}
function page(m){return '<!DOCTYPE html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Lektor PL</title><style>body{font:17px sans-serif;max-width:640px;margin:24px auto;padding:0 16px}input{width:100%;font:inherit;padding:10px;margin:4px 0 14px;box-sizing:border-box}button{font:inherit;padding:12px 22px}pre{white-space:pre-wrap;font-size:13px}</style><h1>Lektor PL</h1><p><b>'+esc(m||(cfg?'Połączono z Home Assistant.':'Brak połączenia z Home Assistant.'))+'</b></p><form method="post" action="/zapisz" autocomplete="off"><label>PIN z ekranu telewizora<input name="pin" inputmode="numeric" required></label><label>Adres Home Assistant<input name="url" value="http://homeassistant.local:8123" required></label><label>Token dostępu<input name="token" type="password" required></label><button>Zapisz</button></form><h2>Zapis</h2><pre>'+esc(log.slice(-120).join('\n'))+'</pre></html>';}
http.createServer(function(q,r){var a=String(q.socket.remoteAddress||'').replace('::ffff:',''),H='text/html; charset=utf-8',hd={'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",'X-Frame-Options':'DENY'};
 if(!/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a))return send(r,403,'text/plain','');
 if(q.method==='GET'&&q.url==='/')return send(r,200,H,page(),hd);
 if(q.method==='POST'&&q.url==='/zapisz')return body(q,function(b){var f=require('querystring').parse(b);
  if(wrong>=5)return send(r,429,H,page('Za dużo błędnych PIN-ów. Uruchom ponownie dodatek.'),hd);if(String(f.pin).trim()!==pin){wrong++;return send(r,403,H,page('Błędny PIN.'),hd);}
  var c={url:String(f.url||'').trim().replace(/\/+$/,''),token:String(f.token||'').trim()};if(!/^https?:\/\/[^\/\s]+$/.test(c.url)||!/^[\w.\-]+$/.test(c.token))return send(r,400,H,page('Sprawdź adres i token.'),hd);
  ha(c,'GET','/api/',null,function(e,s){if(e||s!==200)return send(r,400,H,page(e?'Nie mogę połączyć się z Home Assistant.':'Home Assistant odrzucił token.'),hd);
   try{fs.writeFileSync(FILE,JSON.stringify(c),{mode:384});}catch(x){return send(r,500,H,page('Nie udało się zapisać: '+x.message),hd);}cfg=c;wrong=0;note({konfiguracja:'zapisana'});send(r,200,H,page('Zapisano. Wróć do filmu na telewizorze.'),hd);});});
 send(r,404,'text/plain','');}).listen(P2);
})();
