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
