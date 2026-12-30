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
