/* Núcleo do protótipo: estado, tokens v2, ícones, componentes e roteador. */
(function(){
const LS={get(k,d){try{const v=localStorage.getItem('ht.'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('ht.'+k,JSON.stringify(v))}catch(e){}}};

/* ---------- cor ---------- */
function rgb(h){h=h.replace('#','');return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16))}
function hex(a){return '#'+a.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('')}
function lum(h){return rgb(h).map(c=>{c/=255;return c<=.03928?c/12.92:((c+.055)/1.055)**2.4}).reduce((s,c,i)=>s+c*[.2126,.7152,.0722][i],0)}
function contrast(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function mix(a,b,t){const A=rgb(a),B=rgb(b);return hex(A.map((v,i)=>v+(B[i]-v)*t))}
function hue(h){const [r,g,b]=rgb(h).map(v=>v/255);const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(!d)return 0;let x=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return (x*60+360)%360}
function onColor(bg){return contrast(bg,'#FFFFFF')>=contrast(bg,'#0B0F14')?'#FFFFFF':'#0B0F14'}
function alpha(h,a){const [r,g,b]=rgb(h);return `rgba(${r},${g},${b},${a})`}
/* Garante contraste mínimo do destaque contra o fundo, clareando/escurecendo em passos. */
function ensure(h,bg,min){let c=h,t=0;const toward=lum(bg)<.2?'#FFFFFF':'#000000';while(contrast(c,bg)<min&&t<1){t+=.06;c=mix(h,toward,t)}return c}

const PRESETS=[
 {id:'hydro_cobalt',name:'Hydro Cobalt',light:'#2F5BEA',dark:'#7C9BFF'},
 {id:'pulse_emerald',name:'Pulse Emerald',light:'#0E7F5A',dark:'#43D19E'},
 {id:'kinetic_amber',name:'Kinetic Amber',light:'#C2410C',dark:'#FF8A4C'},
 {id:'violet_flow',name:'Violet Flow',light:'#6D3FD8',dark:'#A88BFF'},
 {id:'high_contrast',name:'Alto Contraste Pro',light:'#0033A0',dark:'#FFD60A',hc:true}
];
const PHASES={prep:'#D97706',work:'#059669',rest:'#0284C7',transition:'#7C3AED',done:'#0D9488'};

function tokens(scheme,accentId,custom,phase){
  const p=PRESETS.find(x=>x.id===accentId)||PRESETS[0];const d=scheme==='dark';const hc=!!p.hc;
  const T=d?{canvas:hc?'#000000':'#0B0F14',surface:hc?'#0E1116':'#151A21',sunken:'#1C222B',line:hc?'#3A4452':'#252C36',text:'#EEF1F5',text2:hc?'#C9D1DB':'#A2ACB9',text3:'#7D8896',
    water:'#2CC6E8',workout:'#3DD39A',success:'#3DD39A',warning:'#F5B342',danger:'#FF6B6B'}
   :{canvas:hc?'#FFFFFF':'#F6F7F9',surface:'#FFFFFF',sunken:'#EDEFF3',line:hc?'#9AA3AF':'#E3E6EB',text:'#101722',text2:hc?'#2B3542':'#556070',text3:'#6B7684',
    water:'#0E7C9A',workout:'#0E8A5F',success:'#0E8A5F',warning:'#B26A00',danger:'#C92A2A'};
  let a=custom||(d?p.dark:p.light);const raw=a;a=ensure(a,T.canvas,3);
  T.accent=a;T.onAccent=onColor(a);T.accentSoft=alpha(a,d?.18:.10);T.accentAdjusted=a.toLowerCase()!==raw.toLowerCase();
  T.waterSoft=alpha(T.water,d?.20:.12);T.workoutSoft=alpha(T.workout,d?.20:.12);T.dangerSoft=alpha(T.danger,.12);
  T.ratio=contrast(a,T.onAccent).toFixed(1);T.ratioBg=contrast(a,T.canvas).toFixed(1);
  T.phase=Object.assign({},PHASES,phase||{});
  const hd=(x,y)=>{const d=Math.abs(hue(x)-hue(y));return Math.min(d,360-d)};
  T.accentNear=hd(a,T.water)<22?'Água':hd(a,T.workout)<22?'Treino':null;
  return T;
}

/* ---------- ícones (traço 2, 24px) ---------- */
const P={
 droplet:'<path d="M12 2.7c3 3.6 6.5 7.6 6.5 11.3a6.5 6.5 0 0 1-13 0C5.5 10.3 9 6.3 12 2.7z"/>',
 play:'<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
 pause:'<rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/>',
 back:'<path d="M18 5v14L8 12zM6 5v14"/>',fwd:'<path d="M6 5v14l10-7zM18 5v14"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',
 lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
 unlock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
 flame:'<path d="M12 3c1 3 4 4.5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z"/>',
 home:'<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',timer:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>',
 cal:'<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
 sliders:'<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
 star:'<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
 right:'<path d="M9 5l7 7-7 7"/>',left:'<path d="M15 5l-7 7 7 7"/>',down:'<path d="M5 9l7 7 7-7"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',
 more:'<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
 search:'<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
 belloff:'<path d="M6 16V11c0-1 .2-1.9.6-2.7M9 5.6A6 6 0 0 1 18 11v4M4.5 18H18M10 20.5a2 2 0 0 0 4 0M3 3l18 18"/>',
 moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
 rotate:'<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5M4 4v4.5h4.5"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
 grip:'<circle cx="9" cy="6" r="1.3" fill="currentColor"/><circle cx="15" cy="6" r="1.3" fill="currentColor"/><circle cx="9" cy="12" r="1.3" fill="currentColor"/><circle cx="15" cy="12" r="1.3" fill="currentColor"/><circle cx="9" cy="18" r="1.3" fill="currentColor"/><circle cx="15" cy="18" r="1.3" fill="currentColor"/>',
 edit:'<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',share:'<path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6"/>',
 glass:'<path d="M6 3h12l-1.5 17h-9zM7 8h10"/>',cup:'<path d="M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 4h-2M8 3v2M11 3v2"/>',
 bottle:'<path d="M10 2h4v3l2 3v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8l2-3zM8 12h8"/>',sport:'<path d="M9 2h6M10 2v3M8 5h8l1 4v11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9zM7 11h10"/>',
 jug:'<path d="M7 4h8l1 3v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7zM16 9h1.5a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H16"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',alert:'<path d="M12 3l9.5 17h-19zM12 10v4M12 17v.5"/>',
 bolt:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',hourglass:'<path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 palette:'<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.6-1 1.2-1.9-.5-1 .1-2.1 1.3-2.1H17a4 4 0 0 0 4-4c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10.5" cy="7" r="1.2" fill="currentColor"/><circle cx="15.5" cy="7.5" r="1.2" fill="currentColor"/>',
 db:'<ellipse cx="12" cy="5.5" rx="7.5" ry="2.5"/><path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5"/>',
 volume:'<path d="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7"/>',
 cloud:'<path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.2 9.1 4.5 4.5 0 0 0 7 18z"/>',
 rain:'<path d="M7 15h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.2 6.1 4.5 4.5 0 0 0 7 15zM8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',
 cloudsun:'<path d="M10 3v1.5M4.2 5.2l1 1M2.5 11H4M15.8 5.2l-1 1"/><path d="M7 11a4 4 0 0 1 7.3-2.2"/><path d="M9 20h8a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8 13.1 3.5 3.5 0 0 0 9 20z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
 vibrate:'<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4 8v8M20 8v8"/>',square:'<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>'
};
function I(n,s,extra){return `<svg width="${s||20}" height="${s||20}" viewBox="0 0 24 24" ${extra&&extra.includes('fill=')?'':'fill="none"'} stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra||''}>${P[n]||''}</svg>`}

/* ---------- dados demonstrativos (marcados como exemplo) ---------- */
const today=new Date(2026,10,25);
const D={
 name:'Marina',
 goalBase:2600,bonus:400,
 containers:[{id:'c1',name:'Copo',ml:250,icon:'glass'},{id:'c2',name:'Caneca',ml:300,icon:'cup'},{id:'c3',name:'Garrafa',ml:500,icon:'bottle'},{id:'c4',name:'Squeeze',ml:750,icon:'sport',workout:true},{id:'c5',name:'Jarra',ml:1000,icon:'jug'}],
 logs:[{id:'l1',t:'07:40',ml:300,bev:'Café',f:.9},{id:'l2',t:'09:15',ml:500,bev:'Água',f:1},{id:'l3',t:'11:30',ml:250,bev:'Água',f:1},{id:'l4',t:'13:05',ml:500,bev:'Água',f:1}],
 workouts:[
  {id:'w1',name:'Tabata Clássico',cat:'Tabata',fav:true,blocks:[{name:'Tabata',mode:'INTERVAL',prep:10,work:20,rest:10,sets:8,cycles:1,cycleRest:0,blockRest:0}]},
  {id:'w2',name:'Full Body 45',cat:'Funcional',fav:true,blocks:[
    {name:'Aquecimento',mode:'CONTINUOUS',prep:10,work:300,rest:0,sets:1,cycles:1,cycleRest:0,blockRest:30},
    {name:'Circuito A',mode:'CIRCUIT',prep:5,work:40,rest:20,sets:4,cycles:3,cycleRest:60,blockRest:60,ex:['Agachamento','Flexão','Remada','Prancha']},
    {name:'Finalizador',mode:'INTERVAL',prep:5,work:30,rest:15,sets:6,cycles:1,cycleRest:0,blockRest:0}]},
  {id:'w3',name:'Corrida intervalada',cat:'Corrida',fav:false,blocks:[{name:'Tiros',mode:'INTERVAL',prep:10,work:60,rest:90,sets:6,cycles:1,cycleRest:0,blockRest:0}]},
  {id:'w4',name:'Mobilidade matinal',cat:'Alongamento',fav:false,blocks:[{name:'Fluxo',mode:'CONTINUOUS',prep:5,work:600,rest:0,sets:1,cycles:1,cycleRest:0,blockRest:0}]}
 ],
 week:[{d:'S',s:'done'},{d:'T',s:'none'},{d:'Q',s:'done'},{d:'Q',s:'today'},{d:'S',s:'none'},{d:'S',s:'rest'},{d:'D',s:'none'}],
 weekTarget:4,
 recents:[{mode:'EMOM',label:'EMOM',cfg:'12 × 1:00',prep:10,work:60,rest:0,sets:12},{mode:'TABATA',label:'Tabata',cfg:'8 × 0:20 / 0:10',prep:10,work:20,rest:10,sets:8}],
 streakWater:6,streakWorkout:3,
 nextReminder:'14:30'
};
function blockDur(b){if(b.mode==='CONTINUOUS')return b.prep+b.work;const per=b.sets*b.work+(b.sets-1)*b.rest;return b.prep+b.cycles*per+(b.cycles-1)*b.cycleRest}
function wDur(w){return w.blocks.reduce((s,b,i)=>s+blockDur(b)+(i<w.blocks.length-1?b.blockRest:0),0)}
function mmss(s){s=Math.max(0,Math.round(s));const m=Math.floor(s/60),r=s%60;return m+':'+String(r).padStart(2,'0')}
function human(s){const m=Math.round(s/60);return m<60?m+' min':Math.floor(m/60)+' h '+(m%60)+' min'}
function L(ml){ml=Math.round(ml);return ml>=1000?(ml/1000).toLocaleString('pt-BR',{maximumFractionDigits:2})+' L':ml+' ml'}

/* ---------- estado ---------- */
const S={
 view:LS.get('view','proto'),scheme:LS.get('scheme','light'),accent:LS.get('accent','hydro_cobalt'),custom:null,
 mode:'new',route:{name:'today'},stack:[],sheet:null,snack:null,
 states:{orphan:false,goalMet:false,empty:false,restDay:false,remindersOff:false},
 bev:true,hcFilter:'all',search:'',editorOpen:1,histDay:18,histTab:'cal',period:'7d',sSearch:'',
 player:null,ticking:null,speed:1,
 set:{voice:true,vibration:true,awake:true,theme:'Sistema',volume:'ml',weight:'kg',sound:'Apito Esportivo',music:'Reduzir música',reminders:true,strategy:'Inteligente',interval:60,stopMet:true,quietWorkout:true,countdown:3,blockEnd:'Automático',goalType:'Treinos por semana',goalTarget:4,criteria:'80% do treino',postWorkout:'Perguntar no resumo',lang:'Automático (Português)',firstDay:'Segunda',ttsRate:1.0,goalMode:'auto',manualGoal:2600,times:['08:00','12:00','16:00','20:00']},
 phaseCustom:{}
};
window.S=S;window.D=D;
window.K={I,L,mmss,human,wDur,blockDur,tokens,PRESETS,PHASES,contrast,onColor,alpha,mix,LS,today};

function T(){return tokens(S.scheme,S.accent,S.custom,S.phaseCustom)}
window.T=T;
function consumed(){const base=D.logs.reduce((s,l)=>s+l.ml*l.f,0);return S.states.goalMet?Math.max(base,3150):Math.round(base)}
function goal(){return (S.set.goalMode==='manual'?S.set.manualGoal:D.goalBase)+D.bonus}
window.consumed=consumed;window.goal=goal;

/* ---------- componentes do app ---------- */
const C={
 header(title,opts={}){const back=opts.back?`<button class="a-ib" data-act="back" aria-label="Voltar">${I('left',22)}</button>`:'';
   return `<header class="a-hdr ${opts.large?'lg':''}">${back}<div class="a-hdr-t">${opts.eyebrow?`<small>${opts.eyebrow}</small>`:''}<h1>${title}</h1></div><div class="a-hdr-r">${opts.right||''}</div></header>`},
 section(title,body,opts={}){return `<section class="a-sec">${title?`<div class="a-sec-h"><h2>${title}</h2>${opts.action||''}</div>`:''}${body}</section>`},
 group(rows){return `<div class="a-grp">${rows.join('')}</div>`},
 /* Linha navegável é <div role="button">: permite botões internos (estrela, play, menu) sem <button> aninhado, que o HTML quebra. */
 row({icon,tile,title,sub,right,act,arg,chev,danger,id}){
   const lead=tile?`<span class="a-tile" style="background:${tile.bg};color:${tile.fg}">${I(tile.icon,18)}</span>`:icon?`<span class="a-row-i">${I(icon,20)}</span>`:'';
   return `<div class="a-row ${danger?'danger':''} ${tile?'tiled':''}" ${act?`role="button" tabindex="0" data-act="${act}" data-arg="${arg??''}"`:''} ${id?`id="${id}"`:''}>${lead}<span class="a-row-t"><b>${title}</b>${sub?`<small>${sub}</small>`:''}</span>${right||''}${chev?`<span class="a-chev">${I('right',18)}</span>`:''}</div>`},
 toggle(on,act,arg,label){return `<button class="a-tg ${on?'on':''}" role="switch" aria-checked="${on}" aria-label="${label||''}" data-act="${act}" data-arg="${arg||''}"><i></i></button>`},
 seg(opts,val,act,arg,unit){return `<div class="a-seg" role="radiogroup">${opts.map(o=>`<button role="radio" aria-checked="${o===val}" aria-label="${o}${unit?' '+unit:''}" data-act="${act}" data-arg="${arg?arg+'|':''}${o}">${o}</button>`).join('')}</div>`},
 stepper(val,act,arg,fmt){return `<div class="a-step"><button data-act="${act}" data-arg="${arg}|-" aria-label="Diminuir">${I('minus',18)}</button><output>${fmt?fmt(val):val}</output><button data-act="${act}" data-arg="${arg}|+" aria-label="Aumentar">${I('plus',18)}</button></div>`},
 btn(label,act,arg,kind,icon){return `<button class="a-btn ${kind||'primary'}" data-act="${act}" data-arg="${arg??''}">${icon?I(icon,18):''}<span>${label}</span></button>`},
 chip(label,on,act,arg){return `<button class="a-chip ${on?'on':''}" aria-pressed="${!!on}" data-act="${act}" data-arg="${arg??''}">${label}</button>`},
 ring(p,size,stroke,color,track,inner){const r=(size-stroke)/2,c=2*Math.PI*r,o=c*(1-Math.max(0,Math.min(1,p)));
   return `<div class="a-ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}"><circle cx="${size/2}" cy="${size/2}" r="${r}" stroke="${track}" stroke-width="${stroke}" fill="none"/><circle cx="${size/2}" cy="${size/2}" r="${r}" stroke="${color}" stroke-width="${stroke}" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${o}" transform="rotate(-90 ${size/2} ${size/2})" style="transition:stroke-dashoffset .35s ease"/></svg><div class="a-ring-c">${inner||''}</div></div>`},
 confirm({icon,tone,title,body,action,arg,label,cancel}){const dg=tone==='danger';return `<div style="text-align:center;padding:6px 4px 0"><span class="a-tile" style="width:52px;height:52px;border-radius:16px;margin:0 auto 12px;background:${dg?'var(--c-dangerSoft)':'var(--c-sunken)'};color:${dg?'var(--c-danger)':'var(--c-text)'}">${I(icon,24)}</span><h3>${title}</h3><p>${body}</p></div><div style="display:flex;flex-direction:column;gap:8px;margin-top:4px">${C.btn(label,action,arg??'',(dg?'dangerSolid':'primary')+' block')}${C.btn(cancel||'Cancelar','close','','plain block')}</div>`},
 demo(){return `<span class="a-demo">dados de exemplo</span>`}
};
window.C=C;

/* ---------- CSS do app (tokens v2 → variáveis no .screen) ---------- */
const css=`
.screen{--r-s:6px;--r-m:10px;--r-l:16px}
.a-status{height:52px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:2px 30px 0;font-size:15px;font-weight:600;font-variant-numeric:tabular-nums}
.a-body{flex:1;overflow-y:auto;overflow-x:hidden;scrollbar-width:none;padding:0 18px 24px}
.a-body::-webkit-scrollbar{display:none}
.a-hdr{display:flex;align-items:center;gap:6px;padding:6px 0 12px;min-height:48px}
.a-hdr-t{flex:1;min-width:0}.a-hdr h1{font-size:17px;font-weight:600;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.a-hdr.lg h1{font-size:30px;font-weight:700;letter-spacing:-.02em}
.a-hdr small{display:block;color:var(--c-text2);font-size:13px;font-weight:500}
.a-hdr-r{display:flex;gap:4px;align-items:center}
.a-ib{width:40px;height:40px;border-radius:50%;border:0;background:transparent;display:grid;place-items:center;color:var(--c-text);cursor:pointer;flex:none}
.a-ib:active{background:var(--c-sunken)}
.a-ib.acc{color:var(--c-accent)}
.a-sec{margin-top:22px}
.a-sec-h{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:8px}
.a-sec-h h2{font-size:13px;font-weight:600;color:var(--c-text2);margin:0;letter-spacing:.01em}
.a-link{border:0;background:none;color:var(--c-accent);font-size:15px;font-weight:600;cursor:pointer;padding:4px 0}
.a-grp{background:var(--c-surface);border-radius:var(--r-l);overflow:hidden}
.a-row{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:10px 14px;border:0;background:transparent;text-align:left;color:var(--c-text);font:inherit;cursor:default;position:relative}
button.a-row,.a-row[role="button"]{cursor:pointer}button.a-row:active,.a-row[role="button"]:active{background:var(--c-sunken)}
.a-row[role="button"]:focus-visible{outline:2px solid var(--c-accent);outline-offset:-2px}
.a-row + .a-row::before{content:"";position:absolute;top:0;left:46px;right:0;border-top:1px solid var(--c-line)}
.a-row + .a-row.tiled::before{left:58px}
.a-tile{width:32px;height:32px;border-radius:10px;display:grid;place-items:center;flex:none}
.w-row{display:flex;align-items:center;gap:10px;padding:12px 10px 12px 14px;position:relative;cursor:pointer}
.w-row:active{background:var(--c-sunken)}.w-row:focus-visible{outline:2px solid var(--c-accent);outline-offset:-2px}
.w-row + .w-row::before{content:"";position:absolute;top:0;left:14px;right:0;border-top:1px solid var(--c-line)}
.w-main{flex:1;min-width:0}
.w-title{font-size:17px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w-meta{font-size:13px;color:var(--c-text2);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w-bar{display:flex;height:4px;border-radius:2px;overflow:hidden;gap:1px;margin-top:8px;max-width:180px}
.w-play{width:42px;height:42px;border-radius:50%;border:0;background:var(--c-accent);color:var(--c-onAccent);display:grid;place-items:center;cursor:pointer;flex:none}
.w-star{width:36px;height:36px;border-radius:50%;border:0;background:transparent;display:grid;place-items:center;cursor:pointer;flex:none}
.q-tile{text-align:left;border:0;background:var(--c-surface);border-radius:var(--r-l);padding:12px 12px 12px 14px;cursor:pointer;color:var(--c-text);font:inherit;display:flex;align-items:center;gap:8px;min-width:0}
.q-tile:active{background:var(--c-sunken)}
.q-tile .q-t{flex:1;min-width:0}.q-tile b{display:block;font-size:15px}.q-tile span{color:var(--c-text2);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.s-prof{display:flex;align-items:center;gap:14px;background:var(--c-surface);border-radius:var(--r-l);padding:14px;margin-top:16px;cursor:pointer}
.s-prof:active{background:var(--c-sunken)}
.s-av{width:52px;height:52px;border-radius:50%;background:var(--c-accentSoft);color:var(--c-accent);display:grid;place-items:center;font-size:20px;font-weight:700;flex:none}
.s-quick{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.s-qt{border:0;border-radius:var(--r-l);background:var(--c-surface);color:var(--c-text);font:inherit;text-align:left;padding:12px 14px;cursor:pointer;display:flex;flex-direction:column;gap:10px;min-height:86px;transition:background .15s}
.s-qt .s-qi{width:32px;height:32px;border-radius:10px;display:grid;place-items:center;background:var(--c-sunken);color:var(--c-text2)}
.s-qt b{font-size:15px;font-weight:600;display:block}.s-qt small{font-size:13px;color:var(--c-text2)}
.s-qt[aria-checked="true"] .s-qi{background:var(--c-accent);color:var(--c-onAccent)}
.s-prev{display:flex;align-items:center;gap:10px;padding:12px 14px;border-top:1px solid var(--c-line)}
.a-row-i{color:var(--c-text2);display:grid;place-items:center;width:22px;flex:none}
.a-row-t{flex:1;min-width:0;display:flex;flex-direction:column}.a-row-t b{font-weight:500;font-size:17px}.a-row-t small{color:var(--c-text2);font-size:13px;margin-top:1px}
.a-row.danger{color:var(--c-danger)}.a-row.danger .a-row-i{color:var(--c-danger)}
.a-chev{color:var(--c-text3);display:grid}
.a-val{color:var(--c-text2);font-size:15px;white-space:nowrap}
.a-tg{width:51px;height:31px;border-radius:999px;border:0;background:var(--c-line);position:relative;cursor:pointer;flex:none;transition:background .2s}
.a-tg i{position:absolute;top:2px;left:2px;width:27px;height:27px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .2s}
.a-tg.on{background:var(--c-accent)}.a-tg.on i{transform:translateX(20px)}
.a-seg{display:flex;background:var(--c-sunken);border-radius:var(--r-m);padding:2px;gap:2px}
.a-seg button{flex:1;border:0;background:transparent;border-radius:6px;padding:7px 6px;font:inherit;font-size:13px;font-weight:500;color:var(--c-text2);cursor:pointer;white-space:nowrap}
.a-seg button[aria-checked="true"]{background:var(--c-surface);color:var(--c-text);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.12)}
.a-step{display:flex;align-items:center;background:var(--c-sunken);border-radius:var(--r-m);flex:none}
.a-step button{width:40px;height:38px;border:0;background:transparent;color:var(--c-accent);display:grid;place-items:center;cursor:pointer}
.a-step output{min-width:58px;text-align:center;font-weight:600;font-variant-numeric:tabular-nums;font-size:15px}
.a-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:8px 20px;line-height:1.2;text-align:center;border-radius:var(--r-m);border:0;font:inherit;font-weight:600;font-size:17px;cursor:pointer}
.a-btn.primary{background:var(--c-accent);color:var(--c-onAccent)}
.a-btn.tonal{background:var(--c-accentSoft);color:var(--c-accent)}
.a-btn.plain{background:transparent;color:var(--c-accent);padding:0 8px}
.a-btn{white-space:nowrap;flex-shrink:0}.a-btn.block{flex-shrink:1}
.a-btn.dangerSolid{background:var(--c-danger);color:#fff}
.a-sheet .a-grp{background:var(--c-sunken)}
.a-sheet .a-row + .a-row::before{border-color:var(--c-line)}
.pulse{animation:pulse .7s ease 2}@keyframes pulse{50%{transform:scale(1.07)}}
.a-btn.danger{background:var(--c-dangerSoft);color:var(--c-danger)}
.a-btn.block{width:100%}.a-btn.sm{min-height:36px;padding:6px 14px;font-size:15px}
.a-btn:active{filter:brightness(.92)}
.a-chip{border:0;background:var(--c-sunken);color:var(--c-text);border-radius:999px;padding:7px 13px;font:inherit;font-size:15px;font-weight:500;cursor:pointer;white-space:nowrap}
.a-chip.on{background:var(--c-accent);color:var(--c-onAccent)}
.a-chips{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 -18px;padding:0 18px}
.a-chips::-webkit-scrollbar{display:none}
.a-ring{position:relative;flex:none}.a-ring > svg{position:absolute;inset:0}.a-ring-c{position:absolute;inset:0;display:grid;place-items:center;text-align:center}
.a-tabs{flex:none;display:flex;border-top:1px solid var(--c-line);background:var(--c-surface);padding:6px 6px 22px}
.a-tabs button{flex:1;border:0;background:transparent;display:flex;flex-direction:column;align-items:center;gap:3px;font:inherit;font-size:11px;font-weight:600;color:var(--c-text3);cursor:pointer;padding:4px 0}
.a-tabs button[aria-selected="true"]{color:var(--c-accent)}
.a-num{font-variant-numeric:tabular-nums}
.a-demo{display:inline-block;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--c-text3);border:1px dashed var(--c-line);padding:1px 6px;border-radius:4px}
.a-scrim{position:absolute;inset:0;background:rgba(0,0,0,.42);z-index:30;animation:fade .2s}
.a-sheet{position:absolute;left:0;right:0;bottom:0;z-index:31;background:var(--c-surface);border-radius:20px 20px 0 0;padding:8px 18px 30px;max-height:84%;overflow-y:auto;animation:up .25s ease}
.a-sheet .grab{width:36px;height:5px;border-radius:3px;background:var(--c-line);margin:0 auto 10px}
.a-sheet h3{font-size:20px;margin:0 0 4px;font-weight:700}.a-sheet p{color:var(--c-text2);margin:0 0 14px;font-size:15px}
@keyframes up{from{transform:translateY(40px);opacity:.4}}@keyframes fade{from{opacity:0}}
/* Notificação estilo "ilha": pílula escura translúcida centrada no topo, igual nos dois temas. */
/* Nasce da Dynamic Island: mesmo preto, mesma origem (topo central), expande por cima da barra de status. */
.a-snack{position:absolute;left:50%;top:9px;transform:translateX(-50%);transform-origin:50% 0;z-index:50;width:max-content;min-width:250px;max-width:calc(100% - 20px);
  background:#000;color:#F4F6F8;border-radius:26px;padding:9px 9px 9px 9px;display:flex;align-items:center;gap:10px;
  box-shadow:0 14px 34px -12px rgba(0,0,0,.55);overflow:hidden;animation:island .42s cubic-bezier(.2,1.2,.35,1);touch-action:none;cursor:grab}
.a-snack .sn-i{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;flex:none}
.a-snack .sn-t{flex:1;min-width:0;display:flex;flex-direction:column;padding-right:4px}
.a-snack .sn-t b{font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.a-snack .sn-t small{font-size:13px;color:rgba(244,246,248,.62);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.a-snack button{flex:none;border:0;border-radius:999px;background:rgba(255,255,255,.14);color:#fff;font:inherit;font-size:13px;font-weight:600;padding:8px 13px;cursor:pointer}
.a-snack button:active{background:rgba(255,255,255,.24)}
.a-snack .sn-p{position:absolute;left:22px;right:22px;bottom:0;height:2px;border-radius:1px;background:rgba(255,255,255,.28);transform-origin:left;animation:snp 5s linear forwards}
@keyframes island{0%{transform:translate(-50%,2px) scale(.42,.62);opacity:.9}60%{opacity:1}100%{transform:translate(-50%,0) scale(1);opacity:1}}
.a-snack > *{animation:snin .3s .12s both}@keyframes snin{from{opacity:0}}
@keyframes snp{to{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){.a-snack{animation:none}.a-snack .sn-p{display:none}}
.a-banner{display:flex;gap:12px;align-items:flex-start;background:var(--c-surface);border-radius:var(--r-l);padding:14px;margin-top:6px;border-left:3px solid var(--c-warning)}
.a-field{display:flex;flex-direction:column;gap:6px;margin-bottom:14px}.a-field label{font-size:13px;color:var(--c-text2);font-weight:500}
.a-input{height:46px;border-radius:var(--r-m);border:1px solid var(--c-line);background:var(--c-canvas);color:var(--c-text);padding:0 12px;font:inherit;font-size:17px;width:100%}
.a-empty{text-align:center;padding:36px 16px;color:var(--c-text2)}
.a-empty b{display:block;color:var(--c-text);font-size:17px;margin:10px 0 4px}
.cur .a-body{padding:12px 16px 24px}
`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

/* ---------- roteador e ações ---------- */
const ACT={};window.ACT=ACT;
const SCREENS={};window.SCREENS=SCREENS;const CURRENT={};window.CURRENT=CURRENT;const NOTES={};window.NOTES=NOTES;
function go(name,params){S.stack.push(S.route);S.route=Object.assign({name},params||{});S.sheet=null;render(true)}
window.go=go;
function tab(name){S.stack=[];S.route={name};S.sheet=null;render(true)}
ACT.tab=tab;ACT.go=a=>{const [n,p]=String(a).split(':');go(n,p?{id:p}:{})};
ACT.back=()=>{S.route=S.stack.pop()||{name:'today'};S.sheet=null;stopTick();render(true)};
ACT.sheet=a=>{S.sheet=a;render()};ACT.close=()=>{S.sheet=null;render()};
/* Ícone e tom inferidos da mensagem quando não informados: água, sucesso, remoção, pausa. */
function snackKind(m){m=m.toLowerCase();if(m.startsWith('+'))return['droplet','water'];if(/removid|excluíd|descartad/.test(m))return['trash','neutral'];if(/pausad/.test(m))return['moon','neutral'];if(/salv|duplicad|exportad|enviad|aplicad/.test(m))return['check','success'];return['info','neutral']}
let snackT;function snack(msg,undo,opt){const [icon,tone]=snackKind(msg);S.snack=Object.assign({msg,undo,icon,tone,at:Date.now()},opt||{});clearTimeout(snackT);snackT=setTimeout(()=>{S.snack=null;render()},5000)}
window.snack=snack;ACT.undo=()=>{const u=S.snack&&S.snack.undo;S.snack=null;if(u)u();render()};
function stopTick(){if(S.ticking){clearInterval(S.ticking);S.ticking=null}}
window.stopTick=stopTick;

const TABS_NEW=[['today','Hoje','home'],['workouts','Treinos','timer'],['history','Histórico','cal'],['settings','Ajustes','sliders']];
const TABS_CUR=[['today','Hoje','home'],['workouts','Treinos','timer'],['hydration','Água','droplet'],['history','Histórico','cal'],['settings','Ajustes','sliders']];
const TAB_OF={today:'today',workouts:'workouts',workout:'workouts',editor:'workouts',history:'history',settings:'settings',set:'settings',hydration:'hydration'};

function screenHTML(){
  const t=T();const r=S.route;const cur=S.mode==='cur';
  const reg=cur?CURRENT:SCREENS;let fn=reg[r.name];
  if(!fn&&cur){return `<div class="a-status"><span>9:41</span><span>●●● ▮</span></div><div class="a-body"><div class="a-empty"><b>Sem equivalente direto</b>Esta tela é nova na proposta ou foi consolidada. Volte para “Proposta” para navegar.</div></div>`}
  const out=fn?fn(t):{body:'<p>…</p>'};
  if(out.full)return out.full;
  const tabs=cur?TABS_CUR:TABS_NEW;const active=TAB_OF[r.name]||'today';
  const tabbar=out.noTabs?'':`<nav class="a-tabs" role="tablist">${tabs.map(([k,l,i])=>`<button role="tab" aria-selected="${k===active}" data-act="tab" data-arg="${k}">${I(i,24)}<span>${l}</span></button>`).join('')}</nav>`;
  return `<div class="a-status"><span>9:41</span><span style="letter-spacing:2px">●●● ▮</span></div><div class="a-body" id="abody">${out.body}</div>${out.dock||''}${tabbar}`;
}
/* Anima só quando a folha abre; re-renderizações (ex.: tocar em − / +) mantêm a folha parada. */
let shownSheet=null,justOpened=false;
function sheetHTML(t){if(!S.sheet){shownSheet=null;return ''}const f=window.SHEETS&&SHEETS[S.sheet.split(':')[0]];if(!f)return '';
  const still=shownSheet!==null;if(!still)justOpened=true;shownSheet=S.sheet;const na=still?' style="animation:none"':'';
  return `<div class="a-scrim" data-act="close"${na}></div><div class="a-sheet" role="dialog" aria-modal="true"${na}><div class="grab"></div>${f(t,S.sheet.split(':')[1])}</div>`}

function snackHTML(t){const s=S.snack;const col={water:t.water,success:t.success,danger:t.danger}[s.tone];
  const bg=col||'rgba(255,255,255,.14)',fg=col?onColor(col):'#F4F6F8';const el=((Date.now()-s.at)/1000).toFixed(2);
  return `<div class="a-snack" role="status" aria-live="polite" id="snack" style="${S.route.name==='player'?'max-width:250px;min-width:0;':''}${s.undo?'':'padding-right:18px'};${+el>.4?'animation:none':''}">
   <span class="sn-i" style="background:${bg};color:${fg}">${I(s.icon,17)}</span>
   <span class="sn-t"><b>${s.msg}</b>${s.sub?`<small>${s.sub}</small>`:''}</span>
   ${s.undo?'<button data-act="undo">Desfazer</button>':''}<i class="sn-p" style="animation-delay:-${el}s"></i></div>`}
let lastRoute='';
function render(resetScroll){
  if(S.view!=='proto'){window.renderDoc&&renderDoc();return}
  const scr=document.getElementById('screen');if(!scr){window.renderShell&&renderShell();return}
  const t=T();
  const vars={canvas:t.canvas,surface:t.surface,sunken:t.sunken,line:t.line,text:t.text,text2:t.text2,text3:t.text3,accent:t.accent,onAccent:t.onAccent,accentSoft:t.accentSoft,water:t.water,workout:t.workout,waterSoft:t.waterSoft,workoutSoft:t.workoutSoft,success:t.success,warning:t.warning,danger:t.danger,dangerSoft:t.dangerSoft};
  for(const k in vars)scr.style.setProperty('--c-'+k,vars[k]);
  scr.classList.toggle('cur',S.mode==='cur');
  const prev=document.getElementById('abody');const sc=prev&&!resetScroll?prev.scrollTop:0;
  scr.innerHTML=screenHTML()+sheetHTML(t)+(S.snack?snackHTML(t):'');
  const nb=document.getElementById('abody');if(nb)nb.scrollTop=sc;
  if(justOpened){justOpened=false;const f=scr.querySelector('.a-sheet button,.a-sheet input');if(f)f.focus({preventScroll:true})}
  window.renderNotes&&renderNotes();
}
window.render=render;

document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;if(ACT[a]){e.preventDefault();ACT[a](el.dataset.arg)}});
/* arrastar a notificação para cima dispensa */
let snY=null;
document.addEventListener('pointerdown',e=>{if(e.target.closest('#snack')&&!e.target.closest('button'))snY=e.clientY});
document.addEventListener('pointerup',e=>{if(snY!=null&&e.clientY-snY<-12){S.snack=null;render()}snY=null});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&S.sheet&&S.view==='proto'){ACT.close();return}if((e.key==='Enter'||e.key===' ')&&e.target.matches('[role="button"][data-act]')){e.preventDefault();e.target.click()}});
/* toque longo genérico: data-hold="acao" */
let holdT=null,holdEl=null;
document.addEventListener('pointerdown',e=>{const el=e.target.closest('[data-hold]');if(!el)return;holdEl=el;el.classList.add('holding');holdT=setTimeout(()=>{const a=el.dataset.hold;holdEl=null;el.classList.remove('holding');if(ACT[a])ACT[a](el.dataset.harg);el.dataset.held='1';setTimeout(()=>delete el.dataset.held,400)},+(el.dataset.ms||550))});
['pointerup','pointerleave','pointercancel'].forEach(ev=>document.addEventListener(ev,()=>{clearTimeout(holdT);if(holdEl){holdEl.classList.remove('holding');holdEl=null}}));
document.addEventListener('click',e=>{const el=e.target.closest('[data-held]');if(el){e.stopPropagation();e.preventDefault()}},true);
})();
