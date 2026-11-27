/* Telas propostas: Hoje, Treinos, Detalhe, Editor + folhas relacionadas. */
(function(){
const {I,L,mmss,human,wDur,blockDur}=K;
window.SHEETS=window.SHEETS||{};
/* Previsão de exemplo nos horários habituais (07:00 e 18:30, tirados das sessões do histórico). */
const WX=[{label:'Manhã',time:'07:00',icon:'sun',temp:21,feel:21,cond:'Céu limpo'},{label:'Noite',time:'18:30',icon:'cloudsun',temp:31,feel:34,rainPct:20,cond:'Nublado',next:true}];
(function(){const st=document.createElement('style');st.textContent='.fade-r{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 24px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 24px),transparent)}';document.head.appendChild(st);
 document.addEventListener('scroll',e=>{const el=e.target;if(el.classList&&el.classList.contains('dock-sc'))el.classList.toggle('fade-r',el.scrollLeft+el.clientWidth<el.scrollWidth-2)},true)})();
const BEV=[['Água',1],['Chá',1],['Isotônico',1],['Café',.9],['Suco/Leite',.95]];
let lid=10;
const _cons=window.consumed;window.consumed=()=>S.states.fresh?0:_cons();
function addLog(ml,bev,f,label){if(S.states.fresh){S.states.fresh=false;D.logs=[]}const wasMet=consumed()>=goal();const now=new Date();const t=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');const id='l'+(++lid);
  D.logs.push({id,t,ml,bev:bev||'Água',f:f||1});
  const c=consumed(),g=goal();
  if(!wasMet&&c>=g){S.justMet=true;setTimeout(()=>{S.justMet=false},1600);snack('Meta de água atingida',()=>{D.logs=D.logs.filter(l=>l.id!==id)},{icon:'check',tone:'success',sub:`${L(c)} hoje · lembretes encerrados`});return}
  snack(`+${L(ml)} de ${bev&&bev!=='Água'?bev.toLowerCase():'água'}`,()=>{D.logs=D.logs.filter(l=>l.id!==id)},{sub:c>=g?`Meta atingida · ${L(c)}`:`${L(c)} de ${L(g)} · ${Math.round(c/g*100)}%`})}
window.addLog=addLog;

ACT.hintok=()=>{S.hintSeen=true;render()};
ACT.drink=id=>{S.hintSeen=true;const c=D.containers.find(x=>x.id===id);if(!c)return;addLog(c.ml);S.sheet=null;render()};
ACT.bevpick=id=>{S.hintSeen=true;S.sheet='bev:'+id;render()};
ACT.bevlog=a=>{const [id,i]=a.split('|');const c=D.containers.find(x=>x.id===id);const b=BEV[+i];addLog(c?c.ml:S.customMl,b[0],b[1]);S.sheet=null;render()};
ACT.rmlog=id=>{const i=D.logs.findIndex(l=>l.id===id);if(i<0)return;const [l]=D.logs.splice(i,1);snack('Registro removido',()=>{D.logs.splice(i,0,l)});render()};
S.customMl=300;S.customBev=0;
ACT.cstep=a=>{S.customMl=Math.max(50,Math.min(2000,S.customMl+(a.endsWith('+')?50:-50)));render()};
ACT.cadd=a=>{S.customMl=Math.min(2000,S.customMl+ +a);render()};
ACT.cbev=a=>{S.customBev=+a;render()};
ACT.csave=()=>{if(S.retroDay){ACT.retroAdd(S.customMl);S.retroDay=null;S.sheet='retro';render();return}const b=BEV[S.customBev];addLog(S.customMl,b[0],b[1]);S.sheet=null;render()};
ACT.showlogs=()=>{S.logsOpen=!S.logsOpen;render()};
ACT.ivl=a=>{S.set.interval=Math.max(15,Math.min(240,S.set.interval+(a.endsWith('+')?15:-15)));render()};
ACT.setk=a=>{const [k,v]=a.split('|');S.set[k]=v;render()};
ACT.flip=k=>{S.set[k]=!S.set[k];render()};

/* ---------- HOJE ---------- */
SCREENS.today=t=>{
  const c=consumed(),g=goal(),p=c/g,met=c>=g,rem=Math.max(0,g-c);
  const st=S.states;const done=D.week.filter(w=>w.s==='done').length;
  const fav=D.workouts.find(w=>w.fav);
  const wd=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
  const stLine=(icon,col,label,act,arg,cta)=>`<div style="display:flex;align-items:center;gap:8px;white-space:nowrap"><span style="display:flex;align-items:center;gap:5px;font-size:13px;color:${col};min-width:0;overflow:hidden;text-overflow:ellipsis">${I(icon,15)}${label}</span><button data-act="${act}" data-arg="${arg}" style="border:0;border-radius:999px;background:var(--c-accentSoft);color:var(--c-accent);font:inherit;font-size:13px;font-weight:600;padding:4px 10px;cursor:pointer;flex:none">${cta}</button></div>`;
  const reminder=st.permDenied?stLine('alert','var(--c-warning)','Avisos bloqueados','go','set:timer','Corrigir'):st.remindersOff?stLine('belloff','var(--c-text2)','Sem lembretes','remtoggle','','Ativar')
    :met&&S.set.stopMet?`<span style="display:flex;gap:5px;align-items:center;color:var(--c-success);font-size:13px;white-space:nowrap">${I('check',15)}Lembretes encerrados</span>`
    :`<button class="a-link" data-act="sheet" data-arg="rem" style="display:flex;gap:6px;align-items:center;color:var(--c-text2);font-weight:500">${I('bell',16)} Lembrete às <b style="color:var(--c-text)">${D.nextReminder}</b></button>`;
  const orphan=st.orphan?`<div class="a-banner" role="alert"><span style="color:var(--c-warning)">${I('alert',22)}</span><div style="flex:1"><b style="font-size:15px">Treino interrompido</b><div style="color:var(--c-text2);font-size:15px">Full Body 45 · 12 min realizados</div><div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">${C.btn('Retomar','play','w2','primary sm')}${C.btn('Salvar parcial','orphanSave','','tonal sm')}${C.btn('Descartar','orphanDrop','','plain sm')}</div></div></div>`:'';
  const logs=S.states.fresh?[]:D.logs.slice().reverse();
  const body=`
  ${C.header(`Olá, ${D.name}`,{large:true,eyebrow:'Quarta, 25 de novembro',right:`<button class="a-ib" aria-label="Histórico" data-act="tab" data-arg="history">${I('cal',22)}</button>`})}
  ${orphan}
  <div style="display:flex;gap:18px;align-items:center;margin-top:${st.orphan?18:4}px">
    ${C.ring(p,104,10,met?t.success:t.water,t.sunken,`<span class="${met&&S.justMet?'pulse':''}" style="display:grid;color:${met?'var(--c-success)':'var(--c-water)'}">${I(met?'check':'droplet',30)}</span>`)}
    <div style="flex:1;min-width:0">
      <div class="a-num" style="font-size:34px;font-weight:700;letter-spacing:-.03em;line-height:1">${L(c)}</div>
      <div style="color:var(--c-text2);font-size:15px;margin-top:4px">de ${L(g)} · ${met?`<b style="color:var(--c-success)">meta concluída</b>`:`${Math.round(p*100)}% · faltam ${L(rem)}`}</div>
      <div style="color:var(--c-text3);font-size:13px;margin-top:2px">inclui +${L(D.bonus)} pelo treino</div>
      <div style="margin-top:8px">${reminder}</div>
    </div>
  </div>
  ${(()=>{/* Proposta: previsão nos horários em que a pessoa costuma treinar (tirados do histórico de sessões).
    Precisa de rede e localização opcionais; sem conexão mostra a última previsão salva. Dados de exemplo. */
    const off=st.wxOff;const hot=34;
    /* O próximo horário é calculado pela hora atual: mostra "em 7 h" no lugar de um rótulo genérico; o que já passou fica apagado. */
    const nowM=new Date().getHours()*60+new Date().getMinutes();const tm=x=>{const [h,m]=x.split(':');return +h*60+ +m};
    const slots=WX.map(w=>({...w,hot:w.temp>=28,rain:w.cond==='Chuva',diff:tm(w.time)-nowM}));
    let nextI=slots.findIndex(x=>x.diff>0);const tomorrow=nextI<0;if(tomorrow)nextI=0;
    slots.forEach((x,i)=>{x.next=i===nextI;x.past=!tomorrow&&x.diff<=0;x.when=tomorrow&&i===0?'amanhã':x.diff<60?`em ${x.diff} min`:`em ${Math.round(x.diff/60)} h`});
    const n=slots[nextI];
    const tip=n.hot?{icon:'droplet',col:'var(--c-water)',txt:`${n.temp}° ${tomorrow?'amanhã ':''}às ${n.time}: beba 250 ml até 1 h antes`}:n.rain?{icon:'rain',col:'var(--c-text2)',txt:`Chuva ${tomorrow?'amanhã ':''}às ${n.time}: bom dia para treinar em casa`}:null;
    return C.section('Tempo nos seus horários de treino',`<div class="st-hero" style="background:var(--c-surface);padding:14px;${off?'opacity:.72':''}">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">${slots.map((w,i)=>`<div style="min-width:0;${i?'border-left:1px solid var(--c-line);padding-left:12px;':''}${w.past&&!off?'opacity:.5':''}">
        <div style="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--c-text2);white-space:nowrap">${w.label} · <span class="a-num">${w.time}</span>${w.next&&!off?`<span class="st-pill a-num" style="background:var(--c-accentSoft);color:var(--c-accent);padding:1px 7px;font-size:11px" title="Próximo treino habitual">${w.when}</span>`:''}</div>
        <div style="display:flex;align-items:center;gap:8px;margin-top:6px"><span style="color:${w.rain?'var(--c-water)':(w.hot||w.icon==='sun'||w.icon==='cloudsun')?'var(--c-warning)':'var(--c-text2)'};display:grid">${I(w.icon,28)}</span><span class="a-num" style="font-size:30px;font-weight:700;letter-spacing:-.03em;line-height:1">${w.temp}°</span></div>
        <div style="font-size:13px;color:var(--c-text2);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${w.cond}</div><div class="a-num" style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--c-text3);white-space:nowrap;min-width:0;overflow:hidden"><span>Sensação ${w.feel}°</span>${w.rainPct?`<span style="display:inline-flex;align-items:center;gap:2px;color:var(--c-water)" aria-label="Chance de chuva ${w.rainPct}%">${I('droplet',11)}${w.rainPct}%</span>`:''}</div></div>`).join('')}</div>
      ${tip&&!off?`<div style="display:flex;align-items:center;gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid var(--c-line);font-size:13px;white-space:nowrap"><span style="color:${tip.col};display:grid">${I(tip.icon,15)}</span><span style="overflow:hidden;text-overflow:ellipsis">${tip.txt}</span></div>`:''}
      <div style="font-size:12px;color:var(--c-text3);margin-top:10px;display:flex;align-items:center;gap:5px;white-space:nowrap;min-width:0"><span style="display:grid;flex:none">${I(off?'info':'history',13)}</span><span style="overflow:hidden;text-overflow:ellipsis">${off?'Sem conexão · salva às 06:12':'Atualizado às 06:12 · seus horários habituais'}</span></div>
    </div>`)})()}
  ${C.section('Registros de hoje',`
    <div class="a-grp">${(S.logsOpen?logs:logs.slice(0,2)).map(l=>C.row({icon:l.bev==='Café'?'cup':'droplet',title:`${L(l.ml)} <span style="color:var(--c-text2);font-weight:400">· ${l.bev}${l.f<1?` (${Math.round(l.f*100)}%)`:''}</span>`,right:`<span class="a-val a-num">${l.t}</span><button class="a-ib" aria-label="Remover registro das ${l.t}" data-act="rmlog" data-arg="${l.id}" style="width:44px;height:44px;margin-right:-10px;color:var(--c-text3)">${I('x',16)}</button>`})).join('')||`<div class="a-empty" style="padding:18px">Nenhum registro ainda. Toque em um recipiente abaixo.</div>`}</div>`,
    {action:logs.length>2?`<button class="a-link" data-act="showlogs">${S.logsOpen?'Mostrar menos':`Ver todos (${logs.length})`}</button>`:''})}
  ${C.section('Treino da semana',`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <div><span class="a-num" style="font-size:24px;font-weight:700">${done}</span><span style="color:var(--c-text2)"> de ${D.weekTarget} treinos</span></div>
      <span style="color:var(--c-text2);font-size:13px;display:flex;gap:4px;align-items:center">${I('flame',15)} ${D.streakWorkout} dias seguidos</span>
    </div>
    <div style="display:flex;justify-content:space-between;margin-bottom:16px" aria-label="Semana: ${done} treinos feitos">
      ${D.week.map(w=>{const s=st.restDay&&w.s==='today'?'rest':w.s;const fill=s==='done'?t.workout:'transparent';const bd=s==='done'?t.workout:s==='today'?t.accent:t.line;
        return `<div style="display:flex;flex-direction:column;align-items:center;gap:5px;font-size:12px;color:${s==='today'?'var(--c-text)':'var(--c-text3)'};font-weight:${s==='today'?700:500}"><span>${w.d}</span><span style="width:28px;height:28px;border-radius:50%;border:2px solid ${bd};background:${fill};display:grid;place-items:center;color:${s==='done'?K.onColor(t.workout):'var(--c-text3)'}">${s==='done'?I('check',14):s==='rest'?I('moon',13):''}</span></div>`}).join('')}
    </div>
    ${st.restDay?`<div style="color:var(--c-text2);font-size:15px;margin-bottom:12px;display:flex;gap:6px;align-items:center">${I('moon',16)} Dia de descanso programado. A sequência continua.</div>`:''}
    ${fav&&!st.empty?`<div class="a-grp">${C.row({title:fav.name,sub:`${fav.blocks.length} ${fav.blocks.length>1?'blocos':'bloco'} · ${human(wDur(fav))}`,act:'go',arg:'workout:'+fav.id,right:`<button class="a-btn primary sm" data-act="play" data-arg="${fav.id}" aria-label="Iniciar ${fav.name}">${I('play',16)}Iniciar</button>`})}</div>`:''}
  `)}
  ${C.section('Timers recentes',`<div class="a-chips">${D.recents.map((r,i)=>`<button class="a-chip" data-act="quickgo" data-arg="${i}" style="display:flex;gap:6px;align-items:center;padding:9px 13px">${I('bolt',15)}<b style="font-weight:600">${r.label}</b><span style="color:var(--c-text2)">${r.cfg}</span></button>`).join('')}<button class="a-chip" data-act="tab" data-arg="workouts">Todos</button></div>`)}
  <div style="height:8px"></div>`;
  /* Barra de registro: recipientes roláveis com esmaecimento na borda + botão "Outro" fixo, sempre visível.
     Dica de toque longo em uma linha, só até o primeiro uso. */
  const dock=`<div style="flex:none;background:var(--c-canvas);padding:8px 12px 10px;border-top:1px solid var(--c-line)">
    ${S.hintSeen?'':`<div style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--c-text2);margin:0 2px 8px;white-space:nowrap">${I('info',14)}<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">Segure um recipiente para trocar a bebida</span><button class="a-link" data-act="hintok" style="font-size:12px;padding:0 2px">Ok</button></div>`}
    <div style="display:flex;gap:8px;align-items:stretch">
      <div class="a-chips dock-sc fade-r" style="margin:0;padding:0;flex:1;min-width:0">${D.containers.map(c=>`<button class="a-chip" data-act="drink" data-arg="${c.id}" data-hold="bevpick" data-harg="${c.id}" aria-label="Registrar ${c.name}, ${L(c.ml)}. Segure para escolher a bebida" style="display:flex;flex-direction:column;align-items:center;gap:3px;border-radius:10px;padding:8px 6px 7px;min-width:60px;background:var(--c-waterSoft);color:var(--c-text)"><span style="color:var(--c-water)">${I(c.icon,20)}</span><b class="a-num" style="font-size:13px">${L(c.ml)}</b></button>`).join('')}</div>
      <button data-act="sheet" data-arg="custom" aria-label="Outro valor" style="flex:none;width:56px;border:0;border-radius:10px;background:var(--c-accentSoft);color:var(--c-accent);font:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;cursor:pointer"><span style="display:grid">${I('plus',20)}</span><b style="font-size:13px">Outro</b></button>
    </div></div>`;
  return {body,dock};
};
ACT.orphanSave=()=>{S.states.orphan=false;snack('Treino salvo como parcial (12 min)');render()};
ACT.orphanDrop=()=>{S.states.orphan=false;snack('Treino interrompido descartado',()=>{S.states.orphan=true});render()};
ACT.quickgo=i=>{const r=D.recents[+i];startPlan(quickPlan(r),r.label+' '+r.cfg,true)};

SHEETS.bev=(t,id)=>{const c=D.containers.find(x=>x.id===id);return `<div style="display:flex;align-items:center;gap:12px;margin-bottom:14px"><span class="a-tile" style="width:42px;height:42px;border-radius:10px;background:var(--c-waterSoft);color:var(--c-water)">${I(c.icon,20)}</span><div><h3 style="margin:0">${c.name} · ${L(c.ml)}</h3><div style="font-size:13px;color:var(--c-text2)">Escolha a bebida · o fator entra na meta</div></div></div>
  <div class="a-grp">${BEV.map((b,i)=>C.row({title:b[0],right:`<span class="a-val">${Math.round(b[1]*100)}%</span>`,act:'bevlog',arg:id+'|'+i})).join('')}</div>
  <div style="display:flex;gap:8px;margin-top:14px">${C.btn('Editar recipiente','go','containers','tonal block','edit')}</div>`};
SHEETS.custom=t=>`<h3>Outro valor</h3><p>Ajuste a quantidade sem abrir o teclado.</p>
  <div style="display:flex;align-items:center;justify-content:center;gap:16px;margin:6px 0 12px">
   <button class="a-ib" style="background:var(--c-sunken);width:52px;height:52px" data-act="cstep" data-arg="-" aria-label="Menos 50 ml">${I('minus',22)}</button>
   <output class="a-num" style="font-size:44px;font-weight:700;min-width:150px;text-align:center;letter-spacing:-.02em">${L(S.customMl)}</output>
   <button class="a-ib" style="background:var(--c-sunken);width:52px;height:52px" data-act="cstep" data-arg="+" aria-label="Mais 50 ml">${I('plus',22)}</button></div>
  <div style="display:flex;gap:6px;justify-content:center;margin-bottom:16px">${[50,100,250].map(v=>C.chip('+'+v,false,'cadd',v)).join('')}</div>
  ${S.bev?`<div style="font-size:13px;color:var(--c-text2);margin-bottom:6px">Bebida</div><div class="a-chips" style="margin-bottom:16px">${BEV.map((b,i)=>C.chip(b[0],S.customBev===i,'cbev',i)).join('')}</div>`:''}
  <div class="a-grp" style="margin-bottom:16px">${C.row({icon:'cal',title:S.retroDay?`${S.retroDay} de nov., 12:00`:'Hoje, agora',sub:'Toque para outro dia ou horário (seletor nativo)',chev:true,act:'noop'})}</div>
  ${C.btn('Registrar '+L(S.customMl),'csave','','primary block')}`;
/* Folha de lembretes: estado + liga/desliga no cabeçalho, agenda de hoje visível, intervalo em escolhas rápidas, ações lado a lado. */
SHEETS.rem=t=>{const off=S.states.remindersOff;const rem=Math.max(0,goal()-consumed());
  const times=[];for(let m=14*60+30;m<=22*60+30;m+=S.set.interval)times.push(String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'));
  const shown=times.slice(0,4),more=times.length-shown.length;
  const strat={Inteligente:'ajusta pelo seu consumo',Intervalo:'intervalo fixo',Horários:'horários escolhidos'}[S.set.strategy];
  return `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px"><h3 style="margin:0">Lembretes</h3>${C.toggle(!off,'remtoggle','','Lembretes de água')}</div>
  <div style="display:flex;gap:12px;align-items:center;background:var(--c-sunken);border-radius:var(--r-l);padding:14px">
    <span class="a-tile" style="width:42px;height:42px;border-radius:10px;background:${off?'var(--c-canvas)':'var(--c-waterSoft)'};color:${off?'var(--c-text3)':'var(--c-water)'}">${I(off?'belloff':'bell',22)}</span>
    <div style="flex:1;min-width:0">${off?`<b style="font-size:17px;display:block">Desativados</b><span style="font-size:13px;color:var(--c-text2)">Nenhum aviso hoje</span>`
      :`<b class="a-num" style="font-size:17px;display:block">Próximo às ${D.nextReminder}</b><span style="font-size:13px;color:var(--c-text2)">${rem?`Faltam ${L(rem)} para a meta`:'Meta atingida'}</span>`}</div>
  </div>
  ${off?`<div style="margin-top:16px">${C.btn('Ativar lembretes','remtoggle','','primary block','bell')}</div>`:`
  <div style="margin-top:18px"><div style="display:flex;justify-content:space-between;align-items:baseline;font-size:13px;color:var(--c-text2);margin-bottom:8px"><span>Agenda de hoje</span><span style="color:var(--c-text3)" title="${strat}">${S.set.strategy}</span></div>
    <div style="display:flex;gap:6px;align-items:center;white-space:nowrap">${shown.map((h,i)=>`<span class="a-num" style="font-size:13px;font-weight:600;padding:6px 10px;border-radius:6px;${i===0?'background:var(--c-waterSoft);color:var(--c-water)':'background:var(--c-sunken);color:var(--c-text2)'}">${h}</span>`).join('')}${more>0?`<span style="font-size:13px;padding:6px 4px;color:var(--c-text3)">+${more}</span>`:''}</div></div>
  <div style="margin-top:18px"><div style="font-size:13px;color:var(--c-text2);margin-bottom:8px">Intervalo (minutos)</div>${C.seg(['30','45','60','90','120'],String(S.set.interval),'ivlset','','minutos')}</div>
  <div style="display:flex;gap:8px;margin-top:20px"><span style="flex:1;display:flex">${C.btn('Pausar hoje','rempause','','tonal block','moon')}</span>${C.btn('Mais opções','setpage','hydration','plain','sliders')}</div>`}`};
ACT.ivlset=v=>{S.set.interval=+v;render()};
ACT.remtoggle=()=>{S.states.remindersOff=!S.states.remindersOff;render()};
ACT.rempause=()=>{S.states.remindersOff=true;S.sheet=null;snack('Lembretes pausados até amanhã',()=>{S.states.remindersOff=false});render()};
ACT.noop=()=>{};

/* ---------- TREINOS ---------- */
const QUICK=[{mode:'INTERVAL',label:'Intervalado',prep:10,work:30,rest:15,sets:6},{mode:'TABATA',label:'Tabata',prep:10,work:20,rest:10,sets:8},{mode:'EMOM',label:'EMOM',prep:10,work:60,rest:0,sets:12},{mode:'AMRAP',label:'AMRAP',prep:10,work:600,rest:0,sets:1},{mode:'STOPWATCH',label:'Cronômetro',prep:5,work:0,rest:0,sets:1}];
window.QUICK=QUICK;
const fs=v=>v<60?v+'s':mmss(v);
function qcfg(q){return q.mode==='STOPWATCH'?'livre':q.mode==='AMRAP'?mmss(q.work):q.rest?`${q.sets}× ${fs(q.work)}/${fs(q.rest)}`:`${q.sets}× ${fs(q.work)}`}
window.qcfg=qcfg;
const CATS=['Tabata','Funcional','Corrida','Alongamento'];
SCREENS.workouts=t=>{
  const list=S.states.empty?[]:D.workouts.filter(w=>(S.hcFilter==='all'||(S.hcFilter==='fav'?w.fav:w.cat===S.hcFilter))&&(!S.search||w.name.toLowerCase().includes(S.search)));
  const body=`${C.header('Treinos',{large:true,right:`<button class="a-ib" aria-label="Buscar" data-act="wsearch">${I('search',22)}</button><button class="a-ib acc" aria-label="Novo treino" data-act="go" data-arg="editor:new">${I('plus',24)}</button>`})}
  ${S.wsOpen?`<div style="display:flex;align-items:center;gap:8px;background:var(--c-sunken);border-radius:var(--r-m);padding:0 6px 0 12px;height:40px;color:var(--c-text3);margin-bottom:6px">${I('search',18)}<input id="wsin" value="${S.search}" placeholder="Buscar treino" aria-label="Buscar treino" style="border:0;background:transparent;flex:1;font:inherit;color:var(--c-text);outline:none"><button class="a-link" data-act="wsearch" style="font-size:15px">Cancelar</button></div>`:''}
  ${C.section('Timers rápidos',`<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${QUICK.map((q,i)=>`<div class="q-tile" role="button" tabindex="0" data-act="sheet" data-arg="quick:${i}" aria-label="Configurar ${q.label}, ${qcfg(q)}" style="${i===4?'grid-column:span 2':''}"><span class="q-t"><b>${q.label}</b><span class="a-num">${qcfg(q)}</span></span><button data-act="quickstart" data-arg="${i}" aria-label="Iniciar ${q.label} agora" style="width:40px;height:40px;border-radius:50%;border:0;background:var(--c-accentSoft);color:var(--c-accent);display:grid;place-items:center;cursor:pointer;flex:none;margin:-4px -2px">${I('play',15)}</button></div>`).join('')}</div>`)}
  ${C.section('Meus treinos',`
   <div class="a-chips" style="margin-bottom:10px">${C.chip('Todos',S.hcFilter==='all','wf','all')}${C.chip('Favoritos',S.hcFilter==='fav','wf','fav')}${CATS.map(c=>C.chip(c,S.hcFilter===c,'wf',c)).join('')}</div>
   ${list.length?`<div class="a-grp">${list.map((w,wi)=>`<div class="w-row" ${S.org?'':`role="button" tabindex="0" data-act="go" data-arg="workout:${w.id}"`} aria-label="${w.name}, ${w.cat}, ${human(wDur(w))}${w.fav?', favorito':''}">
     <div class="w-main"><div class="w-title">${w.fav?`<span style="color:#E8A400;vertical-align:-2px;margin-right:4px">${I('star',14,'fill="currentColor"')}</span>`:''}${w.name}</div><div class="w-meta a-num">${w.cat} · ${w.blocks.length} ${w.blocks.length>1?'blocos':'bloco'} · ${human(wDur(w))}</div>
       <div class="w-bar" aria-hidden="true">${segs(w).map(([p,d])=>`<i style="flex:${d};background:${t.phase[p]}"></i>`).join('')}</div></div>
     ${S.org?`<button class="a-ib" data-act="wmove" data-arg="${w.id}|-1" aria-label="Subir ${w.name}" ${wi===0?'disabled style="opacity:.3"':''}>${I('down',20,'style="transform:rotate(180deg)"')}</button><button class="a-ib" data-act="wmove" data-arg="${w.id}|1" aria-label="Descer ${w.name}" ${wi===list.length-1?'disabled style="opacity:.3"':''}>${I('down',20)}</button>`
       :`<button class="w-play" data-act="play" data-arg="${w.id}" aria-label="Iniciar ${w.name}">${I('play',18)}</button>`}</div>`).join('')}</div>`
   :`<div class="a-empty">${I('timer',36)}<b>${S.states.empty?'Nenhum treino ainda':'Nada nesse filtro'}</b>${S.states.empty?'Crie um treino com blocos ou comece por um timer rápido acima.':'Tente outro filtro.'}<div style="margin-top:14px">${C.btn('Criar treino','go','editor:new','primary','plus')}</div></div>`}`,
   {action:list.length>1||S.org?`<button class="a-link" data-act="organize" style="${S.org?'font-weight:700':''}">${S.org?'Concluir':'Organizar'}</button>`:''})}`;
  return {body};
};
ACT.wf=a=>{S.hcFilter=a;render()};
ACT.fav=id=>{const w=D.workouts.find(x=>x.id===id);w.fav=!w.fav;render()};
ACT.wsearch=()=>{S.wsOpen=!S.wsOpen;if(!S.wsOpen)S.search='';render();setTimeout(()=>{const e=document.getElementById('wsin');if(e)e.focus()},0)};
document.addEventListener('input',e=>{if(e.target.id==='wsin'){S.search=e.target.value.toLowerCase();render();const el=document.getElementById('wsin');if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length)}}});
ACT.wmove=a=>{const [id,d]=a.split('|');const i=D.workouts.findIndex(x=>x.id===id),j=i+ +d;if(j<0||j>=D.workouts.length)return;[D.workouts[i],D.workouts[j]]=[D.workouts[j],D.workouts[i]];render()};
ACT.organize=()=>{S.org=!S.org;render()};
/* Folha do timer rápido: total + linha do tempo como prévia, parâmetros em cartões com a cor da fase, Iniciar já com a duração. */
const QDEF=JSON.parse(JSON.stringify(QUICK));
const QDESC={INTERVAL:'Trabalho e descanso alternados',TABATA:'Alta intensidade, 20 s / 10 s',EMOM:'Uma série a cada minuto',AMRAP:'Máximo de rodadas no tempo',STOPWATCH:'Cronômetro livre, sem fim'};
SHEETS.quick=(t,i)=>{const q=QUICK[+i];S.qi=+i;const d=QDEF[+i];const changed=['prep','work','rest','sets'].some(k=>q[k]!==d[k]);
  const total=q.mode==='STOPWATCH'?null:q.prep+q.sets*q.work+Math.max(0,q.sets-1)*q.rest;
  const F=[['prep','Preparação',5,t.phase.prep]];if(q.mode!=='STOPWATCH')F.push(['work',q.mode==='AMRAP'?'Duração':'Trabalho',q.mode==='AMRAP'?60:5,t.phase.work]);
  if(q.mode==='INTERVAL'||q.mode==='TABATA')F.push(['rest','Descanso',5,t.phase.rest]);if(q.mode!=='AMRAP'&&q.mode!=='STOPWATCH')F.push(['sets','Séries',1,null]);
  const cols=F.length===4?2:F.length;
  const card=([k,lab,step,col])=>`<div style="background:var(--c-sunken);border-radius:16px;padding:12px 12px 10px;min-width:0">
    <div style="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--c-text2)">${col?`<i style="width:8px;height:8px;border-radius:2px;background:${col}"></i>`:`<span style="color:var(--c-text3)">${I('rotate',12)}</span>`}${lab}</div>
    <div class="a-num" style="font-size:24px;font-weight:700;letter-spacing:-.02em;margin:4px 0 8px">${k==='sets'?q[k]+'×':mmss(q[k])}</div>
    <div style="display:flex;gap:6px">${['-','+'].map(s=>`<button data-act="qstep" data-arg="${k}|${step}|${s}" aria-label="${s==='+'?'Aumentar':'Diminuir'} ${lab.toLowerCase()}" style="flex:1;height:34px;border:0;border-radius:10px;background:var(--c-canvas);color:var(--c-accent);display:grid;place-items:center;cursor:pointer">${I(s==='+'?'plus':'minus',17)}</button>`).join('')}</div></div>`;
  return `<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px"><div><h3 style="margin:0">${q.label}</h3><div style="font-size:13px;color:var(--c-text2);margin-top:2px">${QDESC[q.mode]}</div></div>
    ${changed?`<button class="a-chip" data-act="qreset" data-arg="${i}" style="display:flex;gap:5px;align-items:center">${I('rotate',14)}Padrão</button>`:'<span class="a-chip" style="color:var(--c-text3);cursor:default">Última usada</span>'}</div>
  <div style="margin:16px 0 14px">${total!=null?`<div style="display:flex;align-items:baseline;justify-content:space-between"><span class="a-num" style="font-size:34px;font-weight:700;letter-spacing:-.03em">${mmss(total)}</span><span style="font-size:13px;color:var(--c-text2)">duração total</span></div>
    <div style="display:flex;height:8px;border-radius:4px;overflow:hidden;gap:1px;margin-top:8px" aria-hidden="true">${segs(quickPlan(q)).map(([p,dd])=>`<i style="flex:${dd};background:${t.phase[p]}"></i>`).join('')}</div>`
    :`<div style="font-size:15px;color:var(--c-text2)">Conta para cima até você parar.</div>`}</div>
  <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px">${F.map(card).join('')}</div>
  <div style="margin-top:18px">${C.btn(total!=null?`Iniciar · ${mmss(total)}`:'Iniciar','quickstart',i,'primary block','play')}</div>`};
ACT.qreset=i=>{Object.assign(QUICK[+i],JSON.parse(JSON.stringify(QDEF[+i])));render()};
ACT.qstep=a=>{const [k,step,dir]=a.split('|');const q=QUICK[S.qi];q[k]=Math.max(k==='sets'?1:0,q[k]+(dir==='+'?+step:-step));render()};
ACT.quickstart=i=>{const q=QUICK[+i];startPlan(quickPlan(q),q.label+' '+qcfg(q),true)};

/* ---------- DETALHE ---------- */
SCREENS.workout=t=>{const w=D.workouts.find(x=>x.id===S.route.id)||D.workouts[0];
  const total=wDur(w);
  const body=`${C.header('',{back:true,right:`<button class="a-ib" data-act="fav" data-arg="${w.id}" aria-pressed="${w.fav}" aria-label="${w.fav?'Remover dos':'Adicionar aos'} favoritos" style="color:${w.fav?'#E8A400':'var(--c-text)'}">${I('star',21,w.fav?'fill="currentColor"':'')}</button><button class="a-ib" aria-label="Editar" data-act="go" data-arg="editor:${w.id}">${I('edit',20)}</button><button class="a-ib" aria-label="Mais ações" data-act="sheet" data-arg="wmore:${w.id}">${I('more',22)}</button>`})}
  <div style="font-size:13px;color:var(--c-text2);font-weight:500">${w.cat}</div>
  <h1 style="font-size:30px;margin:2px 0 4px;letter-spacing:-.02em">${w.name}</h1>
  <div class="a-num" style="color:var(--c-text2)">${human(total)} · ${w.blocks.length} ${w.blocks.length>1?'blocos':'bloco'}</div>
  ${timeline(w,t)}
  ${C.section('Estrutura',`<div class="a-grp">${w.blocks.map((b,i)=>C.row({title:`${i+1}. ${b.name}`,sub:bsum(b),right:`<span class="a-val a-num">${mmss(blockDur(b))}</span>`})).join('')}</div>`)}
  ${C.section('Comportamento',`<div class="a-grp">${C.row({icon:'volume',title:'Som, voz e cores',sub:'Usando o padrão global',right:'<span class="a-val">Padrão</span>',chev:true,act:'go',arg:'editor:'+w.id})}</div>`)}
  ${C.section('Histórico deste treino',`<div class="a-grp">${C.row({title:'Seg., 23 nov. · 07:10',sub:'Concluído · 44 min de 46 min',right:`<span style="color:var(--c-success)">${I('check',18)}</span>`})}${C.row({title:'Qui., 19 nov. · 18:32',sub:'Parcial · 31 min de 46 min',right:`<span style="color:var(--c-warning)">◐</span>`})}</div>`,{action:C.demo()})}`;
  const dock=`<div style="flex:none;padding:10px 18px 26px;background:var(--c-canvas)">${C.btn('Iniciar treino','play',w.id,'primary block','play')}</div>`;
  return {body,dock,noTabs:true};
};
function bsum(b){return b.mode==='CONTINUOUS'?`Contínuo · ${mmss(b.work)}`:`${b.mode==='CIRCUIT'?'Circuito':'Intervalado'} · ${b.sets} × ${mmss(b.work)} / ${mmss(b.rest)}${b.cycles>1?` · ${b.cycles} ciclos`:''}`}
window.bsum=bsum;
function segs(w){const seg=[];w.blocks.forEach((b,bi)=>{if(b.prep)seg.push(['prep',b.prep]);if(b.mode==='CONTINUOUS')seg.push(['work',b.work]);else for(let c=0;c<b.cycles;c++){for(let s=0;s<b.sets;s++){seg.push(['work',b.work]);if(s<b.sets-1&&b.rest)seg.push(['rest',b.rest])}if(c<b.cycles-1&&b.cycleRest)seg.push(['rest',b.cycleRest])}if(bi<w.blocks.length-1&&b.blockRest)seg.push(['transition',b.blockRest])});return seg}
function timeline(w,t){const seg=segs(w);
  return `<div style="display:flex;height:10px;border-radius:6px;overflow:hidden;gap:1px;margin:16px 0 6px" aria-label="Linha do tempo do treino">${seg.map(([p,d])=>`<i style="flex:${d};background:${t.phase[p]}"></i>`).join('')}</div>
  <div style="display:flex;gap:12px;font-size:12px;color:var(--c-text2);flex-wrap:wrap">${[['prep','Preparação'],['work','Trabalho'],['rest','Descanso'],['transition','Transição']].map(([k,l])=>`<span style="display:flex;gap:5px;align-items:center"><i style="width:8px;height:8px;border-radius:2px;background:${t.phase[k]}"></i>${l}</span>`).join('')}</div>`}
window.timeline=timeline;
SHEETS.wmore=(t,id)=>`<h3>Treino</h3><div class="a-grp" style="margin-top:10px">${C.row({icon:'copy',title:'Duplicar',act:'dup',arg:id})}${C.row({icon:'share',title:'Exportar preset (.json)',act:'exp'})}${C.row({icon:'trash',title:'Excluir treino',danger:true,act:'sheet',arg:'wdel:'+id})}</div>`;
SHEETS.wdel=(t,id)=>C.confirm({icon:'trash',tone:'danger',title:'Excluir treino?',body:'O treino sai da lista. As sessões já feitas continuam no Histórico.',action:'wdel',arg:id,label:'Excluir treino'});
ACT.dup=id=>{const w=D.workouts.find(x=>x.id===id);const n=JSON.parse(JSON.stringify(w));n.id='w'+Date.now();n.name+=' (cópia)';D.workouts.push(n);S.sheet=null;snack('Treino duplicado');go('workout',{id:n.id})};
ACT.exp=()=>{S.sheet=null;snack('Preset exportado pela folha de compartilhamento');render()};
ACT.wdel=id=>{const i=D.workouts.findIndex(x=>x.id===id);const [w]=D.workouts.splice(i,1);S.sheet=null;S.stack=[];S.route={name:'workouts'};snack('Treino excluído',()=>D.workouts.splice(i,0,w));render(true)};

/* ---------- EDITOR ---------- */
let draft=null,dirty=false;
SCREENS.editor=t=>{
  if(!draft||draft._for!==S.route.id){const src=D.workouts.find(x=>x.id===S.route.id);draft=src?JSON.parse(JSON.stringify(src)):{id:null,name:'',cat:'Tabata',blocks:[{name:'Bloco 1',mode:'INTERVAL',prep:10,work:20,rest:10,sets:8,cycles:1,cycleRest:0,blockRest:0}]};draft._for=S.route.id;dirty=false;S.editorOpen=0;S.ovr=false}
  const w=draft;const isNew=!D.workouts.find(x=>x.id===S.route.id);
  const step=(bi,k,lab,inc,fmt)=>C.row({title:lab,right:C.stepper(w.blocks[bi][k],'bstep',`${bi}|${k}|${inc}`,fmt||mmss)});
  const blocks=w.blocks.map((b,i)=>{const open=S.editorOpen===i;
    const head=`<button class="a-row" data-act="bopen" data-arg="${i}" aria-expanded="${open}"><span class="a-row-t"><b>${i+1}. ${b.name}</b><small class="a-num">${bsum(b)}</small></span><span class="a-val a-num">${mmss(blockDur(b))}</span><span class="a-chev" style="transform:rotate(${open?90:0}deg);transition:transform .2s">${I('right',18)}</span></button>`;
    if(!open)return head;
    return head+`<div style="padding:4px 14px 14px;border-top:1px solid var(--c-line)"><div class="a-field" style="margin:12px 0 0"><label for="bn${i}">Nome do bloco</label><input id="bn${i}" class="a-input bname" data-i="${i}" value="${b.name.replace(/"/g,'&quot;')}"></div>
      <div style="margin:10px 0">${C.seg(['Contínuo','Intervalado','Circuito'],{CONTINUOUS:'Contínuo',INTERVAL:'Intervalado',CIRCUIT:'Circuito'}[b.mode],'bmode',String(i))}</div></div>
      ${step(i,'prep','Preparação',5)}${step(i,'work',b.mode==='CONTINUOUS'?'Duração':'Trabalho',b.mode==='CONTINUOUS'?60:5)}
      ${b.mode!=='CONTINUOUS'?step(i,'rest','Descanso entre séries',5)+step(i,'sets','Séries',1,v=>v)+step(i,'cycles','Ciclos',1,v=>v)+(b.cycles>1?step(i,'cycleRest','Descanso entre ciclos',15):''):''}
      ${b.mode==='CIRCUIT'?`<div style="padding:10px 14px;border-top:1px solid var(--c-line)"><div style="font-size:13px;color:var(--c-text2);margin-bottom:6px">Exercícios (1 por série)</div>${(b.ex||Array.from({length:b.sets},(_,k)=>'Exercício '+(k+1))).slice(0,b.sets).map((e,k)=>`<div style="padding:6px 0;font-size:15px;display:flex;gap:8px"><span class="a-num" style="color:var(--c-text3);width:18px">${k+1}</span>${e}</div>`).join('')}</div>`:''}
      ${i<w.blocks.length-1?step(i,'blockRest','Transição para o próximo bloco',15):''}
      <div style="display:flex;gap:6px;padding:10px 14px 14px;border-top:1px solid var(--c-line);flex-wrap:wrap">${i>0?C.btn('Subir','bmove',i+'|-1','tonal sm'):''}${i<w.blocks.length-1?C.btn('Descer','bmove',i+'|1','tonal sm'):''}${C.btn('Duplicar','bdup',i,'tonal sm','copy')}${w.blocks.length>1?C.btn('Remover','brm',i,'danger sm','trash'):''}</div>`}).join('');
  const ovr=S.ovr?`${C.row({title:'Voz (TTS)',sub:'Global: ativada',right:C.seg(['Global','Sim','Não'],'Global','noop')})}${C.row({title:'Pacote sonoro',sub:'Global: Apito Esportivo',right:'<span class="a-val">Global</span>',chev:true,act:'noop'})}${C.row({title:'Contagem regressiva',sub:'Global: 3 s',right:'<span class="a-val">Global</span>',chev:true,act:'noop'})}${C.row({title:'Ao terminar um bloco',sub:'Global: seguir automaticamente',right:'<span class="a-val">Global</span>',chev:true,act:'noop'})}${C.row({title:'Cores das fases',sub:'Global',right:'<span class="a-val">Global</span>',chev:true,act:'noop'})}`:'';
  const body=`<header class="a-hdr"><button class="a-btn plain" data-act="ecancel" style="padding:0 4px">Cancelar</button><div class="a-hdr-t" style="text-align:center"><h1>${isNew?'Novo treino':'Editar treino'}</h1></div><button class="a-btn plain" data-act="esave" style="padding:0 4px;font-weight:700">Salvar</button></header>
  <input id="ename" class="a-input" style="font-size:20px;font-weight:600;border:0;background:transparent;padding:0;height:40px" placeholder="Nome do treino" value="${w.name.replace(/"/g,'&quot;')}" aria-label="Nome do treino">
  <div class="a-chips" style="margin-top:6px">${['HIIT','Tabata','Calistenia','Musculação','Pular corda','Corrida','Alongamento','Funcional','Outros'].map(c=>C.chip(c,w.cat===c,'ecat',c)).join('')}</div>
  <div style="margin-top:18px;display:flex;justify-content:space-between;align-items:baseline"><span style="color:var(--c-text2);font-size:15px">Duração estimada</span><b class="a-num" style="font-size:20px">${mmss(wDur(w))}</b></div>
  ${timeline(w,t)}
  ${C.section('Blocos',`<div class="a-grp">${blocks}</div><div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">${C.btn('Contínuo','badd','CONTINUOUS','tonal sm','plus')}${C.btn('Intervalado','badd','INTERVAL','tonal sm','plus')}${C.btn('Circuito','badd','CIRCUIT','tonal sm','plus')}</div>`)}
  ${C.section('Comportamento deste treino',`<div class="a-grp">${C.row({title:'Personalizar som, voz e cores',sub:S.ovr?'Itens em “Global” seguem Ajustes':'Usando o padrão global de Ajustes',right:C.toggle(S.ovr,'ovr','','Personalizar comportamento')})}${ovr}</div>`)}
  <div style="height:20px"></div>`;
  return {body,noTabs:true};
};
function D_(){dirty=true}
ACT.bopen=i=>{S.editorOpen=S.editorOpen===+i?-1:+i;render()};
ACT.bstep=a=>{const [i,k,inc,dir]=a.split('|');const b=draft.blocks[+i];const min=k==='sets'||k==='cycles'?1:k==='work'?5:0;const max=k==='sets'||k==='cycles'?99:5940;b[k]=Math.max(min,Math.min(max,b[k]+(dir==='+'?+inc:-inc)));D_();render()};
ACT.bmode=a=>{const [i,m]=a.split('|');const b=draft.blocks[+i];b.mode={Contínuo:'CONTINUOUS',Intervalado:'INTERVAL',Circuito:'CIRCUIT'}[m];if(b.mode==='CONTINUOUS'&&b.work<60)b.work=300;D_();render()};
ACT.badd=m=>{draft.blocks.push(m==='CONTINUOUS'?{name:'Bloco '+(draft.blocks.length+1),mode:m,prep:5,work:600,rest:0,sets:1,cycles:1,cycleRest:0,blockRest:30}:{name:'Bloco '+(draft.blocks.length+1),mode:m,prep:5,work:30,rest:15,sets:4,cycles:2,cycleRest:30,blockRest:30});S.editorOpen=draft.blocks.length-1;D_();render()};
ACT.bdup=i=>{draft.blocks.splice(+i+1,0,JSON.parse(JSON.stringify(draft.blocks[+i])));draft.blocks[+i+1].name+=' (2)';S.editorOpen=+i+1;D_();render()};
ACT.brm=i=>{const [b]=draft.blocks.splice(+i,1);S.editorOpen=-1;D_();snack('Bloco removido',()=>{draft.blocks.splice(+i,0,b)});render()};
ACT.ecat=c=>{draft.cat=c;D_();render()};
ACT.ovr=()=>{S.ovr=!S.ovr;D_();render()};
document.addEventListener('input',e=>{if(e.target.id==='ename'&&draft){draft.name=e.target.value;dirty=true}if(e.target.classList.contains('bname')&&draft){draft.blocks[+e.target.dataset.i].name=e.target.value;dirty=true}});
ACT.bmove=a=>{const [i,d]=a.split('|').map(Number);const j=i+d;[draft.blocks[i],draft.blocks[j]]=[draft.blocks[j],draft.blocks[i]];S.editorOpen=j;dirty=true;render()};
ACT.ecancel=()=>{if(dirty){S.sheet='discard';render()}else{draft=null;ACT.back()}};
SHEETS.discard=()=>C.confirm({icon:'edit',tone:'danger',title:'Descartar alterações?',body:'As mudanças neste treino ainda não foram salvas.',action:'ediscard',label:'Descartar',cancel:'Continuar editando'});
ACT.ediscard=()=>{draft=null;dirty=false;S.sheet=null;ACT.back()};
ACT.esave=()=>{const w=draft;if(!w.name.trim())w.name='Treino personalizado';delete w._for;if(w.id){const i=D.workouts.findIndex(x=>x.id===w.id);D.workouts[i]=w}else{w.id='w'+Date.now();w.fav=false;D.workouts.push(w)}draft=null;dirty=false;S.stack.pop();S.route={name:'workout',id:w.id};snack('Treino salvo');render(true)};

/* ---------- plano de execução para o player ---------- */
function quickPlan(q){return {name:q.label,blocks:[q.mode==='STOPWATCH'?{name:'Cronômetro',mode:'CONTINUOUS',prep:q.prep,work:3600,rest:0,sets:1,cycles:1,cycleRest:0,blockRest:0,stopwatch:true}:{name:q.label,mode:q.sets>1?'INTERVAL':'CONTINUOUS',prep:q.prep,work:q.work,rest:q.rest,sets:q.sets,cycles:1,cycleRest:0,blockRest:0}]}}
window.quickPlan=quickPlan;
ACT.play=id=>{const w=D.workouts.find(x=>x.id===id);if(w){S.states.orphan=false;startPlan(w,w.name,false)}};
})();
