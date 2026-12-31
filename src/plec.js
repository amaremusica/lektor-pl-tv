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
