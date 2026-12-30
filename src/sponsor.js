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
