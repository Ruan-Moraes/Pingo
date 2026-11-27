/* Telas propostas: Player, Resumo, Histórico, Ajustes. */
(function(){
const {I,L,mmss,human,wDur}=K;
const st=document.createElement('style');st.textContent=`
.p-root{position:absolute;inset:0;display:flex;flex-direction:column;transition:background-color .18s ease;font-family:var(--f-app)}
.p-btn{border:0;border-radius:50%;display:grid;place-items:center;cursor:pointer;color:inherit;font:inherit}
.p-sec{border:0;border-radius:999px;height:44px;padding:0 14px;font:inherit;font-weight:700;font-size:15px;cursor:pointer;display:flex;gap:6px;align-items:center;font-variant-numeric:tabular-nums}
.p-lock{position:relative}
.p-lock::after{content:"";position:absolute;inset:-4px;border-radius:50%;border:3px solid currentColor;clip-path:inset(0 0 100% 0);opacity:0}
.p-lock.holding::after{opacity:1;animation:hold 1.5s linear forwards}
@keyframes hold{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0 0 0 0)}}
.cal{display:grid;grid-template-columns:repeat(7,1fr);gap:2px 0}
.cal button,.cal span.h{border:0;background:transparent;font:inherit;color:var(--c-text);display:flex;flex-direction:column;align-items:center;gap:3px;padding:4px 0 6px;cursor:pointer}
.cal span.h{font-size:12px;color:var(--c-text3);font-weight:600;cursor:default}
.cal .d{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-size:15px;font-variant-numeric:tabular-nums}
.cal .wb{width:20px;height:3px;border-radius:2px;background:var(--c-sunken);overflow:hidden}.cal .wb i{display:block;height:100%;background:var(--c-water)}
.cal .wd{width:6px;height:6px;border-radius:50%}
.cal button:disabled{opacity:.35;cursor:default}
.h-legend{display:flex;justify-content:center;gap:16px;font-size:12px;color:var(--c-text2);margin:10px 0 0;white-space:nowrap}
.h-legend span{display:flex;gap:6px;align-items:center}
.h-sum{display:grid;grid-template-columns:1fr 1fr;background:var(--c-surface);border-radius:var(--r-l);margin-top:12px}
.h-sum > div{padding:14px;min-width:0}.h-sum > div + div{border-left:1px solid var(--c-line)}
.h-lab{display:flex;gap:6px;align-items:center;font-size:13px;color:var(--c-text2);font-weight:500}
.h-val{font-size:24px;font-weight:700;letter-spacing:-.02em;margin-top:6px;font-variant-numeric:tabular-nums;white-space:nowrap}
.h-sub{font-size:13px;color:var(--c-text2);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.h-bar{height:4px;border-radius:2px;background:var(--c-sunken);margin-top:10px;overflow:hidden}.h-bar i{display:block;height:100%;border-radius:2px}
.tagd{font-size:12px;font-weight:600;color:var(--c-accent);background:var(--c-accentSoft);padding:3px 9px;border-radius:999px}
`;document.head.appendChild(st);

/* ---------- PLAYER ---------- */
function buildSteps(w){const out=[];w.blocks.forEach((b,bi)=>{const base={block:bi,blocks:w.blocks.length,cycles:b.cycles,sets:b.sets};
  if(b.prep)out.push({...base,phase:'prep',title:b.name,dur:b.prep,cycle:0,set:0});
  if(b.mode==='CONTINUOUS'){out.push({...base,phase:'work',title:b.name,dur:b.work,cycle:0,set:0,sw:b.stopwatch});}
  else for(let c=0;c<b.cycles;c++){for(let s=0;s<b.sets;s++){out.push({...base,phase:'work',title:b.ex?b.ex[s%b.ex.length]:b.name,dur:b.work,cycle:c,set:s});if(s<b.sets-1&&b.rest)out.push({...base,phase:'rest',title:'Descanso',dur:b.rest,cycle:c,set:s})}if(c<b.cycles-1&&b.cycleRest)out.push({...base,phase:'rest',title:'Descanso entre ciclos',dur:b.cycleRest,cycle:c,set:b.sets-1})}
  if(bi<w.blocks.length-1&&b.blockRest)out.push({...base,phase:'transition',title:'Próximo: '+w.blocks[bi+1].name,dur:b.blockRest,cycle:b.cycles-1,set:b.sets-1})});return out}
window.startPlan=(w,name,quick)=>{stopTick();const steps=buildSteps(w);S.player={w,name,quick,steps,i:0,rem:steps[0].dur,state:'RUNNING',locked:false,water:0,active:0,planned:steps.reduce((s,x)=>s+x.dur,0)};
  go('player');S.ticking=setInterval(tick,100)};
function tick(){const p=S.player;if(!p||p.state!=='RUNNING')return;const dt=.1*S.speed;p.active+=dt;const cur=p.steps[p.i];
  if(cur.sw){p.rem+=dt;}else{p.rem-=dt;if(p.rem<=0)advance(1)}
  if(S.route.name==='player')paintPlayer()}
function advance(d){const p=S.player;const n=p.i+d;if(n>=p.steps.length){finish('Concluído');return}p.i=Math.max(0,n);p.rem=p.steps[p.i].sw?0:p.steps[p.i].dur;render()}
function finish(status){const p=S.player;stopTick();p.state='DONE';p.status=status;S.stack=[];S.route={name:'summary'};render(true)}
function paintPlayer(){const c=document.getElementById('pclock');if(!c){render();return}const p=S.player;c.textContent=mmss(p.rem);const tot=document.getElementById('ptotal');if(tot){const left=p.rem+p.steps.slice(p.i+1).reduce((s,x)=>s+x.dur,0);tot.textContent=mmss(left)}
  const bar=document.getElementById('pbar');if(bar){const done=p.steps.slice(0,p.i).reduce((s,x)=>s+x.dur,0)+(p.steps[p.i].dur-p.rem);bar.style.width=Math.min(100,done/p.planned*100)+'%'}}
const PH={prep:['PREPARAÇÃO','hourglass'],work:['TRABALHO','flame'],rest:['DESCANSO','droplet'],transition:['TRANSIÇÃO','right']};
SCREENS.player=t=>{const p=S.player;if(!p)return{body:''};const cur=p.steps[p.i],nx=p.steps[p.i+1];const bg=t.phase[cur.phase];const fg=K.onColor(bg);const soft=K.alpha(fg,.16);
  const left=p.rem+p.steps.slice(p.i+1).reduce((s,x)=>s+x.dur,0);
  const workSteps=p.steps.filter(s=>s.block===cur.block&&s.cycle===cur.cycle&&s.phase==='work');
  const showWater=cur.phase==='rest'||cur.phase==='transition'||p.state==='PAUSED';
  const ctrl=p.locked?`<div style="margin:0 18px 34px;padding:16px;border-radius:16px;background:${soft};text-align:center;font-weight:600">Controles travados<br><span style="font-weight:500;opacity:.85;font-size:15px">Segure o cadeado por 1,5 s para destravar</span></div>`
  :`<div style="display:flex;gap:8px;justify-content:center;margin-bottom:18px;flex-wrap:wrap">
     ${cur.sw?'':`<button class="p-sec" style="background:${soft};color:${fg}" data-act="padj" data-arg="-10" aria-label="Menos 10 segundos">−10s</button><button class="p-sec" style="background:${soft};color:${fg}" data-act="padj" data-arg="10" data-hold="padj" data-harg="30" aria-label="Mais 10 segundos; segure para mais 30">+10s</button>`}
     <button class="p-sec" style="background:${soft};color:${fg}" data-act="prestart" aria-label="Reiniciar etapa">${I('rotate',17)}</button>
     ${showWater?`<button class="p-sec" style="background:${fg};color:${bg}" data-act="pwater">${I('droplet',17)}+750 ml</button>`:''}
   </div>
   <div style="display:flex;align-items:center;justify-content:center;gap:28px;margin-bottom:30px">
     <button class="p-btn" style="width:64px;height:64px;background:${soft}" data-act="pnav" data-arg="-1" aria-label="Etapa anterior">${I('back',26)}</button>
     <button class="p-btn" style="width:92px;height:92px;background:${fg};color:${bg}" data-act="ppause" aria-label="${p.state==='RUNNING'?'Pausar':'Retomar'}">${I(p.state==='RUNNING'?'pause':'play',38)}</button>
     <button class="p-btn" style="width:64px;height:64px;background:${soft}" data-act="pnav" data-arg="1" aria-label="Próxima etapa">${I('fwd',26)}</button>
   </div>`;
  if(S.land){const lockBtn=`<button class="p-btn p-lock" style="width:44px;height:44px;background:${p.locked?fg:soft};color:${p.locked?bg:fg}" ${p.locked?'data-hold="unlock" data-ms="1500"':'data-act="lock"'} aria-label="${p.locked?'Segure para destravar':'Travar toques'}">${I(p.locked?'lock':'unlock',20)}</button>`;
   return {full:`<div class="p-root" style="background:${bg};color:${fg};flex-direction:row">
    <div style="flex:1.3;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 8px 0 60px;text-align:center;min-width:0">
     <div style="display:flex;gap:6px;align-items:center;font-weight:800;letter-spacing:.08em;font-size:13px;padding:5px 11px;border-radius:999px;background:${soft}">${I(PH[cur.phase][1],15)}${p.state==='PAUSED'?'PAUSADO':PH[cur.phase][0]}</div>
     <div style="font-size:20px;font-weight:700;margin-top:8px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${cur.title}</div>
     <div id="pclock" class="a-num" style="font-size:132px;font-weight:800;letter-spacing:-.04em;line-height:1">${mmss(p.rem)}</div>
     ${cur.sets>1?`<div class="a-num" style="font-size:20px;font-weight:700;margin-top:2px">Série ${cur.set+1} <span style="opacity:.7">de ${cur.sets}</span>${cur.cycles>1?`<span style="opacity:.7;font-weight:500;font-size:15px"> · ciclo ${cur.cycle+1}/${cur.cycles}</span>`:''}</div>`:''}
    </div>
    <div style="flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:18px 22px 18px 0;min-width:0">
     <div style="display:flex;align-items:center;gap:8px"><button class="p-btn" style="width:44px;height:44px;background:${soft};${p.locked?'visibility:hidden':''}" data-act="pend" aria-label="Encerrar treino">${I('x',22)}</button><div style="flex:1;min-width:0;text-align:center"><div style="font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${p.name}</div><div class="a-num" style="font-size:13px;opacity:.85">restam <span id="ptotal">${mmss(left)}</span></div></div>${lockBtn}</div>
     <div style="font-size:15px;opacity:.9;text-align:center">${nx?`A seguir: <b>${nx.title}</b> · ${mmss(nx.dur)}`:'Última etapa'}</div>
     <div style="transform:scale(.88);transform-origin:50% 100%;margin:-10px -18px -26px">${ctrl}</div>
    </div></div>`}}
  const full=`<div class="p-root" style="background:${bg};color:${fg}">
   <div class="a-status"><span>9:41</span><span style="letter-spacing:2px">●●● ▮</span></div>
   <div style="display:flex;align-items:center;gap:8px;padding:4px 14px">
     <button class="p-btn" style="width:44px;height:44px;background:${soft};${p.locked?'visibility:hidden':''}" data-act="pend" aria-label="Encerrar treino">${I('x',22)}</button>
     <div style="flex:1;text-align:center;min-width:0"><div style="font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${p.name}</div><div class="a-num" style="font-size:13px;opacity:.85">restam <span id="ptotal">${mmss(left)}</span></div></div>
     <button class="p-btn p-lock" style="width:44px;height:44px;background:${p.locked?fg:soft};color:${p.locked?bg:fg}" ${p.locked?'data-hold="unlock" data-ms="1500"':'data-act="lock"'} aria-label="${p.locked?'Segure para destravar':'Travar toques'}">${I(p.locked?'lock':'unlock',20)}</button>
   </div>
   <div style="margin:10px 18px 0;height:4px;border-radius:2px;background:${soft};overflow:hidden"><i id="pbar" style="display:block;height:100%;background:${fg};width:0"></i></div>
   <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 18px;text-align:center">
     <div style="display:flex;gap:6px;align-items:center;font-weight:800;letter-spacing:.08em;font-size:15px;padding:6px 12px;border-radius:999px;background:${soft}">${I(PH[cur.phase][1],16)}${p.state==='PAUSED'?'PAUSADO':PH[cur.phase][0]}</div>
     <div style="font-size:24px;font-weight:700;margin-top:14px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${cur.title}</div>
     <div id="pclock" class="a-num" style="font-size:112px;font-weight:800;letter-spacing:-.04em;line-height:1;margin:6px 0 2px">${mmss(p.rem)}</div>
     ${cur.sets>1?`<div class="a-num" style="font-size:24px;font-weight:700">Série ${cur.set+1} <span style="opacity:.7">de ${cur.sets}</span></div>
       <div style="display:flex;gap:4px;margin:10px 0 4px">${workSteps.map((s,k)=>`<i style="width:${Math.max(10,Math.min(28,220/workSteps.length))}px;height:6px;border-radius:3px;background:${k<cur.set||(k===cur.set&&cur.phase!=='work')?fg:k===cur.set?K.alpha(fg,.6):soft}"></i>`).join('')}</div>`:''}
     <div class="a-num" style="font-size:15px;opacity:.85;margin-top:4px">${cur.blocks>1?`Bloco ${cur.block+1}/${cur.blocks}`:''}${cur.cycles>1?` · Ciclo ${cur.cycle+1}/${cur.cycles}`:''}</div>
     <div style="margin-top:14px;font-size:17px;opacity:.9">${nx?`A seguir: <b>${nx.title}</b> · ${mmss(nx.dur)}`:'Última etapa'}</div>
     ${p.water?`<div style="margin-top:6px;font-size:15px;opacity:.85">${L(p.water)} de água nesta sessão</div>`:''}
   </div>
   ${ctrl}
  </div>`;
  return {full};
};
ACT.ppause=()=>{const p=S.player;if(p.state==='RUNNING'){p.state='PAUSED';p.pausedAt=Date.now()}else{p.state='RUNNING';p.totalPaused=(p.totalPaused||0)+Math.round((Date.now()-(p.pausedAt||Date.now()))/1000)}render()};
ACT.pnav=d=>advance(+d);
ACT.padj=s=>{const p=S.player;p.rem=Math.max(1,p.rem+ +s);p.steps[p.i].dur=Math.max(1,p.steps[p.i].dur+ +s);render()};
ACT.prestart=()=>{const p=S.player;p.rem=p.steps[p.i].dur;render()};
ACT.pwater=()=>{const p=S.player;p.water+=750;addLog(750,'Água',1);render()};
ACT.lock=()=>{S.player.locked=true;render()};
ACT.unlock=()=>{S.player.locked=false;render()};
ACT.pend=()=>{const p=S.player;p.prev=p.state;p.state='PAUSED';S.sheet='pend';render()};
/* Encerrar treino: mostra o que será salvo, continuar é a ação principal, salvar parcial é secundária
   e descartar fica discreto com confirmação em dois toques. Regra atual mantida: parcial só com ≥ 5 s ativos. */
SHEETS.pend=()=>{const p=S.player;const works=p.steps.filter(s=>s.phase==='work').length;const done=p.steps.slice(0,p.i).filter(s=>s.phase==='work').length;
  const pct=Math.min(1,p.active/p.planned);const canSave=p.active>=5;const conf=S.pendConfirm;
  const stat=(v,l)=>`<div><div class="a-num" style="font-size:20px;font-weight:700;letter-spacing:-.01em">${v}</div><div style="font-size:13px;color:var(--c-text2)">${l}</div></div>`;
  return `<div style="display:flex;align-items:center;gap:12px;margin-bottom:14px"><span class="a-tile" style="width:42px;height:42px;border-radius:10px;background:var(--c-sunken);color:var(--c-text)">${I('pause',18)}</span><div><h3 style="margin:0">Treino pausado</h3><div style="font-size:13px;color:var(--c-text2)">${p.name}</div></div></div>
  <div style="background:var(--c-sunken);border-radius:var(--r-l);padding:14px">
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${stat(mmss(p.active),'ativos')}${stat(`${done}/${works}`,'séries')}${stat(Math.round(pct*100)+'%','do plano')}</div>
    <div style="height:4px;border-radius:2px;background:var(--c-canvas);margin-top:12px;overflow:hidden"><i style="display:block;height:100%;width:${pct*100}%;background:var(--c-workout)"></i></div>
  </div>
  <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px">
    ${C.btn('Continuar treino','presume','','primary block','play')}
    ${canSave?C.btn('Encerrar e salvar parcial','psave','','tonal block','check'):`<div style="text-align:center;font-size:13px;color:var(--c-text3);padding:8px 0">Menos de 5 s de atividade: não há progresso para salvar.</div>`}
    <button data-act="pdiscard" style="border:0;background:${conf?'var(--c-dangerSoft)':'transparent'};color:var(--c-danger);font:inherit;font-weight:600;font-size:15px;height:44px;border-radius:var(--r-m);cursor:pointer;transition:background .15s">${conf?'Toque de novo para descartar':'Descartar treino'}</button>
  </div>`};
ACT.presume=()=>{S.pendConfirm=false;S.player.state='RUNNING';S.sheet=null;render()};
ACT.psave=()=>{S.pendConfirm=false;S.sheet=null;finish('Parcial')};
let pendT;
ACT.pdiscard=()=>{if(!S.pendConfirm){S.pendConfirm=true;clearTimeout(pendT);pendT=setTimeout(()=>{S.pendConfirm=false;if(S.sheet==='pend')render()},3000);render();return}S.pendConfirm=false;stopTick();S.sheet=null;S.player=null;S.stack=[];S.route={name:'workouts'};snack('Sessão descartada');render(true)};

/* ---------- RESUMO ---------- */
/* Resumo pós-treino: resultado em um cartão, estrutura feita, impacto na semana e reposição de água como ação clara. */
SCREENS.summary=t=>{const p=S.player||{name:'Tabata Clássico',active:241,planned:240,water:0,status:'Concluído',steps:[],w:D.workouts[0],totalPaused:0};
  const mins=Math.max(1,Math.round(p.active/60));const bonus=Math.round(mins*12/50)*50||100;const part=p.status==='Parcial';
  const works=p.steps.filter(s=>s.phase==='work').length||8;const done=part?p.steps.slice(0,p.i).filter(s=>s.phase==='work').length:works;
  const pct=Math.min(100,Math.round(p.active/p.planned*100));const now=new Date();const hhmm=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
  const week=D.week.map(w=>w.s==='today'?{...w,s:'done'}:w);const wdone=week.filter(w=>w.s==='done').length;
  const stat=(v,l,s)=>`<div style="min-width:0"><div style="font-size:13px;color:var(--c-text2)">${l}</div><div class="a-num" style="font-size:24px;font-weight:700;letter-spacing:-.02em;margin-top:2px">${v}</div>${s?`<div class="a-num" style="font-size:12px;color:var(--c-text3);white-space:nowrap">${s}</div>`:''}</div>`;
  const body=`<div style="text-align:center;padding:22px 0 6px">
     <span class="${part?'':'pulse'}" style="display:inline-grid;place-items:center;width:64px;height:64px;border-radius:50%;background:${part?'rgba(245,179,66,.16)':'var(--c-workoutSoft)'};color:${part?'var(--c-warning)':'var(--c-workout)'}">${I(part?'pause':'check',30)}</span>
     <h1 style="font-size:24px;margin:12px 0 2px;letter-spacing:-.01em">${part?'Progresso salvo':'Treino concluído'}</h1>
     <div style="color:var(--c-text2);font-size:15px">${p.name} · hoje, ${hhmm}</div></div>
  <div class="st-hero" style="margin-top:14px;background:var(--c-surface)">
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">${stat(mmss(p.active),'Tempo ativo',`de ${mmss(p.planned)}`)}${stat(`${done}/${works}`,'Séries',part?'parcial':'todas')}${stat(pct+'%','Do plano',p.totalPaused?`pausa ${mmss(p.totalPaused)}`:'sem pausas')}</div>
    <div style="height:4px;border-radius:2px;background:var(--c-sunken);margin-top:14px;overflow:hidden"><i style="display:block;height:100%;width:${pct}%;background:${part?'var(--c-warning)':'var(--c-workout)'}"></i></div>
    ${p.w?`<div style="margin-top:12px">${window.timeline(p.w,t).split('<div style="display:flex;gap:12px')[0].replace('margin:16px 0 6px','margin:0')}</div>`:''}
    ${p.water?`<div style="display:flex;gap:6px;align-items:center;margin-top:12px;font-size:13px;color:var(--c-text2)"><span style="color:var(--c-water)">${I('droplet',14)}</span>${L(p.water)} de água durante o treino</div>`:''}
  </div>
  ${C.section('Sua semana',`<div class="st-hero" style="background:var(--c-surface)"><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px"><span><b class="a-num" style="font-size:20px">${part&&S.set.criteria==='100% concluído'?wdone-1:wdone}</b><span style="color:var(--c-text2)"> de ${D.weekTarget} treinos</span></span><span style="font-size:13px;color:var(--c-text2);display:flex;gap:4px;align-items:center">${I('flame',14)} ${D.streakWorkout+1} dias seguidos</span></div>
    <div style="display:flex;justify-content:space-between">${week.map((w,i)=>{const isT=D.week[i].s==='today';const fill=w.s==='done'?t.workout:'transparent';return `<span style="display:flex;flex-direction:column;align-items:center;gap:5px;font-size:12px;color:${isT?'var(--c-text)':'var(--c-text3)'};font-weight:${isT?700:500}">${w.d}<span class="${isT&&!part?'pulse':''}" style="width:26px;height:26px;border-radius:50%;border:2px solid ${w.s==='done'?t.workout:t.line};background:${fill};display:grid;place-items:center;color:${K.onColor(t.workout)}">${w.s==='done'?I('check',13):w.s==='rest'?`<span style="color:var(--c-text3);display:grid">${I('moon',12)}</span>`:''}</span></span>`}).join('')}</div></div>`,{action:C.demo()})}
  ${C.section('Hidratação',`<div class="st-hero" style="background:var(--c-surface);display:flex;align-items:center;gap:12px">
    <span class="a-tile" style="width:42px;height:42px;border-radius:12px;background:var(--c-waterSoft);color:var(--c-water)">${I(S.bonusApplied?'check':'droplet',20)}</span>
    <div style="flex:1;min-width:0"><b style="font-size:15px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${S.bonusApplied?`+${L(bonus)} na meta`:'Repor água'}</b><span style="font-size:13px;color:var(--c-text2);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${S.bonusApplied?`Meta agora ${L(goal()+bonus)}`:`Sugestão ACSM · ${mins} min`}</span></div>
    ${S.bonusApplied?`<button class="a-btn plain sm" data-act="bonusundo">Desfazer</button>`:C.btn('+'+L(bonus),'bonus','','tonal sm','plus')}</div>`)}
  ${p.quick?`<div style="margin-top:10px">${C.btn('Salvar como treino','savequick','','plain block','plus')}</div>`:''}`;
  const dock=`<div style="flex:none;padding:10px 18px 26px">${C.btn('Concluir','sumdone','','primary block')}</div>`;
  return {body,dock,noTabs:true}};
ACT.bonusundo=()=>{S.bonusApplied=false;render()};

ACT.bonus=()=>{S.bonusApplied=true;render()};
ACT.savequick=()=>{const p=S.player;const w=JSON.parse(JSON.stringify(p.w));w.id='w'+Date.now();w.name=p.name;w.cat='HIIT';w.fav=false;D.workouts.push(w);p.quick=false;snack('Salvo em Meus treinos');render()};
ACT.sumdone=()=>{S.bonusApplied=false;S.player=null;S.stack=[];S.route={name:'today'};render(true)};

/* ---------- HISTÓRICO ---------- */
const HD={};for(let d=1;d<=25;d++){const r=(d*37)%11;HD[d]={water:d===25?null:[1,1,.8,1,.6,1,1,.95,1,.4,1][r],w:[1,3,8,11,13,15,17,18,20,23].includes(d)?(d===19||d===13?'partial':'met'):[7,14,21].includes(d)?'rest':null}}
window.HD=HD;
SCREENS.history=t=>{const tabs=C.seg(['Calendário','Tendências'],S.histTab==='cal'?'Calendário':'Tendências','htab');
  const body=`${C.header('Histórico',{large:true})}${tabs}${S.histTab==='cal'?calView(t):trendView(t)}`;return {body}};
ACT.htab=v=>{S.histTab=v==='Calendário'?'cal':'trend';render()};
ACT.hday=d=>{S.histDay=+d;render()};
/* Calendário com navegação real entre outubro e novembro (dados de exemplo). Chave do dia: novembro = d, outubro = 100 + d. */
const MONTHS=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const MABR=['jan.','fev.','mar.','abr.','mai.','jun.','jul.','ago.','set.','out.','nov.','dez.'];
for(let d=1;d<=31;d++){const r=(d*29)%13;HD[100+d]={water:[1,1,.7,1,.9,1,.5,1,1,.85,1,1,.6][r],w:[2,5,6,9,12,14,16,19,22,26,28,30].includes(d)?(d===16||d===26?'partial':'met'):[4,11,18,25].includes(d)?'rest':null}}
const kM=k=>k>100?9:10,kD=k=>k%100;
function dlabel(k){return `${kD(k)} de ${MABR[kM(k)]}`}
window.dlabel=dlabel;
S.hm=10;
ACT.hmonth=d=>{S.hm=Math.max(9,Math.min(10,S.hm+ +d));S.histDay=S.hm===10?25:115;render()};
ACT.htoday=()=>{S.hm=10;S.histDay=25;render()};
function calView(t){const M=S.hm,base=M===9?100:0,nd=M===9?31:30,off=(new Date(2026,M,1).getDay()+6)%7;const days=['S','T','Q','Q','S','S','D'];let cells='';for(let i=0;i<off;i++)cells+='<span></span>';
  for(let d=1;d<=nd;d++){const key=base+d;const h=HD[key]||{};const fut=M===10&&d>25;const sel=key===S.histDay,isT=M===10&&d===25;const wp=isT?consumed()/goal():(h.water||0);
    const dot=h.w==='met'?`<i class="wd" style="background:var(--c-workout)"></i>`:h.w==='partial'?`<i class="wd" style="box-shadow:inset 0 0 0 1.5px var(--c-workout)"></i>`:h.w==='rest'?`<span style="color:var(--c-text3);height:6px;display:grid;place-items:center">${I('moon',9)}</span>`:`<i class="wd"></i>`;
    const st=[wp>=1?'meta de água atingida':wp>0?`${Math.round(wp*100)}% da água`:'',h.w==='met'?'treino feito':h.w==='partial'?'treino parcial':h.w==='rest'?'descanso':''].filter(Boolean).join(', ');
    cells+=`<button data-act="hday" data-arg="${key}" ${fut?'disabled':''} aria-label="${d} de ${MONTHS[M]}${st?', '+st:''}" aria-pressed="${sel}"><span class="d" style="${sel?`background:var(--c-accent);color:var(--c-onAccent);font-weight:700`:isT?`box-shadow:inset 0 0 0 1.5px var(--c-accent);font-weight:700`:''}">${d}</span>${fut?'<i class="wb"></i><i class="wd"></i>':`<i class="wb"><i style="width:${Math.min(100,wp*100)}%;${wp>=1?'':'opacity:.55'}"></i></i>${dot}`}</button>`}
  const h=HD[S.histDay]||{};const dd=new Date(2026,kM(S.histDay),kD(S.histDay));
  const wml=dayWater(S.histDay);
  return `<div style="display:flex;align-items:center;justify-content:space-between;margin:18px 0 8px"><button class="a-ib" data-act="hmonth" data-arg="-1" aria-label="Mês anterior" ${M===9?'disabled style="opacity:.3"':''}>${I('left',20)}</button><b style="font-size:17px">${MONTHS[M]} de 2026</b><div style="display:flex;align-items:center">${S.histDay!==25?`<button class="a-link" data-act="htoday" style="margin-right:2px">Hoje</button>`:''}<button class="a-ib" data-act="hmonth" data-arg="1" aria-label="Próximo mês" ${M===10?'disabled style="opacity:.3"':''}>${I('right',20)}</button></div></div>
  <div class="cal">${days.map(d=>`<span class="h">${d}</span>`).join('')}${cells}</div>
  <div class="h-legend" aria-label="Legenda"><span><i style="width:14px;height:3px;border-radius:2px;background:var(--c-water)"></i>Água</span><span><i style="width:7px;height:7px;border-radius:50%;background:var(--c-workout)"></i>Treino</span><span><i style="width:7px;height:7px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--c-workout)"></i>Parcial</span><span>${I('moon',12)}Descanso</span></div>
  ${(()=>{const isT=S.histDay===25;const wd=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'][dd.getDay()];
    const g=dayGoal(S.histDay);const pct=Math.round(wml/g*100);const met=wml>=g;
    const W={met:['Concluído','Full Body 45 · 44 min','check','var(--c-workout)'],partial:['Parcial','31 de 46 min','timer','var(--c-workout)'],rest:['Descanso','Sequência mantida','moon','var(--c-text2)']}[h.w]||['Sem treino','Nenhuma sessão','timer','var(--c-text3)'];
    return `<div style="margin-top:24px;display:flex;align-items:center;justify-content:space-between;gap:8px"><h2 style="font-size:20px;margin:0;font-weight:700;letter-spacing:-.01em">${wd}, ${kD(S.histDay)} de ${MONTHS[kM(S.histDay)]}</h2>${isT?'<span class="tagd">Hoje</span>':''}</div>
    <div class="h-sum">
     <div><div class="h-lab"><span style="color:var(--c-water)">${I('droplet',15)}</span>Água</div><div class="h-val">${L(wml)}</div><div class="h-sub" style="${met?'color:var(--c-success);font-weight:600':''}">${met?'Meta atingida':`${pct}% de ${L(g)}`}</div><div class="h-bar"><i style="width:${Math.min(100,pct)}%;background:${met?'var(--c-success)':'var(--c-water)'}"></i></div></div>
     <div><div class="h-lab"><span style="color:${W[3]}">${I(W[2],15)}</span>Treino</div><div class="h-val" style="${h.w?'':'color:var(--c-text2);font-weight:600;font-size:20px;padding-top:4px'}">${W[0]}</div><div class="h-sub">${W[1]}</div></div>
    </div>`})()}
  ${C.section('Registros',`
   <div class="a-grp">${h.w==='met'||h.w==='partial'?C.row({icon:'timer',title:'Full Body 45',sub:h.w==='met'?'Concluído · 44 min':'Parcial · 31 min',right:`<button class="a-ib" aria-label="Ações da sessão" data-act="sheet" data-arg="sdel">${I('more',20)}</button>`}):''}
    ${C.row({icon:'droplet',title:`${S.histDay===25?(S.states.fresh?0:D.logs.length):6} registros de água`,sub:'Toque para ver e editar',chev:true,act:'noop'})}</div>
   <div style="display:flex;gap:8px;margin-top:12px">${C.btn('Água','sheet','retro','tonal sm','plus')}${h.w==='met'||h.w==='partial'?'':C.btn(h.w==='rest'?'Remover descanso':'Descanso','rest','','tonal sm','moon')}</div>`)}`}

ACT.rest=()=>{const h=HD[S.histDay];h.w=h.w==='rest'?null:'rest';render()};
SHEETS.sdel=()=>`<h3>Sessão de treino</h3><div class="a-grp" style="margin-top:10px">${C.row({icon:'trash',title:'Excluir sessão',danger:true,act:'sheet',arg:'sdel2'})}</div>`;
SHEETS.sdel2=()=>C.confirm({icon:'trash',tone:'danger',title:'Excluir esta sessão?',body:'A sessão sai do histórico e pode mudar a sequência de treinos. Só dá para recuperar com um backup.',action:'sdo',label:'Excluir sessão'});
ACT.sdo=()=>{const h=HD[S.histDay];const old=h.w;h.w=null;S.sheet=null;snack('Sessão excluída',()=>{h.w=old});render()};
/* Água retroativa: data em chip no cabeçalho, total do dia ao vivo, recipientes em grade (mesmo padrão da barra de Hoje).
   A folha fica aberta para registrar vários itens; “Concluir” fecha. */
const DAYW=['dom.','seg.','ter.','qua.','qui.','sex.','sáb.'];
function dayWater(d){return d===25?consumed():Math.round((HD[d].water||0)*2900)}
function dayGoal(d){return d===25?goal():2900}
SHEETS.retro=()=>{const d=S.histDay,w=dayWater(d),g=dayGoal(d),p=Math.min(1,w/g),met=w>=g;
  return `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px"><h3 style="margin:0">Adicionar água</h3>
    <button class="a-chip" data-act="noop" aria-label="Alterar data" style="display:flex;gap:6px;align-items:center">${I('cal',15)}${DAYW[new Date(2026,kM(d),kD(d)).getDay()]} ${dlabel(d)}</button></div>
  <div style="background:var(--c-sunken);border-radius:var(--r-l);padding:12px 14px">
    <div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:13px;color:var(--c-text2)">Total do dia</span><span style="font-size:13px;${met?'color:var(--c-success);font-weight:600':'color:var(--c-text2)'}">${met?'Meta atingida':Math.round(p*100)+'% da meta'}</span></div>
    <div class="a-num" style="font-size:24px;font-weight:700;letter-spacing:-.02em;margin-top:2px">${L(w)} <span style="font-size:15px;font-weight:500;color:var(--c-text2)">de ${L(g)}</span></div>
    <div style="height:4px;border-radius:2px;background:var(--c-canvas);margin-top:10px;overflow:hidden"><i style="display:block;height:100%;width:${p*100}%;background:${met?'var(--c-success)':'var(--c-water)'};transition:width .3s"></i></div>
  </div>
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px">
   ${D.containers.map(c=>`<button data-act="retro" data-arg="${c.ml}" aria-label="Adicionar ${c.name}, ${L(c.ml)}" style="border:0;border-radius:16px;background:var(--c-waterSoft);color:var(--c-text);font:inherit;padding:12px 6px 10px;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer"><span style="color:var(--c-water)">${I(c.icon,22)}</span><b class="a-num" style="font-size:15px">+${L(c.ml)}</b><span style="font-size:12px;color:var(--c-text2)">${c.name}</span></button>`).join('')}
   <button data-act="retrocustom" style="border:0;border-radius:16px;background:var(--c-sunken);color:var(--c-text);font:inherit;padding:12px 6px 10px;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer"><span style="color:var(--c-accent)">${I('plus',22)}</span><b style="font-size:15px">Outro</b><span style="font-size:12px;color:var(--c-text2)">valor</span></button>
  </div>
  <div style="display:flex;align-items:center;gap:8px;margin-top:14px;font-size:13px;color:var(--c-text2)">${I('timer',15)}Registrado às <button class="a-link" data-act="noop" style="padding:0">12:00</button><span style="color:var(--c-text3)">· toque para mudar</span></div>
  <div style="margin-top:16px">${C.btn('Concluir','close','','primary block')}</div>`};
ACT.retroAdd=ml=>{const d=S.histDay;ml=+ml;if(d===25){addLog(ml);return}const h=HD[d];const old=h.water;h.water=Math.min(1.5,(h.water||0)+ml/2900);
  const w=dayWater(d),g=dayGoal(d);snack(`+${L(ml)} em ${dlabel(d)}`,()=>{h.water=old},{icon:'droplet',tone:'water',sub:w>=g?`Meta atingida · ${L(w)}`:`${L(w)} de ${L(g)} · ${Math.round(w/g*100)}%`})};
ACT.retro=ml=>{ACT.retroAdd(ml);render()};
ACT.retrocustom=()=>{S.retroDay=S.histDay;S.sheet='custom';render()};
const _close=ACT.close;ACT.close=()=>{S.retroDay=null;_close()};
/* Tendências: o período muda dados, rótulos e indicadores (dados de exemplo). */
function trendView(t){const per=S.period;const g=goal()/1000;let vals,labels,mins,mUnit,mMax,kpi;
  if(per==='30 dias'){vals=Array.from({length:30},(_,i)=>+(2.1+((i*37)%11)/10).toFixed(2));vals[29]=consumed()/1000;
    labels=vals.map((_,i)=>{const d=new Date(2026,9,27+i);return i%7===0?`${d.getDate()}/${d.getMonth()+1}`:''});
    mins=vals.map((_,i)=>[45,0,30,0,44,0,38][i%7]);mUnit='minutos por dia';mMax=60;kpi=[['Média de água','2,7 L','+3% vs. 30 dias antes'],['Tempo ativo','8 h 40 min','12 treinos']]}
  else if(per==='12 meses'){vals=[2.3,2.4,2.5,2.4,2.6,2.7,2.8,2.9,2.7,2.6,2.8,consumed()/1000];labels=['dez','jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov'];
    mins=[6,8,9,7,10,11,9,8,10,12,11,8];mUnit='horas por mês';mMax=14;kpi=[['Média de água','2,6 L','+9% vs. ano anterior'],['Tempo ativo','109 h','148 treinos']]}
  else{vals=[2.4,2.9,3.1,2.2,2.8,3.0,consumed()/1000];labels=['qui','sex','sáb','dom','seg','ter','qua'];mins=[45,0,30,0,44,0,0];mUnit='minutos por dia';mMax=50;kpi=[['Média de água','2,8 L','+6% vs. semana anterior'],['Tempo ativo','2 h 0 min','3 treinos']]}
  const W=320,H=140,max=3.6,n=vals.length,bw=W/n,gap=n>12?2:n>7?5:8;
  const bar=(v,i,m,c)=>`<rect x="${i*bw+gap/2}" y="${H-20-(v/m)*(H-30)}" width="${bw-gap}" height="${Math.max(0,(v/m)*(H-30))}" rx="${n>12?1.5:3}" fill="${c}"/>`;
  const lab=(l,i)=>l?`<text x="${i*bw+bw/2}" y="${H-4}" text-anchor="middle" font-size="11" fill="${t.text3}">${l}</text>`:'';
  const gy=H-20-(g/max)*(H-30);
  return `<div style="margin-top:14px">${C.seg(['7 dias','30 dias','12 meses'],per,'period')}</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px 10px;margin:18px 2px">${[...kpi,['Sequência de água',D.streakWater+' dias','recorde: 14 dias'],['Sequência de treino',D.streakWorkout+' dias','recorde: 9 dias']].map(([k,v,s])=>`<div><div style="color:var(--c-text2);font-size:13px">${k}</div><div class="a-num" style="font-size:24px;font-weight:700">${v}</div><div style="color:var(--c-text3);font-size:12px">${s}</div></div>`).join('')}</div>
  ${C.section(per==='12 meses'?'Média diária de água por mês':'Água por dia',`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Consumo de água, ${per}">${vals.map((v,i)=>bar(v,i,max,v>=g?t.water:K.alpha(t.water,.45))).join('')}${labels.map(lab).join('')}<line x1="0" x2="${W}" y1="${gy}" y2="${gy}" stroke="${t.text2}" stroke-dasharray="4 4" stroke-width="1"/><text x="${W-2}" y="${gy-4}" text-anchor="end" font-size="11" fill="${t.text2}">meta ${String(g).replace('.',',')} L</text></svg>`,{action:C.demo()})}
  ${C.section('Treino · '+mUnit,`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Treino em ${mUnit}, ${per}">${mins.map((v,i)=>bar(v,i,mMax,t.workout)).join('')}${labels.map(lab).join('')}</svg>`)}
  ${C.section('Treino × hidratação',`<div class="a-grp">${C.row({title:'Dias com treino',right:'<b class="a-num">3,1 L</b>'})}${C.row({title:'Dias sem treino',right:'<b class="a-num">2,5 L</b>'})}</div>`)}`}

ACT.period=v=>{S.period=v;render()};
S.period='7 dias';

/* ---------- AJUSTES ---------- */
const s=()=>S.set;
const NEWDOT=`<span role="img" aria-label="Proposta: já existe no modelo de dados, sem tela no app atual" style="width:7px;height:7px;border-radius:50%;background:var(--c-accent);flex:none"></span>`;
const PAGES={
 profile:{t:'Perfil e rotina',rows:()=>[['Nome','Marina'],['Peso','62 kg'],['Ano de nascimento','1993'],['Sexo fisiológico','Feminino'],['Rotina física','Moderadamente ativa'],['Acordar','06:30'],['Dormir','23:00'],['Virada do dia','Após dormir (recomendado)']].map(([a,b])=>C.row({title:a,right:`<span class="a-val">${b}</span>`,chev:true,act:'noop'})),note:'Salva ao sair de cada campo. Sem botão “Salvar”.'},
 goals:{t:'Metas',groups:()=>[
   ['Água',[C.row({title:'Meta diária',sub:s().goalMode==='auto'?'Calculada pelo perfil (EFSA/NAM, −20% alimentos)':'Definida manualmente',right:C.seg(['Auto','Manual'],s().goalMode==='auto'?'Auto':'Manual','gmode')}),
     s().goalMode==='manual'?C.row({title:'Valor',right:C.stepper(s().manualGoal,'mgoal','g',v=>L(v))}):C.row({title:'Sugestão atual',right:`<span class="a-val a-num">${L(D.goalBase)}</span>`,sub:'Ver cálculo',chev:true,act:'noop'}),
     C.row({title:'Bônus pós-treino (ACSM)',right:V(s().postWorkout),chev:true,act:'cycle',arg:'postWorkout|Perguntar no resumo|Adicionar automaticamente|Não ajustar'})]],
   ['Treino',[C.row({title:'Tipo de meta',right:V(s().goalType),chev:true,act:'cycle',arg:'goalType|Treinos por semana|Minutos por semana|Treinos por dia|Minutos por dia'}),C.row({title:'Alvo',right:C.stepper(s().goalTarget,'gtarget','t')}),
     C.row({title:'Sessão conta quando',right:V(s().criteria),chev:true,act:'cycle',arg:'criteria|80% do treino|100% concluído|15+ min efetivos'}),
     C.row({title:'Dias fixos de descanso',right:'<span class="a-val">Sáb</span>',chev:true,act:'noop'})]]]},
 hydration:{t:'Hidratação',note:'Itens com ponto colorido já existem no modelo de dados do app, mas ainda não têm tela.',groups:()=>[
   ['Lembretes',[C.row({title:'Lembretes',right:C.toggle(!S.states.remindersOff,'remtoggle','','Lembretes')}),
     `<div style="padding:12px 14px"><div style="font-size:17px;margin-bottom:10px">Estratégia</div>${C.seg(['Inteligente','Intervalo','Horários'],s().strategy,'setk','strategy')}<div style="font-size:13px;color:var(--c-text2);margin-top:8px">${{Inteligente:'Ajusta pelo consumo',Intervalo:'A cada intervalo fixo',Horários:'Horários escolhidos'}[s().strategy]}</div></div>`,
     s().strategy==='Horários'?`<div style="padding:10px 14px;display:flex;flex-wrap:wrap;gap:6px">${s().times.map(h=>`<span class="a-chip" style="display:flex;gap:4px;align-items:center">${h}<button class="a-ib" style="width:20px;height:20px" aria-label="Remover ${h}" data-act="rmtime" data-arg="${h}">${I('x',13)}</button></span>`).join('')}<button class="a-chip" data-act="addtime" style="color:var(--c-accent)">+ Horário</button></div>`:`<div style="padding:12px 14px"><div style="font-size:17px;margin-bottom:10px">Intervalo <span style="color:var(--c-text2);font-size:13px">(minutos)</span></div>${C.seg(['30','45','60','90','120'],String(s().interval),'ivlset','','minutos')}</div>`,
     C.row({title:'Parar ao atingir a meta',right:C.toggle(s().stopMet,'flip','stopMet')}),C.row({title:'Silenciar durante treinos',right:C.toggle(s().quietWorkout,'flip','quietWorkout')})]],
   ['Avançado',[C.row({title:'Dias ativos',sub:'Todos os dias',chev:true,act:'noop',right:NEWDOT}),C.row({title:'Horário silencioso',sub:'Além do período de sono',chev:true,act:'noop',right:NEWDOT}),C.row({title:'Mensagem personalizada',chev:true,act:'noop',right:NEWDOT}),C.row({title:'Enviar notificação de teste',act:'testnotif'})]],
   ['Registro',[C.row({title:'Recipientes',sub:D.containers.map(c=>c.name).join(', '),chev:true,act:'go',arg:'containers'}),C.row({title:'Tipos de bebida',sub:'Aplica fator de hidratação (café 90%…)',right:C.toggle(S.bev,'bevtoggle')}),C.row({title:'Taxa de suor',sub:'Para o bônus pós-treino',right:NEWDOT,chev:true,act:'noop'})]]]},
 timer:{t:'Treino e timer',groups:()=>[
   ['Padrões dos novos treinos',[C.row({title:'Preparação',right:C.stepper(10,'noop','x',mmss)}),C.row({title:'Descanso',right:C.stepper(15,'noop','x',mmss)}),C.row({title:'Contagem regressiva',sub:'Antes de cada etapa',right:C.seg(['0','3','5','10'],String(s().countdown),'setk','countdown')}),`<div style="padding:12px 14px"><div style="font-size:17px">Ao terminar um bloco</div><div style="font-size:13px;color:var(--c-text2);margin:2px 0 10px">Seguir sozinho ou esperar toque</div>${C.seg(['Automático','Confirmar'],s().blockEnd,'setk','blockEnd')}</div>`]],
   ['Som e voz',[C.row({title:'Pacote sonoro',right:V(s().sound),chev:true,act:'cycle',arg:'sound|Apito Esportivo|Gongo de Boxe|Harmônico Suave|Beeps Minimalistas|Silencioso'}),C.row({title:'Ouvir prévia',act:'noop',icon:'volume'}),C.row({title:'Voz (TTS offline)',right:C.toggle(s().voice,'flip','voice')}),C.row({title:'Velocidade da fala',right:C.stepper(s().ttsRate,'rate','r',v=>v.toFixed(1)+'×')}),C.row({title:'Com música tocando',right:V(s().music),chev:true,act:'cycle',arg:'music|Reduzir música|Misturar|Só vibrar'}),C.row({title:'Testar voz',act:'noop',icon:'volume'})]],
   ['Dispositivo',[C.row({title:'Vibração',right:C.toggle(s().vibration,'flip','vibration')}),C.row({title:'Manter tela acesa',right:C.toggle(s().awake,'flip','awake')})]],
   ['Diagnóstico',[C.row({title:'Notificações',sub:S.states.permDenied?'Lembretes e aviso de fim de treino não vão aparecer':'',right:S.states.permDenied?'<span class="a-val" style="color:var(--c-danger);font-weight:600">Bloqueadas</span>':'<span class="a-val" style="color:var(--c-success)">Permitidas</span>'}),C.row({title:'Vozes offline',right:'<span class="a-val">3 disponíveis</span>'}),C.row({title:'Abrir ajustes do sistema',act:'noop'})]]]},
 appearance:{t:'Aparência',custom:true},
 language:{t:'Idioma e unidades',groups:()=>[['',[C.row({title:'Idioma',right:V(s().lang),chev:true,act:'cycle',arg:'lang|Automático (Português)|Português|English|Español'}),C.row({title:'Volume',right:C.seg(['ml','L','fl oz'],s().volume,'setk','volume')}),C.row({title:'Peso',right:C.seg(['kg','lb'],s().weight,'setk','weight')}),C.row({title:'Semana começa',right:C.seg(['Segunda','Domingo'],s().firstDay,'setk','firstDay')})]]]},
 data:{t:'Dados e backup',groups:()=>[...(S.backupErr?[['',[`<div role="alert" style="display:flex;gap:12px;padding:14px;border-left:3px solid var(--c-danger)"><span style="color:var(--c-danger)">${I('alert',20)}</span><div style="flex:1"><b style="font-size:15px">Arquivo inválido ou corrompido</b><div style="font-size:13px;color:var(--c-text2);margin-top:2px">A verificação SHA-256 não confere. Seus dados atuais continuam intactos.</div></div><button class="a-ib" aria-label="Fechar aviso" data-act="berrx" style="width:32px;height:32px">${I('x',16)}</button></div>`]]]:[]),['Backup',[C.row({title:'Exportar backup completo',sub:S.lastBackup?`Último: ${S.lastBackup} · .json com SHA-256`:'Último: nunca · .json com verificação SHA-256',icon:'share',act:'bexport'}),C.row({title:'Restaurar de um backup',sub:'Escolher arquivo .json',icon:'db',act:'brestore'}),C.row({title:'Exportar histórico (CSV)',icon:'share',act:'noop'})]],
   ['Privacidade',[C.row({title:'100% offline',sub:'Nenhum dado sai do aparelho. Sem conta, sem anúncios.',icon:'check'})]],
   ['Zona de risco',[C.row({title:'Restaurar configurações padrão',danger:true,act:'sheet',arg:'danger:configurações'}),C.row({title:'Apagar histórico (mantém treinos)',danger:true,act:'sheet',arg:'danger:histórico'}),C.row({title:'Apagar todos os dados',danger:true,act:'sheet',arg:'danger:todos os dados'})]]]}
};
window.PAGES=PAGES;
ACT.bexport=()=>{S.lastBackup='hoje, 14:02';snack('Backup exportado',null,{icon:'check',tone:'success',sub:'hydrotempo-2026-11-25.json'});render()};
ACT.brestore=()=>{S.backupErr=true;render()};ACT.berrx=()=>{S.backupErr=false;render()};
ACT.setpage=id=>{S.sheet=null;go('set',{id})};
ACT.cycle=a=>{const [k,...opts]=a.split('|');const i=opts.indexOf(S.set[k]);S.set[k]=opts[(i+1)%opts.length];render()};
ACT.gmode=v=>{S.set.goalMode=v==='Auto'?'auto':'manual';render()};
ACT.mgoal=a=>{S.set.manualGoal=Math.max(1000,Math.min(5000,S.set.manualGoal+(a.endsWith('+')?100:-100)));render()};
ACT.gtarget=a=>{S.set.goalTarget=Math.max(1,Math.min(14,S.set.goalTarget+(a.endsWith('+')?1:-1)));render()};
ACT.rate=a=>{S.set.ttsRate=Math.round(Math.max(.5,Math.min(2,S.set.ttsRate+(a.endsWith('+')?.1:-.1)))*10)/10;render()};
ACT.bevtoggle=()=>{S.bev=!S.bev;render()};
ACT.testnotif=()=>snack('Notificação de teste enviada');
ACT.rmtime=h=>{S.set.times=S.set.times.filter(x=>x!==h);render()};
ACT.addtime=()=>{S.set.times.push('18:00');snack('Seletor de horário nativo abriria aqui');render()};
SHEETS.danger=(t,what)=>C.confirm({icon:'alert',tone:'danger',title:`Apagar ${what}?`,body:`Afeta ${what} neste aparelho e não pode ser desfeito. Se quiser guardar uma cópia, exporte um backup antes.`,action:'dangerdo',arg:what,label:`Apagar ${what}`});
ACT.dangerdo=w=>{S.sheet=null;snack(`${w[0].toUpperCase()+w.slice(1)} apagados`);render()};

/* Raiz de Ajustes: perfil → atalhos (liga/desliga mais usados) → grupos por contexto com valor atual à direita.
   Cor do ícone tem função: azul = água, verde = treino, destaque = aparência, neutro = geral. */
const TILE={water:{bg:'var(--c-waterSoft)',fg:'var(--c-water)'},work:{bg:'var(--c-workoutSoft)',fg:'var(--c-workout)'},acc:{bg:'var(--c-accentSoft)',fg:'var(--c-accent)'},neu:{bg:'var(--c-sunken)',fg:'var(--c-text2)'}};
const tl=(k,icon)=>Object.assign({icon},TILE[k]);
const V=v=>`<span class="a-val">${v}</span>`;
const QUICKSET=()=>[
 ['remtoggle','','bell','Lembretes',!S.states.remindersOff,S.states.remindersOff?'Desativados':`A cada ${S.set.interval} min`],
 ['flip','voice','volume','Voz',S.set.voice,S.set.voice?'Orientação ativa':'Só sons'],
 ['flip','vibration','vibrate','Vibração',S.set.vibration,S.set.vibration?'Nas transições':'Desativada'],
 ['flip','awake','sun','Tela acesa',S.set.awake,S.set.awake?'Durante o treino':'Padrão do sistema']];
const ROOT=()=>{const t=T();const p=K.PRESETS.find(x=>x.id===S.accent);return [
 ['Metas',[C.row({tile:tl('water','droplet'),title:'Água',right:V(`${L(goal()-D.bonus)}/dia`),sub:S.set.goalMode==='auto'?'Calculada pelo perfil':'Definida por você',chev:true,act:'go',arg:'set:goals'}),
   C.row({tile:tl('work','target'),title:'Treino',right:V(`${S.set.goalTarget}/${S.set.goalType.includes('dia')?'dia':'sem.'}`),sub:S.set.goalType,chev:true,act:'go',arg:'set:goals'})]],
 ['Hidratação',[C.row({tile:tl('water','bell'),title:'Lembretes',right:V(S.states.remindersOff?'Desativados':S.set.strategy),chev:true,act:'go',arg:'set:hydration'}),
   C.row({tile:tl('water','bottle'),title:'Recipientes e bebidas',right:V(D.containers.length),chev:true,act:'go',arg:'containers'})]],
 ['Treino e timer',[C.row({tile:tl('work','volume'),title:'Som e voz',right:V(S.set.sound.split(' ')[0]),chev:true,act:'go',arg:'set:timer'}),
   C.row({tile:tl('work','timer'),title:'Padrões do timer',sub:`Contagem ${S.set.countdown} s · fim de bloco ${S.set.blockEnd.toLowerCase()}`,chev:true,act:'go',arg:'set:timer'})]],
 ['Aparência',[`<div style="padding:14px 14px 10px">${C.seg(['Sistema','Claro','Escuro'],S.set.theme,'theme')}</div>`,
   `<div style="padding:4px 14px 14px"><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px"><span style="font-size:15px;color:var(--c-text2)">Cor de destaque</span><span style="font-size:13px;color:var(--c-text3)">${S.custom?'Personalizada':p.name}</span></div><div style="display:flex;gap:12px">${K.PRESETS.map(x=>`<button aria-label="${x.name}" aria-pressed="${S.accent===x.id&&!S.custom}" data-act="accent" data-arg="${x.id}" style="width:34px;height:34px;border-radius:50%;border:0;cursor:pointer;background:${S.scheme==='dark'?x.dark:x.light};box-shadow:${S.accent===x.id&&!S.custom?`0 0 0 2px ${t.surface},0 0 0 4px ${t.text}`:'none'};display:grid;place-items:center;color:${K.onColor(S.scheme==='dark'?x.dark:x.light)}">${S.accent===x.id&&!S.custom?I('check',16):''}</button>`).join('')}</div></div>`,
   `<div class="s-prev"><span class="a-btn primary sm" style="pointer-events:none">Iniciar</span><span class="a-chip on" style="pointer-events:none">Selecionado</span>${C.toggle(true,'noop','','Exemplo')}<span style="margin-left:auto;font-size:12px;color:var(--c-text3)">${t.ratio}:1</span></div>`,
   C.row({tile:tl('acc','palette'),title:'Cores das fases e mais',chev:true,act:'go',arg:'set:appearance'})]],
 ['Geral',[C.row({tile:tl('neu','globe'),title:'Idioma e unidades',right:V(`PT · ${S.set.volume} · ${S.set.weight}`),chev:true,act:'go',arg:'set:language'}),
   C.row({tile:tl('neu','db'),title:'Dados e backup',right:V('Nunca'),sub:'Último backup',chev:true,act:'go',arg:'set:data'})]]]};
