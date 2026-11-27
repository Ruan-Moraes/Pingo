/* Reconstrução simplificada da interface ATUAL (a partir de src/pages/*), para comparação. Não interativa além da navegação por abas. */
(function(){
const {I,L,mmss,human,wDur}=K;
const st=document.createElement('style');st.textContent=`
.tagp{font-size:10.5px;font-weight:700;color:var(--c-accent);background:var(--c-accentSoft);padding:2px 6px;border-radius:5px;white-space:nowrap}
.cw{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--k-canvas);color:var(--k-text);font-family:var(--f-app)}
.cw .a-body{padding:12px 16px 24px;display:flex;flex-direction:column;gap:16px}
.cc{background:var(--k-surface);border:1px solid var(--k-border);border-radius:18px;padding:16px;display:flex;flex-direction:column;gap:10px}
.ct{font-size:17px;font-weight:700}.cs{font-size:13px;color:var(--k-text2)}
.cb{border-radius:14px;min-height:40px;padding:0 12px;border:0;font:inherit;font-weight:700;font-size:14px;display:inline-flex;align-items:center;gap:6px;justify-content:center}
.cb.p{background:var(--k-primary);color:#fff}.cb.s{background:var(--k-primarySoft);color:var(--k-primary)}.cb.o{background:transparent;border:1px solid var(--k-border2);color:var(--k-text)}.cb.g{background:transparent;color:var(--k-text2)}.cb.d{background:rgba(239,68,68,.15);color:#DC2626;border:1px solid #DC2626}
.cch{min-height:42px;padding:8px 14px;border-radius:999px;border:1px solid var(--k-border);background:var(--k-subtle);font-size:14px;font-weight:600;display:inline-flex;align-items:center;gap:6px;color:var(--k-text)}
.cch.on{background:var(--k-primary);border-color:var(--k-primary);color:#fff}
.crow{display:flex;flex-wrap:wrap;gap:8px}
.cin{min-height:48px;border-radius:12px;border:1px solid var(--k-border);background:var(--k-subtle);padding:0 14px;display:flex;align-items:center;color:var(--k-text);font-size:16px}
.ctabs{flex:none;display:flex;background:var(--k-surface);border-top:1px solid var(--k-border);min-height:62px;padding:6px 0 20px}
.ctabs button{flex:1;border:0;background:transparent;display:flex;flex-direction:column;align-items:center;gap:2px;font:inherit;font-size:11px;font-weight:700;color:#64748B;cursor:pointer}
.ctabs button[aria-selected="true"]{color:var(--k-primary)}
.mark{outline:2px dashed #E5484D;outline-offset:2px;border-radius:6px;position:relative}
.mark[data-p]::after{content:attr(data-p);position:absolute;top:-9px;right:-6px;background:#E5484D;color:#fff;font-size:9.5px;font-weight:800;padding:1px 4px;border-radius:4px;font-family:var(--f-body)}
`;document.head.appendChild(st);
function vars(){const d=S.scheme==='dark';return d?{canvas:'#090D16',surface:'#111827',subtle:'#1E293B',border:'#1E293B',border2:'#334155',text:'#F8FAFC',text2:'#94A3B8',primary:'#38BDF8',primarySoft:'rgba(56,189,248,.18)',accent:'#34D399',accentSoft:'rgba(52,211,153,.18)',hyd:'#38BDF8',track:'#1E293B'}
 :{canvas:'#F8FAFC',surface:'#FFFFFF',subtle:'#F1F5F9',border:'#E2E8F0',border2:'#CBD5E1',text:'#0F172A',text2:'#475569',primary:'#0284C7',primarySoft:'rgba(2,132,199,.12)',accent:'#059669',accentSoft:'rgba(5,150,105,.12)',hyd:'#0284C7',track:'#E2E8F0'}}
const TABS=[['today','Hoje','home'],['workouts','Treinos','timer'],['hydration','Água','droplet'],['history','Histórico','cal'],['settings','Ajustes','sliders']];
function wrap(body,active,noTabs){const v=vars();const css=Object.entries(v).map(([k,x])=>`--k-${k}:${x}`).join(';');
  return `<div class="cw" style="${css}"><div class="a-status"><span>9:41</span><span style="letter-spacing:2px">●●● ▮</span></div><div class="a-body" id="abody">${body}</div>${noTabs?'':`<nav class="ctabs">${TABS.map(([k,l,i])=>`<button aria-selected="${k===active}" data-act="tab" data-arg="${k}">${I(i,24)}<span>${l}</span></button>`).join('')}</nav>`}</div>`}
const M=(p,html)=>S.marks?`<div class="mark" data-p="${p}">${html}</div>`:html;
function ring(p,size,stroke,v,inner){return C.ring(p,size,stroke,v.hyd,v.track,inner)}

CURRENT.today=()=>{const v=vars();const c=consumed(),g=goal();return {full:wrap(`
 <div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><div><div style="font-size:24px;font-weight:800">Olá, Marina</div>${M('P23',`<div style="font-size:12px;font-weight:600;color:var(--k-text2)">🛡 100% Offline • Privacidade Total</div>`)}</div>
 ${M('P27',`<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end"><span style="background:var(--k-primarySoft);color:var(--k-hyd);font-size:12px;font-weight:700;padding:5px 10px;border-radius:999px">💧 6d água</span><span style="background:var(--k-accentSoft);color:var(--k-accent);font-size:12px;font-weight:700;padding:5px 10px;border-radius:999px">🔥 3d treino</span></div>`)}</div>
 <div class="cc"><div style="display:flex;justify-content:space-between"><span class="ct">Hidratação do Dia</span><span style="background:var(--k-accentSoft);color:var(--k-accent);font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px">+400 ml treino</span></div>
  <div style="display:flex;gap:18px;align-items:center">${ring(c/g,134,13,v,`<div><div style="font-size:24px;font-weight:800">${Math.round(c/g*100)}%</div><div class="cs">${L(c)}</div></div>`)}<div style="display:flex;flex-direction:column;gap:6px"><b style="font-size:20px">/ ${L(g)}</b><span class="cs" style="font-weight:600;font-size:14px">Faltam ${L(g-c)}</span><span style="font-size:12px;color:#64748B">🔔 Próximo lembrete às 14:30</span></div></div>
  <span class="cs" style="font-weight:600">Registro rápido (1 toque)</span>
  ${M('P20',`<div class="crow">${D.containers.slice(0,4).map(x=>`<span class="cch" style="border-radius:14px;border:1.5px solid var(--k-primary);background:var(--k-subtle)">${I(x.icon,18)} +${L(x.ml)}</span>`).join('')}<span class="cch" style="border-radius:14px;border:1.5px solid var(--k-primary);background:var(--k-primarySoft);color:var(--k-primary)">${I('plus',18)} Outro valor</span></div>`)}</div>
 <div class="cc"><div style="display:flex;justify-content:space-between"><div><div class="ct">Objetivo de Treino</div><div class="cs" style="font-size:14px">2 de 4 treinos na semana</div></div><b style="font-size:22px;color:var(--k-accent)">50%</b></div>
  <div style="height:10px;border-radius:999px;background:var(--k-subtle)"><i style="display:block;height:100%;width:50%;border-radius:999px;background:var(--k-accent)"></i></div>
  ${M('P22',`<div style="display:flex;gap:12px;align-items:center;padding:12px;border-radius:14px;border:1px solid var(--k-border);background:var(--k-subtle)"><div style="flex:1"><b>Tabata Clássico</b><div class="cs">1 bloco • 4 min</div></div><span class="cb p">${I('play',16)} Iniciar Agora</span></div>`)}
  ${M('P15',`<span class="cb s" style="width:100%">${I('bolt',16)} Timer Rápido: Tabata 4m</span>`)}</div>`,'today')}};

CURRENT.hydration=()=>{const v=vars();const c=consumed(),g=goal();return {full:wrap(`
 <div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:24px">Hidratação</b><div style="display:flex;gap:6px"><span class="cb o">Recipientes</span><span class="cb o">Lembretes</span></div></div>
 ${M('P06',`<div class="cc" style="align-items:center">${ring(c/g,170,14,v,`<div><div style="font-size:30px;font-weight:800">${L(c)}</div><div class="cs">Meta de hoje: ${L(g)}</div></div>`)}<span class="cs">Base 2,6 L + 400 ml treino</span></div>`)}
 <div class="cc"><div style="display:flex;justify-content:space-between"><span class="ct">Seus Recipientes (1 toque)</span><span class="cb s">Outro valor</span></div>
  ${M('P06',`<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${D.containers.map(x=>`<div style="border:1.5px solid var(--k-primary);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:4px">${I(x.icon,22)}<b>${x.name}</b><b style="color:var(--k-primary)">${L(x.ml)}</b></div>`).join('')}</div>`)}</div>
 <div class="cc"><span class="ct">Registros de Hoje</span>${D.logs.map(l=>`<div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--k-border);padding:6px 0"><span>${l.t} · ${L(l.ml)} ${l.bev}</span>${M('P25',`<span style="color:#DC2626">${I('trash',16)}</span>`)}</div>`).join('')}</div>`,'hydration')}};

CURRENT.workouts=()=>({full:wrap(`
 <div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:24px">Treinos & Timers</b><span class="cb p">${I('plus',16)} Novo Treino</span></div>
 <div class="cc"><b>⚡ Timers Rápidos Independentes</b><div class="crow">${['Intervalado','Tabata 4m','EMOM','AMRAP','Cronômetro'].map(x=>`<span class="cch">${x}</span>`).join('')}</div></div>
 <div class="cin" style="color:#64748B">Buscar...</div>
 ${M('P13',`<div class="crow"><span class="cch on">Todos</span><span class="cch">★ Favoritos</span>${['HIIT','Tabata','Calistenia','Musculação','Pular Corda'].map(x=>`<span class="cch">${x}</span>`).join('')}</div>`)}
 ${D.workouts.map(w=>`<div class="cc"><div style="display:flex;justify-content:space-between"><div><b style="font-size:17px">${w.name}</b><div class="cs">${w.cat} • ${w.blocks.length} bloco${w.blocks.length>1?'s':''} • ${human(wDur(w))}</div></div><span style="color:${w.fav?'#F59E0B':'#64748B'}">${I('star',20,w.fav?'fill="currentColor"':'')}</span></div>
  <div style="display:flex;justify-content:space-between;align-items:center">${M('P14',`<span style="display:flex;gap:10px;color:var(--k-text2)">↑ ↓</span>`)}<span class="cb p">${I('play',15)} Iniciar Agora</span></div></div>`).join('')}`,'workouts')});

CURRENT.history=()=>{const v=vars();let cells='';for(let i=0;i<6;i++)cells+='<span></span>';for(let d=1;d<=30;d++){const h=HD[d]||{};const w=h.w==='met'||h.w==='partial',wa=(h.water||0)>0;
  cells+=`<span style="display:grid;place-items:center;padding:2px 0"><svg width="36" height="36" viewBox="0 0 36 36"><path d="M18 3 A15 15 0 0 0 18 33" fill="none" stroke="${w?v.accent:v.border}" stroke-width="3" ${h.w==='partial'?'stroke-dasharray="3 3"':''}/><path d="M18 3 A15 15 0 0 1 18 33" fill="none" stroke="${wa?v.hyd:v.border}" stroke-width="3" ${wa&&h.water<1?'stroke-dasharray="3 3"':''}/><text x="18" y="22" text-anchor="middle" font-size="12" fill="${v.text}" font-weight="${d===18?800:500}">${d}</text></svg></span>`}
 return {full:wrap(`<b style="font-size:24px">Histórico & Metas</b>
 <div style="display:flex;background:var(--k-subtle);border:1px solid var(--k-border);border-radius:14px;padding:4px"><span style="flex:1;text-align:center;background:var(--k-primary);color:#fff;border-radius:10px;padding:9px;font-weight:700;font-size:13px">Calendário</span><span style="flex:1;text-align:center;padding:9px;font-weight:700;font-size:13px;color:var(--k-text2)">Estatísticas</span></div>
 <div class="crow"><span class="cch on">Unificado</span><span class="cch">Treinos</span><span class="cch">Hidratação</span>${M('P18',`<span class="cch">?</span>`)}</div>
 <div class="cc"><div style="display:flex;justify-content:space-between"><span>‹</span><b>novembro de 2026</b><span>›</span></div>${M('P18',`<div style="display:grid;grid-template-columns:repeat(7,1fr)">${cells}</div>`)}</div>
 <div class="cc">${M('P17',`<b>Detalhes de 2026-11-18</b>`)}<div class="crow"><span class="cch">Marcar Descanso</span><span class="cb s">+ Água nesta data</span></div><b class="cs">Sessões de Treino</b><div style="display:flex;justify-content:space-between"><span>Full Body 45 · 44 min</span>${M('P01',`<span style="color:#DC2626">${I('trash',16)}</span>`)}</div></div>`,'history')}};

CURRENT.settings=()=>({full:wrap(`<b style="font-size:24px">Ajustes</b>
 ${M('P08',[['Perfil Pessoal e Rotina','Peso, idade, horários de acordar e dormir'],['Aparência e Cores','Tema, paletas e cores das fases do timer'],['Idioma e Unidades','Português / English / Español • kg/lb • ml/L/fl oz'],['Sons, Voz Offline e Permissões','TTS, coexistência com música, vibração e diagnóstico'],['Metas e Integração','Objetivos de treino, água, dias de descanso e ACSM'],['Backup, Exportação e Dados','Backup JSON SHA-256, CSV e limpeza offline']].map(([a,b])=>`<div class="cc" style="flex-direction:row;align-items:center"><div style="flex:1"><b>${a}</b><div class="cs">${b}</div></div>${I('right',18)}</div>`).join(''))}
 ${M('P07',`<div class="cs" style="text-align:center">Lembretes e recipientes ficam na aba Água</div>`)}
 <div class="cs" style="text-align:center">HydroTempo v1.0.0 • 100% Offline • Privacidade Total</div>`,'settings')});

CURRENT.player=()=>{const bg='#059669';return {full:`<div class="cw" style="background:${bg};color:#fff;--k-text:#fff"><div class="a-status"><span>9:41</span><span>●●● ▮</span></div>
 <div style="padding:10px 16px;display:flex;flex-direction:column;flex:1;gap:10px">
  <div style="display:flex;align-items:center;gap:10px"><div style="flex:1"><b style="font-size:18px">Full Body 45</b>${M('P11',`<div style="font-size:13px;opacity:.88">Bloco 2/3 • Ciclo 1/3 • Série 3/4</div>`)}</div>${M('P10',`<span style="width:48px;height:48px;border-radius:50%;background:rgba(255,255,255,.14);display:grid;place-items:center">${I('unlock',20)}</span>`)}</div>
  <div style="height:6px;border-radius:3px;background:rgba(255,255,255,.14)"><i style="display:block;height:100%;width:38%;background:#fff;border-radius:3px"></i></div><div style="font-size:13px;opacity:.9">Restante total: 28:12</div>
  <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px"><span style="background:rgba(255,255,255,.14);padding:6px 12px;border-radius:999px;font-weight:800">${I('flame',16)} TRABALHO</span><b style="font-size:26px">Remada</b><b class="a-num" style="font-size:96px;line-height:1">0:27</b><span style="opacity:.9">A seguir: Descanso</span></div>
  ${M('P12',`<div style="display:flex;gap:8px;justify-content:center">${['-10s','+10s','+30s'].map(x=>`<span style="background:rgba(255,255,255,.14);padding:10px 14px;border-radius:999px;font-weight:800">${x}</span>`).join('')}<span style="background:rgba(255,255,255,.14);padding:10px 14px;border-radius:999px">${I('rotate',16)}</span></div>`)}
  <div style="display:flex;justify-content:center;align-items:center;gap:22px;margin:8px 0 30px"><span style="width:60px;height:60px;border-radius:50%;background:rgba(255,255,255,.14);display:grid;place-items:center">${I('back',24)}</span><span style="width:84px;height:84px;border-radius:50%;background:#fff;color:${bg};display:grid;place-items:center">${I('pause',32)}</span><span style="width:60px;height:60px;border-radius:50%;background:rgba(255,255,255,.14);display:grid;place-items:center">${I('fwd',24)}</span></div>
 </div></div>`}};
CURRENT.workout=CURRENT.editor=null;
})();
