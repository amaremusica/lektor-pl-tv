/* Naturalne tłumaczenie przez domowy serwer lektora (DeepSeek). Film rusza na tłumaczeniu YouTube, a gotowe zdania zastępują je w trakcie. */
(function(root){'use strict';
var T={};
// składa listę: tam, gdzie jest lepsze tłumaczenie, bierze je, a dziury wypełnia zdaniami YouTube
T.zloz=function(yt,ds){var o=[],zak=[],i,a=-1;for(i=0;i<=ds.length;i++){var g=i<ds.length&&ds[i].r!==undefined;if(g&&a<0)a=i;if(!g&&a>=0){zak.push([ds[a].s,ds[i-1].e]);a=-1;}if(g&&ds[i].r)o.push(ds[i]);}
 yt.forEach(function(x){var m=(x.s+x.e)/2;if(!zak.some(function(z){return m>=z[0]&&m<=z[1];}))o.push(x);});return o.sort(function(p,q){return p.s-q.s;});};
// o: {tytul, zd: angielskie zdania [{s,e,t}], video, pytaj(obiekt)->Promise({status,x}), nowe([numery]), log, koniec(blad)}
T.start=function(o){var id='',mam=0,stop=false,tm,zle=0;
 function numer(){var t=o.video.currentTime,i;for(i=0;i<o.zd.length;i++)if(o.zd[i].e>=t)return i;return Math.max(0,o.zd.length-1);}
 function daj(ms){if(!stop)tm=setTimeout(krok,ms);}
 function krok(){if(id&&o.video.paused)return daj(1000);
  o.pytaj(id?{id:id,mam:mam,poz:numer()}:{tytul:o.tytul,poz:numer(),napisy:o.zd.map(function(x){return x.t;})}).then(function(r){if(stop)return;
   if(r.status===404&&id){id='';mam=0;return daj(1000);} // serwer wstał na nowo: gotową część ma na dysku
   if(r.status===409){stop=true;return o.koniec(r.x&&r.x.blad||'błąd');}
   if(r.status!==200||!r.x||!Array.isArray(r.x.nowe))throw 0;
   zle=0;id=r.x.id;mam+=r.x.nowe.length;var n=[];r.x.nowe.forEach(function(p){if(o.zd[p[0]]&&typeof p[1]==='string'){o.zd[p[0]].nowy=p[1];n.push(p[0]);}});if(n.length)o.nowe(n);
   if(r.x.blad){stop=true;return o.koniec(r.x.blad);}if(mam<r.x.wszystkich)daj(mam?2000:700);else{stop=true;o.log({tlumacz:'gotowe',zdan:o.zd.length});}
  }).catch(function(){if(stop)return;if(++zle>=(id?20:3)){stop=true;return o.koniec('');}daj(3000);});}
 krok();return function(){stop=true;clearTimeout(tm);};};
root.LektorTlumacz=T;if(typeof module!=='undefined')module.exports=T;
})(typeof window!=='undefined'?window:this);
