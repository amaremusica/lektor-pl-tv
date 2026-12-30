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