const INDEX=[['Lembretes','hydration'],['Intervalo dos lembretes','hydration'],['Horário silencioso','hydration'],['Recipientes','hydration'],['Tipos de bebida','hydration'],['Taxa de suor','hydration'],['Meta de água','goals'],['Bônus pós-treino ACSM','goals'],['Dias de descanso','goals'],['Meta de treino','goals'],['Voz TTS','timer'],['Velocidade da fala','timer'],['Pacote sonoro','timer'],['Música externa','timer'],['Vibração','timer'],['Manter tela acesa','timer'],['Contagem regressiva','timer'],['Preparação padrão','timer'],['Tema escuro','appearance'],['Cor de destaque','appearance'],['Cores das fases do timer','appearance'],['Idioma','language'],['Unidade de volume','language'],['Primeiro dia da semana','language'],['Backup','data'],['Exportar CSV','data'],['Apagar dados','data'],['Peso','profile'],['Horário de dormir','profile'],['Virada do dia','profile']];
SCREENS.settings=t=>{const q=S.sSearch.trim().toLowerCase();
  const res=q?INDEX.filter(([l])=>l.toLowerCase().includes(q)):[];
  const body=`${C.header('Ajustes',{large:true})}
  <div style="display:flex;align-items:center;gap:8px;background:var(--c-sunken);border-radius:var(--r-m);padding:0 12px;height:40px;color:var(--c-text3)">${I('search',18)}<input id="ssearch" placeholder="Buscar ajuste" value="${S.sSearch}" style="border:0;background:transparent;flex:1;font:inherit;color:var(--c-text);outline:none" aria-label="Buscar ajuste"></div>
  ${q?C.section(`${res.length} resultado${res.length===1?'':'s'}`,res.length?C.group(res.map(([l,p])=>C.row({title:l,sub:PAGES[p].t,chev:true,act:'go',arg:p==='containers'?'containers':'set:'+p}))):`<div class="a-empty"><b>Nada encontrado</b>Tente “voz”, “meta” ou “backup”.</div>`)
   :`<div class="s-prof" role="button" tabindex="0" data-act="go" data-arg="set:profile" aria-label="Perfil e rotina"><span class="s-av">M</span><span style="flex:1;min-width:0"><b style="font-size:17px;display:block">Marina</b><span style="color:var(--c-text2);font-size:13px">62 kg · moderadamente ativa</span><span style="color:var(--c-text3);font-size:13px;display:block">Dia de 06:30 a 23:00</span></span><span class="a-chev">${I('right',18)}</span></div>
   ${C.section('Atalhos',`<div class="s-quick">${QUICKSET().map(([a,arg,ic,l,on,sub])=>`<button class="s-qt" role="switch" aria-checked="${on}" data-act="${a}" data-arg="${arg}"><span class="s-qi">${I(ic,18)}</span><span><b>${l}</b><small>${sub}</small></span></button>`).join('')}</div>`)}
   ${ROOT().map(([h,rows])=>C.section(h,C.group(rows))).join('')}`}
  <div style="text-align:center;color:var(--c-text3);font-size:13px;margin-top:26px;line-height:1.6">HydroTempo 1.0.0<br>100% offline · seus dados ficam neste aparelho</div>`;return {body}};
