/* Subpáginas de Ajustes v2: cada uma abre com um cartão de resumo do que ela controla,
   agrupa por pergunta do usuário e mostra as opções (rádio, segmentado, dias) em vez de alternar valores escondidos. */
(function(){
const {I,L,mmss}=K;
const st=document.createElement('style');st.textContent=`
.st-hero{background:var(--c-surface);border-radius:var(--r-l);padding:16px;margin-top:4px}
.st-blk{padding:14px}
.st-blk + .st-blk,.st-blk + .a-row,.a-row + .st-blk{border-top:1px solid var(--c-line)}
.st-t{font-size:17px}.st-s{font-size:13px;color:var(--c-text2);margin-top:2px}
.st-radio{display:flex;align-items:center;gap:12px;width:100%;padding:11px 14px;border:0;background:transparent;color:var(--c-text);font:inherit;text-align:left;cursor:pointer;position:relative}
.st-radio + .st-radio::before{content:"";position:absolute;top:0;left:14px;right:0;border-top:1px solid var(--c-line)}
.st-radio:active{background:var(--c-sunken)}
.st-radio .rb{width:22px;height:22px;border-radius:50%;border:2px solid var(--c-line);flex:none;display:grid;place-items:center}
.st-radio[aria-checked="true"] .rb{border-color:var(--c-accent);background:var(--c-accent);color:var(--c-onAccent)}
.st-radio b{font-weight:500;font-size:17px;display:block}.st-radio small{font-size:13px;color:var(--c-text2)}
.st-days{display:flex;justify-content:space-between;gap:4px;margin-top:12px}
.st-days button{width:38px;height:38px;border-radius:50%;border:0;background:var(--c-sunken);color:var(--c-text2);font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.st-days button[aria-pressed="true"]{background:var(--c-accent);color:var(--c-onAccent)}
.st-big{display:flex;align-items:center;justify-content:space-between;gap:12px}
.st-big output{font-size:30px;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.st-pill{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:600;padding:3px 9px;border-radius:999px}
.st-card3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.st-card3 button{border:2px solid transparent;border-radius:14px;background:var(--c-sunken);padding:8px 8px 10px;cursor:pointer;font:inherit;color:var(--c-text);display:flex;flex-direction:column;gap:8px;align-items:center}
.st-card3 button[aria-checked="true"]{border-color:var(--c-accent)}
.st-mini{width:100%;height:58px;border-radius:9px;padding:7px;display:flex;flex-direction:column;gap:5px;overflow:hidden}
.st-mini i{display:block;height:6px;border-radius:3px}
.a-row-t b,.a-row-t small,.st-radio b,.st-radio small,.st-t,.st-s{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st-radio small,.a-row-t small{display:block}
`;document.head.appendChild(st);

/* estado do protótipo para estas telas (exemplo) */
S.prof=Object.assign({name:'Marina',kg:62,year:1993,sex:'Feminino',act:'Moderadamente ativa',wake:390,sleep:1380,roll:'Após dormir'},S.prof||{});
Object.assign(S.set,{restDays:[5],goalUnit:'Treinos',goalPer:'Semana',prepDef:10,restDef:15,marks:['10 s','5 s','Metade'],activeDays:[0,1,2,3,4,5,6],quiet:false,sweat:800},{});
const FACT={'Sedentária':.92,'Levemente ativa':.97,'Moderadamente ativa':1.1,'Muito ativa':1.22};
function recalc(){D.goalBase=Math.round(S.prof.kg*38*FACT[S.prof.act]/50)*50}
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const DAYS=['S','T','Q','Q','S','S','D'],DAYN=['segunda','terça','quarta','quinta','sexta','sábado','domingo'];

/* componentes locais */
const sec=(h,body,note)=>C.section(h,`<div class="a-grp">${body}</div>${note?`<p style="font-size:13px;color:var(--c-text3);margin:8px 4px 0">${note}</p>`:''}`);
const blk=(t,s,content)=>`<div class="st-blk">${t?`<div class="st-t">${t}</div>`:''}${s?`<div class="st-s">${s}</div>`:''}${content?`<div style="margin-top:${t||s?10:0}px">${content}</div>`:''}</div>`;
const radio=(opts,val,act,key)=>opts.map(o=>{const [v,sub]=Array.isArray(o)?o:[o];const on=v===val;return `<button class="st-radio" role="radio" aria-checked="${on}" data-act="${act}" data-arg="${key}|${v}"><span class="rb">${on?I('check',13):''}</span><span style="flex:1;min-width:0"><b>${v}</b>${sub?`<small>${sub}</small>`:''}</span></button>`}).join('');
const days=(sel,act,label)=>`<div class="st-days" role="group" aria-label="${label}">${DAYS.map((d,i)=>`<button aria-pressed="${sel.includes(i)}" aria-label="${DAYN[i]}" data-act="${act}" data-arg="${i}">${d}</button>`).join('')}</div>`;
const tile=(icon,kind)=>{const m={water:['var(--c-waterSoft)','var(--c-water)'],work:['var(--c-workoutSoft)','var(--c-workout)'],acc:['var(--c-accentSoft)','var(--c-accent)'],neu:['var(--c-sunken)','var(--c-text2)'],danger:['var(--c-dangerSoft)','var(--c-danger)']}[kind];return {icon,bg:m[0],fg:m[1]}};
const NEWDOT=`<span role="img" aria-label="Proposta: já existe no modelo de dados, sem tela no app atual" style="width:7px;height:7px;border-radius:50%;background:var(--c-accent);flex:none"></span>`;
const newNote='Itens com ponto colorido já existem no modelo de dados do app, mas ainda não têm tela.';
const V=v=>`<span class="a-val">${v}</span>`;

ACT.pick=a=>{const i=a.indexOf('|');const k=a.slice(0,i),v=a.slice(i+1);
  if(k.startsWith('prof.')){S.prof[k.slice(5)]=v;recalc()}else S.set[k]=v;
  if(k==='goalUnit'||k==='goalPer')S.set.goalType=`${S.set.goalUnit} por ${S.set.goalPer.toLowerCase()}`;
  if(k==='lang'&&v!=='Automático (Português)'&&v!=='Português')snack(`${v}: o protótipo continua em português`);
  render()};
ACT.dayt=a=>{const [k,i]=a.split('|');const arr=S.set[k];const n=+i;S.set[k]=arr.includes(n)?arr.filter(x=>x!==n):[...arr,n].sort();render()};
ACT.pstep=a=>{const [k,dir]=a.split('|');const p=S.prof;const d=dir==='+'?1:-1;
  if(k==='kg')p.kg=Math.max(30,Math.min(200,Math.round((p.kg+d*.5)*10)/10));
  if(k==='year')p.year=Math.max(1930,Math.min(2012,p.year+d));
  if(k==='wake')p.wake=(p.wake+d*15+1440)%1440;if(k==='sleep')p.sleep=(p.sleep+d*15+1440)%1440;recalc();render()};
ACT.dstep=a=>{const [k,dir,step,min,max]=a.split('|');S.set[k]=Math.max(+min,Math.min(+max,S.set[k]+(dir==='+'?+step:-step)));render()};
ACT.mark=m=>{const a=S.set.marks;S.set.marks=a.includes(m)?a.filter(x=>x!==m):[...a,m];render()};
ACT.calc=()=>{S.calcOpen=!S.calcOpen;render()};
ACT.prev=p=>snack(`Prévia: ${p}`,null,{icon:'volume',tone:'neutral'});
ACT.qtoggle=()=>{S.set.quiet=!S.set.quiet;render()};
D.dayDays=[0,1,2,3,4,5,6];

/* ---------- Perfil e rotina ---------- */
function profile(t){const p=S.prof;const age=2026-p.year;const awake=(p.sleep-p.wake+1440)%1440;const l=p.wake/1440*100,w=awake/1440*100;
  return `${C.header('Perfil e rotina',{back:true})}
  <div class="st-hero" style="display:flex;gap:14px;align-items:center"><span class="s-av" style="width:60px;height:60px;font-size:24px">${p.name[0]}</span><div style="flex:1;min-width:0"><input id="pname" value="${p.name}" aria-label="Nome ou apelido" style="border:0;background:transparent;color:var(--c-text);font:inherit;font-size:20px;font-weight:700;padding:0;width:100%;outline:none"><div style="font-size:13px;color:var(--c-text2)">Nome opcional, só aparece na saudação</div></div></div>
  <div style="display:flex;align-items:center;gap:8px;margin:12px 2px 0;font-size:13px;color:var(--c-text2)">${I('droplet',15,'style="color:var(--c-water)"')}<span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Sua meta de água calculada: <b class="a-num" style="color:var(--c-text)">${L(D.goalBase)}/dia</b></span></div>
  ${sec('Corpo',`${C.row({title:'Peso',right:C.stepper(p.kg,'pstep','kg',v=>String(v).replace('.',',')+' kg')})}${C.row({title:'Nascimento',sub:`${age} anos`,right:C.stepper(p.year,'pstep','year')})}
    ${blk('Sexo fisiológico','Usado só como referência hídrica (EFSA / NAM)',C.seg(['Feminino','Masculino','Não informar'],p.sex,'pick','prof.sex'))}`)}
  ${sec('Rotina física no dia a dia',radio([['Sedentária','Trabalho sentado, pouco deslocamento'],['Levemente ativa','Caminhadas curtas, em pé parte do dia'],['Moderadamente ativa','Em movimento boa parte do dia'],['Muito ativa','Trabalho físico ou muito deslocamento']],p.act,'pick','prof.act'),'Treinos não entram aqui: eles somam bônus próprio no dia.')}
  ${sec('Seu dia',`<div class="st-blk"><div style="position:relative;height:10px;border-radius:5px;background:var(--c-sunken);overflow:hidden" aria-hidden="true">${l+w<=100?`<i style="position:absolute;left:${l}%;width:${w}%;top:0;bottom:0;background:var(--c-water)"></i>`:`<i style="position:absolute;left:${l}%;right:0;top:0;bottom:0;background:var(--c-water)"></i><i style="position:absolute;left:0;width:${l+w-100}%;top:0;bottom:0;background:var(--c-water)"></i>`}</div>
     <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--c-text3);margin-top:4px" class="a-num"><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>24h</span></div>
     <div class="st-s" style="margin-top:6px">Acordada ${Math.floor(awake/60)} h ${awake%60?awake%60+' min':''} · lembretes só tocam nesse período</div></div>
    ${C.row({title:'Acordar',right:C.stepper(p.wake,'pstep','wake',hm)})}${C.row({title:'Dormir',right:C.stepper(p.sleep,'pstep','sleep',hm)})}
    ${blk('Virada do dia','Quando o app começa um novo dia de metas',C.seg(['Após dormir','Meia-noite'],p.roll,'pick','prof.roll'))}`,
    p.roll==='Após dormir'?'Recomendado: quem dorme depois da meia-noite não perde a sequência.':'Registros feitos depois de 00:00 contam para o dia seguinte.')}`}
document.addEventListener('input',e=>{if(e.target.id==='pname'){S.prof.name=e.target.value||'Você';D.name=S.prof.name}});

/* ---------- Metas ---------- */
function goals(t){const s=S.set;const g=s.goalMode==='auto'?D.goalBase:s.manualGoal;const p=S.prof;const tot=Math.round(p.kg*38),af=FACT[p.act];
  const restN=s.restDays.length;
  return `${C.header('Metas',{back:true})}
  <div class="st-hero" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
    <div><div style="display:flex;gap:6px;align-items:center;font-size:13px;color:var(--c-text2)">${I('droplet',15,'style="color:var(--c-water)"')}Água</div><div class="a-num" style="font-size:24px;font-weight:700;margin-top:4px">${L(g)}<span style="font-size:13px;font-weight:500;color:var(--c-text2)"> /dia</span></div><span class="st-pill" style="background:var(--c-waterSoft);color:var(--c-water);margin-top:6px">${s.goalMode==='auto'?'Automática':'Manual'}</span></div>
    <div style="border-left:1px solid var(--c-line);padding-left:12px"><div style="display:flex;gap:6px;align-items:center;font-size:13px;color:var(--c-text2)">${I('target',15,'style="color:var(--c-workout)"')}Treino</div><div class="a-num" style="font-size:24px;font-weight:700;margin-top:4px">${s.goalTarget}<span style="font-size:13px;font-weight:500;color:var(--c-text2)"> ${s.goalUnit==='Treinos'?(s.goalTarget>1?'treinos':'treino'):'min'}/${s.goalPer==='Semana'?'sem.':'dia'}</span></div><span class="st-pill" style="background:var(--c-workoutSoft);color:var(--c-workout);margin-top:6px">${restN} ${restN===1?'dia':'dias'} de descanso</span></div>
  </div>
  ${sec('Meta de água',`${blk('','',C.seg(['Automática','Manual'],s.goalMode==='auto'?'Automática':'Manual','gmode2'))}
    ${s.goalMode==='auto'?`<button class="a-row" role="button" data-act="calc" aria-expanded="${!!S.calcOpen}" style="cursor:pointer"><span class="a-row-t"><b>Como calculamos</b><small>Pelo seu perfil e rotina</small></span><span class="a-val a-num">${L(D.goalBase)}</span><span class="a-chev" style="transform:rotate(${S.calcOpen?90:0}deg);transition:transform .2s">${I('right',18)}</span></button>
      ${S.calcOpen?`<div class="st-blk" style="font-size:13px;color:var(--c-text2);display:grid;grid-template-columns:1fr auto;gap:6px 12px"><span>Água total (${p.kg} kg × 38 ml)</span><b class="a-num" style="color:var(--c-text)">${L(tot)}</b><span>Rotina: ${p.act.toLowerCase()}</span><b class="a-num" style="color:var(--c-text)">×${af.toFixed(2).replace('.',',')}</b><span>Já desconta ~20% vindo dos alimentos</span><b></b><span style="color:var(--c-text)">Meta de líquidos</span><b class="a-num" style="color:var(--c-text)">${L(D.goalBase)}</b><span style="grid-column:span 2;color:var(--c-text3);margin-top:4px">Estimativa baseada em EFSA, NAM e ACSM. Não substitui orientação médica. Fórmula simplificada no protótipo.</span></div>`:''}`
    :`<div class="st-blk st-big"><span class="st-t">Valor diário</span><div style="display:flex;align-items:center;gap:6px"><button class="a-ib" style="background:var(--c-sunken)" data-act="mgoal" data-arg="g|-" aria-label="Menos 100 ml">${I('minus',18)}</button><output>${L(s.manualGoal)}</output><button class="a-ib" style="background:var(--c-sunken)" data-act="mgoal" data-arg="g|+" aria-label="Mais 100 ml">${I('plus',18)}</button></div></div>`}`)}
  ${sec('Depois de treinar',radio([['Perguntar no resumo','Você decide no fim de cada treino'],['Adicionar automaticamente','Soma o bônus ACSM à meta do dia'],['Não ajustar','A meta de água não muda']],s.postWorkout,'pick','postWorkout'))}
  ${sec('Meta de treino',`${blk('Medir por','',C.seg(['Treinos','Minutos'],s.goalUnit,'pick','goalUnit'))}${blk('Período','',C.seg(['Semana','Dia'],s.goalPer,'pick','goalPer'))}
    <div class="st-blk st-big"><span class="st-t">Alvo</span><div style="display:flex;align-items:center;gap:6px"><button class="a-ib" style="background:var(--c-sunken)" data-act="gstep" data-arg="-" aria-label="Diminuir alvo">${I('minus',18)}</button><output>${s.goalTarget}</output><button class="a-ib" style="background:var(--c-sunken)" data-act="gstep" data-arg="+" aria-label="Aumentar alvo">${I('plus',18)}</button></div></div>`)}
  ${sec('Uma sessão conta quando',radio([['80% do treino','Recomendado: tolera um ajuste no dia'],['100% concluído','Só treinos completos'],['15+ min efetivos','Qualquer treino com 15 min ativos']],s.criteria,'pick','criteria'))}
  ${sec('Dias fixos de descanso',`<div class="st-blk">${days(s.restDays,'dayt','Dias de descanso').replace(/data-act="dayt" data-arg="/g,'data-act="dayt" data-arg="restDays|')}</div>`,'Dias de descanso não quebram a sequência de treinos.')}`}
ACT.gmode2=v=>{S.set.goalMode=v==='Automática'?'auto':'manual';render()};
ACT.gstep=d=>{const s=S.set;const st=s.goalUnit==='Minutos'?(s.goalPer==='Semana'?15:5):1;const max=s.goalUnit==='Minutos'?(s.goalPer==='Semana'?1200:240):(s.goalPer==='Semana'?14:3);s.goalTarget=Math.max(st,Math.min(max,s.goalTarget+(d==='+'?st:-st)));render()};

/* ---------- Hidratação ---------- */
function hydration(t){const s=S.set;const off=S.states.remindersOff;
  const times=[];for(let m=14*60+30;m<=22*60+30;m+=s.interval)times.push(hm(m));
  return `${C.header('Hidratação',{back:true})}
  <div class="st-hero"><div style="display:flex;align-items:center;gap:12px"><span class="a-tile" style="width:44px;height:44px;border-radius:12px;background:${off?'var(--c-sunken)':'var(--c-waterSoft)'};color:${off?'var(--c-text3)':'var(--c-water)'}">${I(off?'belloff':'bell',22)}</span><div style="flex:1;min-width:0"><b style="font-size:17px;display:block">${off?'Lembretes desligados':`Próximo às ${D.nextReminder}`}</b><span style="font-size:13px;color:var(--c-text2)">${off?'Nenhum aviso de água':`${s.strategy} · até ${hm(S.prof.sleep)}`}</span></div>${C.toggle(!off,'remtoggle','','Lembretes de água')}</div>
    ${off?'':`<div style="display:flex;gap:6px;margin-top:12px;white-space:nowrap;overflow:hidden">${(s.strategy==='Horários'?s.times:times).slice(0,5).map((h,i)=>`<span class="a-num" style="font-size:13px;font-weight:600;padding:5px 9px;border-radius:6px;${i===0?'background:var(--c-waterSoft);color:var(--c-water)':'background:var(--c-sunken);color:var(--c-text2)'}">${h}</span>`).join('')}</div>`}</div>
  ${off?'':`${sec('Como lembrar',radio([['Inteligente','Mais frequente quando você está atrasada'],['Intervalo','Sempre no mesmo intervalo'],['Horários','Só nos horários que você escolher']],s.strategy,'pick','strategy')+
    (s.strategy==='Horários'?blk('Horários','',`<div style="display:flex;flex-wrap:wrap;gap:6px">${s.times.map(h=>`<span class="a-chip a-num" style="display:flex;gap:2px;align-items:center;padding-right:4px">${h}<button class="a-ib" style="width:26px;height:26px" aria-label="Remover ${h}" data-act="rmtime" data-arg="${h}">${I('x',13)}</button></span>`).join('')}<button class="a-chip" data-act="addtime" style="color:var(--c-accent)">+ Horário</button></div>`)
     :blk(s.strategy==='Inteligente'?'Intervalo base':'Intervalo','Em minutos',C.seg(['30','45','60','90','120'],String(s.interval),'ivlset','','minutos'))))}
  ${sec('Quando silenciar',`${C.row({title:'Ao atingir a meta',sub:'Encerra os lembretes do dia',right:C.toggle(s.stopMet,'flip','stopMet')})}${C.row({title:'Durante treinos',sub:'Não interrompe séries',right:C.toggle(s.quietWorkout,'flip','quietWorkout')})}
    ${C.row({title:'Horário silencioso',sub:s.quiet?'13:00 – 14:00':'Além do período de sono',right:`${NEWDOT}${C.toggle(s.quiet,'qtoggle')}`})}
    <div class="st-blk"><div style="display:flex;align-items:center;gap:8px"><span class="st-t" style="flex:1">Dias com lembretes</span>${NEWDOT}</div>${days(s.activeDays,'dayt','Dias com lembretes').replace(/data-act="dayt" data-arg="/g,'data-act="dayt" data-arg="activeDays|')}</div>
    ${C.row({title:'Mensagem do lembrete',sub:'“Hora de hidratar”',right:NEWDOT,chev:true,act:'noop'})}`,newNote)}`}
  ${sec('Registro',`${C.row({tile:tile('bottle','water'),title:'Recipientes',sub:`${D.containers.length} na barra de Hoje`,right:`<span style="display:flex;gap:2px;color:var(--c-water)">${D.containers.slice(0,4).map(c=>I(c.icon,15)).join('')}</span>`,chev:true,act:'go',arg:'containers'})}
    ${C.row({tile:tile('cup','water'),title:'Tipos de bebida',sub:S.bev?'Café e suco contam menos':'Tudo conta como água',right:C.toggle(S.bev,'bevtoggle')})}
    <div class="st-blk"><div style="min-width:0"><div style="display:flex;align-items:center;gap:8px"><span class="st-t">Taxa de suor</span>${NEWDOT}</div><div class="st-s">Ajusta o bônus pós-treino</div></div><div style="display:flex;justify-content:flex-end;margin-top:10px">${C.stepper(s.sweat,'dstep','sweat|',v=>v+' ml/h').replace(/data-arg="sweat\|\|([-+])"/g,'data-arg="sweat|$1|100|300|2000"')}</div></div>`)}
  <div style="margin-top:14px">${C.btn('Enviar notificação de teste','testnotif','','plain block','bell')}</div>`}

/* ---------- Treino e timer ---------- */
function timer(t){const s=S.set;const segs=[['prep',s.prepDef,'Preparação'],['work',30,'Trabalho'],['rest',s.restDef,'Descanso'],['work',30,'Trabalho']];
  const PACKS=[['Apito Esportivo','Agudo, corta música alta'],['Gongo de Boxe','Grave e marcado'],['Harmônico Suave','Para alongamento e yoga'],['Beeps Minimalistas','Curto e discreto'],['Silencioso','Só vibração e tela']];
  return `${C.header('Treino e timer',{back:true})}
  <div class="st-hero"><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:15px">Como um bloco começa</b><span style="font-size:12px;color:var(--c-text3)">prévia</span></div>
    <div style="display:flex;gap:2px;margin-top:10px;height:28px;border-radius:7px;overflow:hidden">${s.countdown>0?`<i style="flex:${s.countdown};min-width:22px;background:var(--c-sunken);display:grid;place-items:center;font-style:normal;font-size:11px;font-weight:700;color:var(--c-text2)">${s.countdown}s</i>`:''}${segs.map(([p,d,l])=>`<i title="${l}" style="flex:${d};background:${t.phase[p]};display:grid;place-items:center;font-style:normal;font-size:11px;font-weight:700;color:${K.onColor(t.phase[p])}" class="a-num">${mmss(d)}</i>`).join('')}</div>
    <div style="display:flex;gap:12px;margin-top:10px;font-size:12px;color:var(--c-text2);flex-wrap:wrap"><span>${I('volume',13)} ${s.sound}</span><span>${s.voice?`Voz ${s.ttsRate.toFixed(1).replace('.',',')}×`:'Sem voz'}</span><span>${s.vibration?'Vibra':'Sem vibração'}</span></div></div>
  ${sec('Padrões dos novos treinos',`${C.row({title:'Preparação',right:C.stepper(s.prepDef,'dstep',`prepDef|`,mmss).replace(/data-arg="prepDef\|\|([-+])"/g,'data-arg="prepDef|$1|5|0|120"')})}${C.row({title:'Descanso',sub:'Entre séries',right:C.stepper(s.restDef,'dstep','restDef|',mmss).replace(/data-arg="restDef\|\|([-+])"/g,'data-arg="restDef|$1|5|0|300"')})}
    ${blk('Contagem antes de cada etapa','Em segundos',C.seg(['0','3','5','10'],String(s.countdown),'setk','countdown','segundos'))}`,'Treinos já salvos mantêm os próprios tempos.')}
  ${sec('Ao terminar um bloco',radio([['Automático','Segue para o próximo bloco sozinho'],['Confirmar','Espera um toque antes de continuar']],s.blockEnd,'pick','blockEnd'))}
  ${sec('Pacote sonoro',PACKS.map(([v,sub])=>{const on=v===s.sound;return `<div style="display:flex;align-items:center;position:relative" class="st-pk"><button class="st-radio" role="radio" aria-checked="${on}" data-act="pick" data-arg="sound|${v}" style="flex:1"><span class="rb">${on?I('check',13):''}</span><span style="flex:1;min-width:0"><b>${v}</b><small>${sub}</small></span></button>${v!=='Silencioso'?`<button class="a-ib" data-act="prev" data-arg="${v}" aria-label="Ouvir ${v}" style="margin-right:6px;color:var(--c-accent)">${I('play',16)}</button>`:''}</div>`}).join('').replace(/<div style="display:flex;align-items:center;position:relative" class="st-pk">/g,(m,i)=>i?'<div style="display:flex;align-items:center;position:relative;border-top:1px solid var(--c-line)" class="st-pk">':m))}
  ${sec('Com música tocando',radio([['Reduzir música','Abaixa o volume durante os avisos'],['Misturar','Toca por cima, sem mexer no volume'],['Só vibrar','Não interrompe a música']],s.music,'pick','music'))}
  ${sec('Voz',`${C.row({title:'Orientação por voz',sub:'Offline, usa as vozes do aparelho',right:C.toggle(s.voice,'flip','voice')})}
    ${s.voice?`${blk('Velocidade','',C.seg(['0.8','1.0','1.2','1.5'],s.ttsRate.toFixed(1),'rate2','','vezes'))}
    <div class="st-blk"><div style="display:flex;align-items:center;gap:8px"><span class="st-t" style="flex:1">Avisos de tempo</span>${NEWDOT}</div><div class="st-s">O que a voz anuncia antes do fim de cada etapa</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${['30 s','10 s','5 s','3 s','Metade'].map(m=>C.chip(m,s.marks.includes(m),'mark',m)).join('')}</div></div>
    ${C.row({title:'Testar voz',act:'prev',arg:'voz',icon:'volume'})}`:''}`,newNote)}
  ${sec('Aparelho',`${C.row({tile:tile('vibrate','neu'),title:'Vibração nas transições',right:C.toggle(s.vibration,'flip','vibration')})}${C.row({tile:tile('sun','neu'),title:'Manter tela acesa',sub:'Só enquanto o treino roda',right:C.toggle(s.awake,'flip','awake')})}`)}
  ${sec('Diagnóstico',[['Notificações',S.states.permDenied?['Bloqueadas','danger']:['Permitidas','success']],['Vozes offline',['3 disponíveis','success']],['Áudio em segundo plano',['Ativo','success']]].map(([l,[v,c]])=>C.row({title:l,right:`<span class="st-pill" style="background:${c==='danger'?'var(--c-dangerSoft)':'var(--c-workoutSoft)'};color:var(--c-${c})"><i style="width:6px;height:6px;border-radius:50%;background:currentColor"></i>${v}</span>`})).join('')+(S.states.permDenied?blk('','Sem permissão, lembretes de água e o aviso de fim de treino não aparecem.',C.btn('Abrir ajustes do sistema','noop','','tonal block')):''))}`}
ACT.rate2=v=>{S.set.ttsRate=+v;render()};

/* ---------- Aparência ---------- */
function appearance(t){const ph=[['prep','Preparação'],['work','Trabalho'],['rest','Descanso'],['transition','Transição'],['done','Concluído']];
  const L1=K.tokens('light',S.accent,S.custom,S.phaseCustom),D1=K.tokens('dark',S.accent,S.custom,S.phaseCustom);
  const mini=(tk)=>`<span class="st-mini" style="background:${tk.canvas}"><i style="width:60%;background:${tk.text};opacity:.85"></i><i style="width:90%;background:${tk.surface};height:14px;border-radius:4px;box-shadow:0 0 0 1px ${tk.line}"></i><i style="width:45%;background:${tk.accent};height:9px"></i></span>`;
  const sysMini=`<span class="st-mini" style="background:linear-gradient(90deg,${L1.canvas} 50%,${D1.canvas} 50%)"><i style="width:60%;background:linear-gradient(90deg,${L1.text} 83%,${D1.text} 83%);opacity:.85"></i><i style="width:90%;background:linear-gradient(90deg,${L1.surface} 55%,${D1.surface} 55%);height:14px;border-radius:4px"></i><i style="width:45%;background:${L1.accent};height:9px"></i></span>`;
  const p=K.PRESETS.find(x=>x.id===S.accent);
  return `${C.header('Aparência',{back:true})}
  <div class="st-hero" style="display:flex;gap:14px;align-items:center">
    ${C.ring(.62,64,7,t.water,t.sunken,`<span style="color:var(--c-water);display:grid">${I('droplet',20)}</span>`)}
    <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px"><div style="display:flex;gap:6px;align-items:center"><span class="a-btn primary sm" style="pointer-events:none">Iniciar</span><span class="a-chip on" style="pointer-events:none">Filtro</span>${C.toggle(true,'noop','','Exemplo')}</div>
    <span style="font-size:13px;color:var(--c-text2)">Texto sobre o destaque ${t.ratio}:1 ${+t.ratio>=4.5?'· ok':'· baixo'}</span></div></div>
  ${sec('Tema',`<div class="st-blk"><div class="st-card3" role="radiogroup">${[['Sistema',sysMini],['Claro',mini(L1)],['Escuro',mini(D1)]].map(([v,m])=>`<button role="radio" aria-checked="${S.set.theme===v}" data-act="theme" data-arg="${v}">${m}<span style="font-size:13px;font-weight:600">${v}</span></button>`).join('')}</div></div>`)}
  ${sec('Cor de destaque',`<div class="st-blk"><div style="display:flex;gap:12px;flex-wrap:wrap">${K.PRESETS.map(x=>{const c=S.scheme==='dark'?x.dark:x.light;const on=S.accent===x.id&&!S.custom;return `<button aria-label="${x.name}" aria-pressed="${on}" data-act="accent" data-arg="${x.id}" style="width:40px;height:40px;border-radius:50%;border:0;cursor:pointer;background:${c};color:${K.onColor(c)};display:grid;place-items:center;box-shadow:${on?`0 0 0 2px ${t.surface},0 0 0 4px ${t.text}`:'none'}">${on?I('check',18):''}</button>`}).join('')}
      <label style="width:40px;height:40px;border-radius:50%;border:2px dashed var(--c-line);display:grid;place-items:center;cursor:pointer;position:relative;color:var(--c-text2);${S.custom?`background:${S.custom};border:0;box-shadow:0 0 0 2px ${t.surface},0 0 0 4px ${t.text};color:${K.onColor(S.custom)}`:''}" aria-label="Cor personalizada">${I(S.custom?'check':'plus',18)}<input type="color" id="acpick" value="${S.custom||t.accent}" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label></div>
      <div style="font-size:13px;color:var(--c-text2);margin-top:10px">${S.custom?`Personalizada · ${S.custom.toUpperCase()}`:p.name}${t.accentAdjusted?' · clareada para manter contraste neste tema':''}</div>
      ${t.accentNear?`<div role="note" style="font-size:13px;color:var(--c-warning);display:flex;gap:6px;margin-top:8px">${I('info',15)}<span>Tom próximo da cor de ${t.accentNear}. Uma cor mais distante deixa a leitura mais rápida.</span></div>`:''}</div>`,
    'O destaque muda botões, seleção e abas. Água, treino e as fases do timer mantêm cores próprias.')}
  ${sec('Cores das fases do timer',ph.map(([k,l])=>{const c=t.phase[k];const on=K.onColor(c);return `<div class="st-blk" style="display:flex;align-items:center;gap:10px"><span class="a-num" style="background:${c};color:${on};font-size:11px;font-weight:800;letter-spacing:.06em;padding:6px 8px;border-radius:6px;min-width:96px;text-align:center">${l.toUpperCase()}</span><span style="display:flex;gap:6px;flex:1;justify-content:flex-end">${['#D97706','#DC2626','#059669','#0284C7','#7C3AED','#0D9488','#334155'].map(h=>`<button aria-label="${l}: ${h}" aria-pressed="${c.toLowerCase()===h.toLowerCase()}" data-act="phc" data-arg="${k}|${h}" style="width:24px;height:24px;border-radius:6px;border:0;background:${h};cursor:pointer;box-shadow:${c.toLowerCase()===h.toLowerCase()?`0 0 0 2px ${t.surface},0 0 0 3.5px ${t.text}`:'none'}"></button>`).join('')}</span></div>`}).join(''),
    'O texto sobre cada fase escolhe branco ou escuro sozinho para manter o contraste.')}
  <div style="margin-top:10px">${C.btn('Restaurar cores padrão','phreset','','plain block')}</div>`}
document.addEventListener('input',e=>{if(e.target.id==='acpick'){S.custom=e.target.value;render();window.renderControls&&renderControls()}});

/* ---------- Idioma e unidades ---------- */
function language(t){const s=S.set;const ml=250;
  const volEx={ml:'250 ml · 2,6 L por dia',L:'0,25 L · 2,6 L por dia','fl oz':'8,5 fl oz · 88 fl oz por dia'}[s.volume];
  const wEx={kg:'62 kg',lb:'136,7 lb'}[s.weight];
  const order=s.firstDay==='Segunda'?['S','T','Q','Q','S','S','D']:['D','S','T','Q','Q','S','S'];
  return `${C.header('Idioma e unidades',{back:true})}
  ${sec('Idioma',radio([['Automático (Português)','Segue o idioma do aparelho'],['Português','Português do Brasil'],['English','English (US)'],['Español','Español (España)']],s.lang,'pick','lang'),'Português, inglês e espanhol estão completos no app.')}
  ${sec('Unidades',`${blk('Volume',volEx,C.seg(['ml','L','fl oz'],s.volume,'setk','volume'))}${blk('Peso corporal',wEx,C.seg(['kg','lb'],s.weight,'setk','weight'))}`)}
  ${sec('Calendário',blk('Semana começa','',C.seg(['Segunda','Domingo'],s.firstDay,'setk','firstDay'))+`<div class="st-blk" style="display:flex;justify-content:space-between">${order.map((d,i)=>`<span style="width:34px;text-align:center;font-size:13px;font-weight:600;color:${i===0?'var(--c-accent)':'var(--c-text3)'}">${d}</span>`).join('')}</div>`,'Muda o calendário do Histórico e o início da meta semanal.')}`}

/* ---------- Dados e backup ---------- */
function data(t){const never=!S.lastBackup;
  return `${C.header('Dados e backup',{back:true})}
  ${S.backupErr?`<div role="alert" class="st-hero" style="display:flex;gap:12px;border-left:3px solid var(--c-danger);margin-bottom:10px"><span style="color:var(--c-danger)">${I('alert',20)}</span><div style="flex:1"><b style="font-size:15px">Arquivo inválido ou corrompido</b><div style="font-size:13px;color:var(--c-text2);margin-top:2px">A verificação SHA-256 não confere. Seus dados atuais continuam intactos.</div></div><button class="a-ib" aria-label="Fechar aviso" data-act="berrx" style="width:32px;height:32px">${I('x',16)}</button></div>`:''}
  <div class="st-hero"><div style="display:flex;gap:12px;align-items:center"><span class="a-tile" style="width:44px;height:44px;border-radius:12px;background:${never?'rgba(245,179,66,.16)':'var(--c-workoutSoft)'};color:${never?'var(--c-warning)':'var(--c-success)'}">${I(never?'alert':'check',22)}</span><div style="flex:1;min-width:0"><b style="font-size:17px;display:block">${never?'Nenhum backup ainda':'Backup em dia'}</b><span style="font-size:13px;color:var(--c-text2);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${never?'Os dados existem só neste aparelho':`Último: ${S.lastBackup}`}</span></div></div>
    <div style="margin-top:14px">${C.btn('Exportar backup agora','bexport','','primary block','share')}</div>
    <div style="font-size:12px;color:var(--c-text3);margin-top:8px;text-align:center">Arquivo .json verificado por SHA-256</div></div>
  ${sec('Outras opções',`${C.row({tile:tile('db','neu'),title:'Restaurar de um backup',sub:'Substitui os dados atuais',chev:true,act:'brestore'})}${C.row({tile:tile('share','neu'),title:'Exportar histórico (CSV)',sub:'Para planilhas',chev:true,act:'noop'})}`)}
  ${sec('Neste aparelho',`<div class="st-blk" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center">${[['214','registros'],['38','sessões'],['1,2 MB','ocupados']].map(([v,l])=>`<div><div class="a-num" style="font-size:20px;font-weight:700">${v}</div><div style="font-size:12px;color:var(--c-text2)">${l}</div></div>`).join('')}</div>
    ${C.row({tile:tile('lock','neu'),title:'100% offline',sub:'Sem conta, sem nuvem, sem anúncios'})}`,'Números de exemplo.')}
  ${sec('Zona de risco',`${C.row({tile:tile('rotate','danger'),title:'Restaurar configurações padrão',sub:'Mantém histórico e treinos',danger:true,act:'sheet',arg:'danger:configurações'})}${C.row({tile:tile('trash','danger'),title:'Apagar histórico',sub:'Mantém treinos e configurações',danger:true,act:'sheet',arg:'danger:histórico'})}${C.row({tile:tile('alert','danger'),title:'Apagar todos os dados',sub:'Volta ao primeiro uso',danger:true,act:'sheet',arg:'danger:todos os dados'})}`)}`}

const R={profile,goals,hydration,timer,appearance,language,data};
SCREENS.set=t=>({body:R[S.route.id]?R[S.route.id](t):'',noTabs:true});
})();