document.addEventListener('input',e=>{if(e.target.id==='ssearch'){S.sSearch=e.target.value;render();const el=document.getElementById('ssearch');if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length)}}});
ACT.theme=v=>{S.set.theme=v;if(v!=='Sistema')S.scheme=v==='Escuro'?'dark':'light';render();renderControls&&renderControls()};
ACT.accent=id=>{S.accent=id;S.custom=null;render();renderControls&&renderControls()};
SCREENS.set=t=>{const pg=PAGES[S.route.id];if(pg.custom)return appearance(t);
  const body=`${C.header(pg.t,{back:true})}${pg.rows?C.group(pg.rows()):''}${pg.groups?pg.groups().map(([h,r])=>C.section(h,C.group(r))).join(''):''}${pg.note?`<p style="color:var(--c-text3);font-size:13px;margin-top:10px">${pg.note}</p>`:''}`;
  return {body,noTabs:true}};
function appearance(t){const ph=[['prep','Preparação'],['work','Trabalho'],['rest','Descanso'],['transition','Transição'],['done','Concluído']];
  const body=`${C.header('Aparência',{back:true})}
  ${C.section('Tema',C.group([`<div style="padding:12px 14px">${C.seg(['Sistema','Claro','Escuro'],S.set.theme,'theme')}</div>`]))}
  ${C.section('Cor de destaque',C.group([`<div style="padding:12px 14px">${K.PRESETS.map(p=>`<button class="a-row" style="padding:8px 0;min-height:44px" data-act="accent" data-arg="${p.id}"><span style="width:26px;height:26px;border-radius:50%;background:${S.scheme==='dark'?p.dark:p.light};flex:none"></span><span class="a-row-t"><b>${p.name}</b></span>${S.accent===p.id&&!S.custom?`<span style="color:var(--c-accent)">${I('check',20)}</span>`:''}</button>`).join('')}</div>`,
   `<div style="padding:4px 14px 14px;display:flex;gap:8px;align-items:center"><span style="font-size:15px;color:var(--c-text2)">Personalizada</span><input id="hexin" class="a-input" style="height:38px;flex:1;font-family:ui-monospace,monospace" value="${S.custom||''}" placeholder="#RRGGBB" aria-label="Cor personalizada em hexadecimal"></div>`,
   `<div style="padding:12px 14px;border-top:1px solid var(--c-line);display:flex;gap:10px;align-items:center"><button class="a-btn primary sm">Botão</button><span class="a-chip on">Selecionado</span><span style="font-size:13px;color:var(--c-text2);margin-left:auto">Texto ${t.ratio}:1 ${+t.ratio>=4.5?'✓':'⚠'}</span></div>`,
   t.accentNear?`<div role="note" style="padding:0 14px 12px;font-size:13px;color:var(--c-warning);display:flex;gap:6px">${I('info',15)}<span>Tom próximo da cor de ${t.accentNear}. Os indicadores de ${t.accentNear.toLowerCase()} continuam com ícone próprio, mas uma cor mais distante deixa a leitura mais rápida.</span></div>`:'',
   t.accentAdjusted?`<div style="padding:0 14px 12px;font-size:13px;color:var(--c-text2)">A cor foi ajustada automaticamente para manter contraste com o fundo neste tema.</div>`:'']),{action:''})}
  <p style="color:var(--c-text3);font-size:13px;margin:8px 2px 0">A cor de destaque muda botões, seleção e abas. Água, treino e as fases do timer mantêm cores próprias, para o histórico continuar legível.</p>
  ${C.section('Cores das fases do timer',C.group(ph.map(([k,l])=>{const c=t.phase[k];const on=K.onColor(c);return C.row({title:l,sub:`Texto ${K.contrast(c,on).toFixed(1)}:1`,right:`<span style="display:flex;gap:6px">${['#D97706','#DC2626','#059669','#0284C7','#7C3AED','#0D9488','#334155'].map(h=>`<button aria-label="${l}: ${h}" data-act="phc" data-arg="${k}|${h}" style="width:22px;height:22px;border-radius:6px;border:0;background:${h};cursor:pointer;box-shadow:${c.toLowerCase()===h.toLowerCase()?`0 0 0 2px ${t.surface},0 0 0 3.5px ${t.text}`:'none'}"></button>`).join('')}</span>`})})))}
  <div style="margin-top:10px">${C.btn('Restaurar cores padrão','phreset','','plain block')}</div>`;
  return {body,noTabs:true}}
ACT.phc=a=>{const [k,h]=a.split('|');S.phaseCustom[k]=h;render()};
ACT.phreset=()=>{S.phaseCustom={};render()};
document.addEventListener('change',e=>{if(e.target.id==='hexin'){const v=e.target.value.trim();if(/^#[0-9a-fA-F]{6}$/.test(v)){S.custom=v;render()}else if(!v){S.custom=null;render()}else snack('Use o formato #RRGGBB, por exemplo #2F5BEA')}});

/* ---------- RECIPIENTES ---------- */
SCREENS.containers=t=>{const body=`${C.header('Recipientes',{back:true,right:`<button class="a-ib acc" aria-label="Novo recipiente" data-act="sheet" data-arg="cedit:new">${I('plus',24)}</button>`})}
  ${C.group(D.containers.map(c=>C.row({icon:c.icon,title:c.name,sub:L(c.ml)+(c.workout?' · padrão no treino':''),chev:true,act:'sheet',arg:'cedit:'+c.id})))}
  <p style="color:var(--c-text3);font-size:13px;margin-top:10px">A ordem aqui é a ordem da barra de registro em Hoje. Arraste para reordenar.</p>`;return {body,noTabs:true}};
SHEETS.cedit=(t,id)=>{const c=D.containers.find(x=>x.id===id)||{name:'Novo recipiente',ml:400,icon:'bottle'};S.cEdit=Object.assign({},c,S.cEdit&&S.cEdit.id===c.id?S.cEdit:{});const e=S.cEdit;
  return `<h3>${id==='new'?'Novo recipiente':'Editar recipiente'}</h3><div class="a-field" style="margin-top:12px"><label for="cname">Nome</label><input id="cname" class="a-input" value="${e.name}"></div>
  <div class="a-grp" style="margin-bottom:12px">${C.row({title:'Capacidade',right:C.stepper(e.ml,'cml','c',v=>L(v))})}${C.row({title:'Padrão durante o treino',right:C.toggle(!!e.workout,'cwork')})}</div>
  <div style="display:flex;gap:8px;margin-bottom:16px">${['glass','cup','bottle','sport','jug'].map(i=>`<button aria-label="Ícone ${({glass:'copo',cup:'caneca',bottle:'garrafa',sport:'squeeze',jug:'jarra'})[i]}" aria-pressed="${e.icon===i}" data-act="cicon" data-arg="${i}" class="a-ib" style="background:${e.icon===i?'var(--c-accentSoft)':'var(--c-sunken)'};color:${e.icon===i?'var(--c-accent)':'var(--c-text2)'};border-radius:10px;width:48px;height:48px">${I(i,22)}</button>`).join('')}</div>
  ${C.btn('Salvar','csv',id,'primary block')}${id!=='new'?`<div style="margin-top:8px">${C.btn('Excluir recipiente','cdel',id,'plain block')}</div>`:''}`};
ACT.cml=a=>{S.cEdit.ml=Math.max(50,Math.min(3000,S.cEdit.ml+(a.endsWith('+')?50:-50)));render()};
ACT.cwork=()=>{S.cEdit.workout=!S.cEdit.workout;render()};ACT.cicon=i=>{S.cEdit.icon=i;render()};
document.addEventListener('input',e=>{if(e.target.id==='cname'&&S.cEdit)S.cEdit.name=e.target.value});
ACT.csv=id=>{const e=S.cEdit;if(id==='new'){e.id='c'+Date.now();D.containers.push(e)}else{const i=D.containers.findIndex(x=>x.id===id);D.containers[i]=e}if(e.workout)D.containers.forEach(x=>{if(x.id!==e.id)x.workout=false});S.cEdit=null;S.sheet=null;snack('Recipiente salvo');render()};
ACT.cdel=id=>{const i=D.containers.findIndex(x=>x.id===id);const [c]=D.containers.splice(i,1);S.cEdit=null;S.sheet=null;snack('Recipiente excluído',()=>D.containers.splice(i,0,c));render()};
})();
