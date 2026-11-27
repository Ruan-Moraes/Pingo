# 05 — Regras de Negócio

Este documento consolida todas as **Regras de Negócio (`RN-001` a `RN-028`)** do **HydroTempo** de forma matemática, determinística e livre de ambiguidades. Nenhum componente de interface ou repositório deve reinventar estas fórmulas: elas devem ser centralizadas nos módulos de domínio (`entities/*/model` e `features/*/model`).

---

## 1. Unidades Canônicas e Conversões (`RN-001` a `RN-003`)

### RN-001 — Unidades Canônicas de Persistência e Cálculo Interno
Para eliminar 100% dos erros de ponto flutuante (`IEEE 754`) e inconsistências históricas, toda persistência e cálculo interno utilizam exclusivamente **inteiros nas seguintes unidades canônicas**:
- **Tempo / Duração:** **milissegundos inteiros (`ms: integer`)** (ex.: `30 segundos = 30_000`).
- **Volume de Líquidos:** **mililitros inteiros (`ml: integer`)** para metas e totais, acompanhados de `original_value: real` + `original_unit: 'ml' | 'L' | 'fl_oz'` nos cadastros de recipientes e registros individuais.
- **Peso Corporal:** **gramas inteiros (`weight_g: integer`)** (ex.: `75,5 kg = 75_500 g`), acompanhado de `original_value` + `original_unit: 'kg' | 'lb'`.
- **Datas e Horários:**
  - Eventos instantâneos (`created_at`, `started_at`, `logged_at`): **UTC ISO-8601** (`YYYY-MM-DDTHH:mm:ss.sssZ`) e/ou epoch em milissegundos (`integer`), gravando junto o `timezone_offset_min` vigente no momento do registro.
  - Datas lógicas de calendário/metas (`logical_date`): string canônica **`YYYY-MM-DD`** calculada segundo a regra do dia lógico (`RN-014`).
  - Horários de rotina (`wake_time`, `sleep_time`): minutos desde a meia-noite (`0` a `1439`, ex.: `07:30 = 450`) ou formato canônico `HH:mm`.

### RN-002 — Fatores Oficiais de Conversão e Regra Anti-Deriva de Arredondamento
Os fatores exatos de conversão utilizados apenas na camada de apresentação e entrada são:
- **Peso:** `1 lb = 453,59237 g` (`1 kg = 1.000 g ≈ 2,20462262 lb`). Exibição padrão: `1` casa decimal (`75,5 kg` / `166,4 lb`).
- **Volume:**
  - `1 L = 1.000 ml` (exibição com até `2` casas decimais: `0,25 L`, `1,5 L`, `2,45 L`).
  - `1 US fl oz = 29,5735295625 ml` (exibição padrão: inteiro ou `1` casa decimal: `8 fl oz`, `16,9 fl oz`).
- **Regra Anti-Deriva (*Round-Trip Fidelity*):** Se um recipiente ou registro foi criado originalmente na mesma unidade atualmente selecionada pelo usuário para exibição (`item.original_unit === settings.volume_unit`), exibe-se exatamente `item.original_value` (assim um copo criado como `8 fl oz` -> `237 ml` volta a ser exibido como `8 fl oz` exatos e não `8,01 fl oz`). Caso contrário, converte-se a partir do valor canônico em `ml` / `g`.

### RN-003 — Limites de Validação de Entrada do Perfil e Volumes
- **Peso corporal:** mínimo `20,0 kg` (`44,0 lb`) e máximo `300,0 kg` (`661,4 lb`).
- **Idade:** mínimo `12 anos` e máximo `110 anos`.
- **Capacidade de um recipiente:** mínimo `10 ml` (`0,3 fl oz`) e máximo `5.000 ml` (`169 fl oz`).
- **Registro individual de consumo:** mínimo `10 ml` e máximo `5.000 ml` por lançamento único.
- **Meta diária manual de hidratação:** mínimo `500 ml` (`17 fl oz`) e máximo `10.000 ml` (`338 fl oz`). Valores acima de `5.000 ml` exibem alerta informativo não-bloqueante sobre excesso hídrico (hiponatremia) recomendando orientação profissional.

---

## 2. Hierarquia de Treinos e Motor de Temporizadores (`RN-004` a `RN-008`)

### RN-004 — Estrutura e Limites de Treinos
- Um treino deve possuir nome não vazio (`1` a `80` caracteres) e pelo menos `1` bloco válido.
- Limites práticos para garantir performance determinística em dispositivos móveis: até `50` blocos por treino, até `99` ciclos por bloco, até `99` séries por ciclo e duração máxima de etapa individual de `24 horas` (`86.400.000 ms`).

### RN-005 — Compilação Hierárquica da Linha do Tempo (*Timeline Flattening*)
Para evitar complexidade confusa para o usuário e garantir execução simples no motor, adota-se a hierarquia **Treino -> Bloco -> Ciclo -> Série (Trabalho + Descanso)**:
1. Ao iniciar um treino com $B$ blocos ($b = 1..B$), o compilador gera uma lista linear imutável de etapas (`TimelineStep[]`):
   - Se `b.prep_duration_ms > 0`: gera 1 etapa `PREP` no início do bloco $b$.
   - Para cada ciclo $c = 1..b.\text{cycles}$:
     - Para cada série $s = 1..b.\text{sets}$:
       - Gera 1 etapa `WORK` com `b.work_duration_ms` (ou duração específica do exercício $s$, quando lista de exercícios nomeados no bloco).
       - Se **não** for a última série do ciclo ($s < b.\text{sets}$) e `b.rest_duration_ms > 0`: gera 1 etapa `REST` (`b.rest_duration_ms`).
     - Se **não** for o último ciclo do bloco ($c < b.\text{cycles}$) e `b.cycle_rest_duration_ms > 0`: gera 1 etapa `REST` entre ciclos (`b.cycle_rest_duration_ms`).
   - Se **não** for o último bloco do treino ($b < B$) e `b.block_rest_duration_ms > 0`: gera 1 etapa `TRANSITION` (`b.block_rest_duration_ms`) anunciando o próximo bloco $b+1$.
2. **Modo Bloco Contínuo Simplificado:** quando um bloco representa uma atividade contínua única (ex.: *"Pular Corda — 30 min"* ou *"Alongamento — 15 min"*), o editor permite defini-lo simplesmente com `sets = 1`, `cycles = 1`, `rest_duration_ms = 0` e `work_duration_ms = 30 min`, ocultando campos avançados desnecessários na UI até que o usuário ative "Intervalar este bloco".
3. Nota importante sobre o último descanso: o último esforço do último ciclo do último bloco transiciona diretamente para `COMPLETED` (não obriga o usuário a esperar um descanso final inútil após terminar o treino, salvo se houver um bloco explícito de volta à calma/alongamento subsequente).

### RN-006 — Cálculo Temporal Determinístico e Reconciliação de Estado
Durante uma sessão em estado `RUNNING`, o tempo decorrido nunca é incrementado por `elapsed += 100`. Em qualquer instante $t_{\text{now}}$:

$$\text{elapsedSessionMs}(t_{\text{now}}) = (t_{\text{now}} - t_{\text{sessionStart}}) - \text{totalPausedMs} + \text{manualSkipOffsetMs}$$

Cada etapa $i$ na timeline possui `[startOffsetMs_i, endOffsetMs_i)` onde `endOffsetMs_i = startOffsetMs_i + effectiveDurationMs_i` (considerando ajustes manuais `+10s / -10s` aplicados à etapa $i$).
- Ao retornar do segundo plano (`AppState -> active`), o motor calcula $\text{elapsedSessionMs}(t_{\text{now}})$ e localiza instantaneamente em qual etapa $k$ a sessão se encontra agora (ou se `elapsedSessionMs >= totalTimelineDurationMs`, marcando a sessão como `COMPLETED` no exato timestamp previsto `t_sessionStart + totalPausedMs + totalTimelineDurationMs`).

### RN-007 — Regra de Herança de Configurações de Treino (*Cascade Override*)
Para qualquer propriedade personalizável $P$ (cor de fase, som, orientação por voz, contagem regressiva):

$$P_{\text{efetivo}} = P_{\text{bloco}} ?? P_{\text{treino}} ?? P_{\text{global}}$$

Onde `??` representa coalescência nula: apenas campos explicitamente customizados no bloco sobrescrevem o treino, e apenas campos customizados no treino sobrescrevem o padrão global. Assim, se o usuário mudar a "Cor Global de Trabalho" nas Configurações Gerais, todos os treinos que não tiverem cor própria customizada refletirão automaticamente a nova escolha.

### RN-008 — Classificação de Status de Sessão de Treino
- **`COMPLETED`:** o usuário chegou ao término natural da última etapa de `WORK` do treino (ou avançou até concluir o último bloco cumprindo o tempo mínimo válido).
- **`PARTIAL`:** o usuário encerrou manualmente a sessão antes do fim (ou recuperou sessão interrompida), tendo acumulado pelo menos `30 segundos` de tempo efetivo ativo (`effective_active_ms >= 30_000`) e optou por salvar o progresso realizado.
- **`ABORTED` / Descartado:** sessões encerradas com `< 30 segundos` de tempo ativo (ex.: usuário abriu o treino errado por engano e fechou em 5 segundos) não poluem o histórico salvo por padrão, salvo se o usuário confirmar explicitamente o salvamento; sessões `>= 30s` onde o usuário escolhe "Encerrar sem concluir" ficam registradas como `ABORTED` ou `PARTIAL` conforme sua escolha no modal de saída.

---

## 3. Cálculo Científico de Hidratação e Integração com Exercício (`RN-009` a `RN-014`)

### RN-009 — Fundamentação Científica e Fórmula da Meta Basal Sugerida de Líquidos
As duas principais autoridades científicas internacionais estabelecem valores de **Ingestão Adequada Total de Água (*Total Water Intake — TWI*)**, que incluem água potável, outras bebidas **e a umidade presente nos alimentos sólidos (~20% do total)**:
- **EFSA (European Food Safety Authority, 2010):** TWI de `2,5 L/dia` para homens adultos e `2,0 L/dia` para mulheres adultas em condições moderadas -> **~80% via líquidos = `2,0 L/dia` (homens) e `1,6 L/dia` (mulheres)**.
- **NAM / IOM (National Academy of Medicine, EUA, 2004):** TWI observado de `3,7 L/dia` (homens) e `2,7 L/dia` (mulheres) -> **~80% via líquidos = `3,0 L/dia` (homens) e `2,2 L/dia` (mulheres)**.
- **Diretrizes clínicas antropométricas por massa corporal (referência dietética de adultos):** necessidade total hídrica média situa-se em torno de `30 a 35 ml/kg/dia` de água total (variando por idade e composição corporal), dos quais **~80% correspondem à ingestão de líquidos (`24 a 28 ml/kg/dia` de líquidos basais antes do exercício)**.

**Fórmula Basal Transparente do HydroTempo (Ingestão de Líquidos Sugerida):**
1. **Taxa Hídrica Total por Peso e Idade ($T_{\text{total}}$, em ml/kg):**
   - `12 a 30 anos`: `35 ml/kg`
   - `31 a 54 anos`: `33 ml/kg`
   - `55 a 65 anos`: `30 ml/kg`
   - `> 65 anos`: `28 ml/kg` *(com piso mínimo de segurança geriátrica para prevenir desidratação por redução do reflexo de sede)*
   - Caso idade não seja informada: assume `33 ml/kg`.
2. **Ajuste Moderado por Sexo Biológico (composição média de massa magra):**
   - Masculino: fator `1,05` | Feminino: fator `0,95` | Não informado: fator `1,00`.
3. **Fator de Nível de Rotina Diária Basal (excluindo sessões estruturadas já cronometradas no app):**
   - Sedentário / Escritório: `+0 ml`
   - Levemente ativo (caminhadas leves no dia a dia): `+200 ml`
   - Moderadamente ativo (rotina física em pé / deslocamento ativo): `+400 ml`
   - Muito ativo (trabalho braçal / rotina intensa): `+600 ml`
4. **Conversão de Água Total para Meta de Ingestão de Líquidos (desconto alimentar EFSA/NAM de 20%):**

$$V_{\text{total\_alimentos\_e\_liquidos}} = (\text{peso\_kg} \times T_{\text{total}} \times F_{\text{sexo}})$$

$$V_{\text{meta\_liquidos\_basal}} = \text{round}_{50}\!\left((V_{\text{total\_alimentos\_e\_liquidos}} \times 0{,}80) + A_{\text{rotina}}\right)$$

   *(Arredondado para o múltiplo de `50 ml` mais próximo; ex.: homem, 75 kg, 28 anos, rotina leve -> Água total = `75 × 35 × 1,05 = 2.756 ml` -> 80% via líquidos = `2.205 ml` + `200 ml` rotina = **`2.400 ml/dia` de líquidos**, perfeitamente alinhado entre os referenciais líquidos da EFSA `2,0 L` e NAM `3,0 L`, além do adicional específico nos dias em que treinar!).*
5. **Fallback sem peso informado:** se o usuário pular o peso no onboarding, sugere-se a referência direta da EFSA/NAM intermediária (`2.000 ml/dia` padrão geral, `2.200 ml` masculino, `1.800 ml` feminino), sempre editável.

### RN-010 — Caráter Informativo e Faixa Segura da Calculadora
- Toda sugestão calculada aplica *clamp* automático na faixa basal recomendada de **`1.200 ml` a `4.500 ml`** (evitando metas perigosamente baixas ou excessivas para extremos de peso corporal, uma limitação clássica das fórmulas lineares puras em indivíduos com obesidade severa) e exibe nota explicativa clara: *"Estimativa baseada em diretrizes da EFSA, NAM e ACSM (já descontando ~20% de água vinda dos alimentos). Não substitui orientação médica ou nutricional, especialmente em casos renais, cardíacos, gestação ou lactação."*

### RN-011 — Adicional Científico de Hidratação por Exercício (ACSM)
Com base no posicionamento oficial do *American College of Sports Medicine (ACSM — Exercise and Fluid Replacement)*, as taxas típicas de sudorese variam entre `400 ml/h` e `1.200+ ml/h` conforme intensidade e ambiente:
- Para sessões de treino registradas no dia com duração ativa efetiva $D_{\text{min}} \ge 10\text{ min}$:

$$V_{\text{bonus\_treino}} = \text{round}_{50}\!\left(\frac{D_{\text{min}}}{60} \times R_{\text{suor\_hora}}\right)$$

- Onde $R_{\text{suor\_hora}}$ possui valor padrão conservador configurável pelo usuário de **`600 ml/h`** (`500 ml/h` para intensidade leve/alongamento, `600 ml/h` padrão moderado, `800 ml/h` para HIIT/intenso).
- Esse volume incrementa apenas o `workout_adjustment_ml` **da data lógica daquele treino**, sem alterar a `base_goal_ml` permanente dos dias seguintes.
- Para treinos com duração efetiva contínua `> 60 minutos`, o resumo pós-treino exibe uma dica educativa opcional (baseada no ACSM) lembrando que em exercícios prolongados acima de 1h a reposição de eletrólitos/sódio também é recomendada.

### RN-012 — Cálculo de Progresso Diário e Consumo Acima da Meta
Seja $G_{\text{dia}} = \text{base\_goal\_ml} + \text{workout\_adjustment\_ml}$ e $C_{\text{dia}} = \sum \text{effective\_ml}$ dos registros do dia:
- **Volume Restante:** $\max(0,\; G_{\text{dia}} - C_{\text{dia}})$.
- **Volume Excedente:** $\max(0,\; C_{\text{dia}} - G_{\text{dia}})$.
- **Percentual Exibido:** $\text{round}\!\left(\frac{C_{\text{dia}}}{G_{\text{dia}}} \times 100\right)\%$. A barra/anel visual preenche até `100%` (com estado visual de conclusão atingida), mas o número percentual exibe o valor real (ex.: `115%`) sem travar nem gerar valores negativos de "restante".

### RN-013 — Registro, Fator de Hidratação e Consistência Temporal
- Cada registro de consumo armazena `volume_ml` (volume bruto ingerido), `hydration_factor` (`1.0` padrão para água pura) e `effective_ml = round(volume_ml * hydration_factor)`.
- Registros retroativos inseridos para uma data passada `D` atualizam exclusivamente os agregados e o cumprimento de meta da data `D` usando a meta vigente na data `D`, sem afetar os lembretes do dia de hoje.

### RN-014 — Dia Lógico e Rotina de Sono que Atravessa a Meia-Noite
Muitos usuários dormem após `00:00` (ex.: acordam às `08:00` e dormem às `01:30`). Se o aplicativo zerasse o hidrômetro à `00:00` em ponto enquanto o usuário ainda está acordado fechando sua meta do dia anterior, causaria frustração:
- Define-se o **Horário de Virada do Dia (*Day Rollover Time*)**:
  - Se `sleep_time` está entre `00:00` e `04:59` (rotina que cruza a meia-noite) e `wake_time > sleep_time`, a virada lógica do dia ocorre no ponto médio do sono ou em **`sleep_time + 60 min` (limitado a `wake_time - 60 min`)**, ou à `00:00` se o usuário preferir "Meia-noite estrita" nas configurações.
  - Por padrão, quando `wake_time = 08:00` e `sleep_time = 01:00`, um copo d'água bebido às `00:30` de terça-feira ainda contabiliza para o dia lógico de segunda-feira! Para turnos noturnos completos (ex.: acorda às `19:00` e dorme às `09:00`), a janela ativa inteira `[19:00 .. 09:00)` pertence à data lógica em que o ciclo de vigília começou (ou o usuário escolhe meia-noite padrão).

---

## 4. Lembretes Locais, Coexistência e Áudio (`RN-015` a `RN-019`)

### RN-015 — Cálculo da Janela de Vigília e Distribuição de Lembretes
Seja $W_{\text{start}}$ o horário de acordar (mais margem inicial configurável, padrão `+30 min` após acordar) e $W_{\text{end}}$ o horário de dormir (menos margem pré-sono configurável, padrão `-45 min` antes de dormir para evitar noctúria / interrupção do sono):
1. A duração útil de hidratação no ciclo é $\Delta W = (W_{\text{end}} - W_{\text{start}}) \pmod{1440}$ minutos, descontando intervalos de *Quiet Hours* configurados.
2. **No Modo Adaptativo:** se ainda restam $V_{\text{rest}} > 0\text{ ml}$ para bater a meta e faltam $M_{\text{rest}}$ minutos até $W_{\text{end}}$, e o recipiente padrão do usuário tem $V_{\text{cup}}\text{ ml}$, estimam-se $N = \lceil V_{\text{rest}} / V_{\text{cup}} \rceil$ tomadas necessárias, espaçadas por $\Delta t = \text{clamp}(\lfloor M_{\text{rest}} / N \rfloor,\; \text{minInterval}=45\text{m},\; \text{maxInterval}=180\text{m})$ a partir de $\max(t_{\text{now}} + \text{minInterval},\; t_{\text{lastDrink}} + \Delta t)$.

### RN-016 — Orçamento Global de 64 Notificações Locais (*Notification Slot Budget*)
Para respeitar de forma infalível o limite de **64 notificações locais pendentes do iOS**:
- **Reserva de Treino Ativo:** até **`16` slots** (`ID prefix: trn_*`). Usados apenas quando há um treino em andamento para alertas de fases/conclusão em background e limpos integralmente ao pausar/encerrar o treino.
- **Reserva de Hidratação:** até **`48` slots** (`ID prefix: hid_*`). Suficiente para agendar de **4 a 8 dias completos à frente** (considerando 6 a 12 lembretes por dia).
- Sempre que o aplicativo abre, volta ao primeiro plano, registra água, altera configurações ou processa uma ação de notificação, o `ReminderScheduler` cancela apenas os `hid_*` futuros obsoletos e preenche novamente os próximos `<= 48` slots futuros. Caso o usuário passe mais de 5 dias sem abrir o app, os últimos 2 slots da janela contêm lembrete gentil de continuidade que, ao ser tocado ou acionado, renova toda a janela por mais uma semana.

### RN-017 — Regras de Supressão e Adiamento Pós-Consumo
- Quando $C_{\text{dia}} \ge G_{\text{dia}}$ **e** a opção *"Desativar lembretes ao atingir a meta"* está ativa (padrão `true`), todos os lembretes `hid_*` restantes **da data lógica atual** são imediatamente cancelados, mantendo intactos os lembretes agendados a partir de $W_{\text{start}}$ do dia lógico seguinte.
- Quando o usuário registra água manualmente apenas `10 minutos` antes de um lembrete agendado (no modo Adaptativo ou Intervalo Inteligente), esse lembrete iminente é deslocado para frente para não incomodar quem acabou de beber água espontaneamente.

### RN-018 — Interação entre Sessão de Treino Ativa e Lembretes de Hidratação
- Ao iniciar uma sessão de treino (`WorkoutSession -> RUNNING`), o motor verifica se há notificações `hid_*` previstas para os próximos minutos equivalentes à duração restante estimada do treino:
  - Se a preferência do usuário for **`SUPPRESS_DURING_WORKOUT` (padrão)**: cancela/adia no SO quaisquer lembretes `hid_*` que cairiam durante o treino, reagendando o próximo lembrete para `t_workout_end + 15 min` (caso o usuário não se hidrate durante os descansos do treino).
  - Dentro do app em primeiro plano, em vez de banner intrusivo na fase de `WORK`, exibe apenas um brilho sutil no botão de água na próxima transição para `REST`.

### RN-019 — Máquina de Estados de Áudio e Fallback de Voz Offline
- Antes de emitir qualquer fala (`expo-speech`) ou som de alerta (`expo-audio`):
  1. Se o modo de música externa for `DUCK_OTHERS`, configura a sessão de áudio para `duckOthers`.
  2. Executa a fala/som armando um *timer de segurança* (`maxDuration = 6.000 ms`).
  3. Assim que o evento terminar (`onDone`, `onStopped`, `onError` ou disparo do *timer de segurança*), restaura imediatamente a sessão para `mixWithOthers`, impedindo 100% de ocorrência de *permanent ducking*.
- Se `Speech.getAvailableVoicesAsync()` indicar ausência de voz offline para o idioma ativo (ou se `Speech.speak` disparar `onError`), o motor executa instantaneamente o som local correspondente à fase (`beep_work.wav`, `beep_rest.wav`, `fanfare_done.wav`) sem lançar exceção nem interromper o timer.

---

## 5. Histórico, Metas, Aparência e Dados (`RN-020` a `RN-028`)

### RN-020 — Imutabilidade Histórica de Metas (*Effective-Dated Goal Snapshots*)
- As tabelas de metas (`hydration_goals` e `workout_goals`) funcionam por vigência temporal (`effective_from_date: YYYY-MM-DD`).
- Adicionalmente, a tabela consolidada `daily_summaries` materializa e congela o snapshot da meta vigente naquela data (`hydration_goal_ml_snapshot`, `workout_goal_snapshot_json`) no momento em que o dia recebe registros ou é encerrado.
- **Consequência:** se em Novembro a meta de água era `2.000 ml` e o usuário bebeu `2.100 ml` em 10/Nov (`105%` — Meta Atingida), e em Dezembro ele altera sua meta para `3.000 ml`, o dia 10/Nov continuará para sempre exibindo `2.100 / 2.000 ml (105% — Meta Atingida)`.

### RN-021 — Preservação de Histórico ao Editar ou Excluir Treinos
- **Edição de Treino já executado:** editar os blocos ou durações de um treino existente altera apenas **execuções futuras**. Cada `workout_session` armazena `workout_name_snapshot`, `planned_duration_ms` e `blocks_snapshot_json` do momento exato em que foi executada.
- **Exclusão de Treino com histórico:** se `COUNT(workout_sessions WHERE workout_id = X) > 0`, a exclusão do treino apenas preenche `deleted_at = NOW()`, ocultando-o das listas ativas de treinos, mas preservando todas as sessões passadas, estatísticas e vínculo no calendário. Se não houver nenhuma sessão vinculada, permite deleção física (`DELETE`).

### RN-022 — Regras de Cumprimento de Metas, Dias de Descanso e *Streaks*
- **Streak de Hidratação (diário):** incrementa `+1` para cada data lógica consecutiva em que `consumed_effective_ml >= effective_goal_ml`. O dia lógico atual (`Hoje`) se ainda não atingiu 100% mantém a sequência do dia anterior viva (pendente) até o término do dia lógico; só zera se o dia anterior fechou abaixo de 100%.
- **Streak de Treinos e Dias de Descanso Programado (`Rest Days`):**
  - Quando a meta é **diária com dias de descanso** ou **dias específicos da semana**: um dia marcado como *Descanso Programado* em que não houve treino **preserva o contador atual de streak** (não soma `+1`, mas não zera para `0`); se o usuário opcionalmente treinar mesmo em um dia de descanso, soma `+1`.
  - Quando a meta é **semanal** (ex.: `4 treinos por semana` ou `150 minutos por semana`): acompanha-se tanto a **sequência de semanas consecutivas batidas** (*Weekly Streak*) quanto os dias ativos no calendário, considerando a semana encerrada cumprida assim que a soma das sessões válidas daquela semana atinge o alvo.

### RN-023 — Critério Configurável de Sessão Válida para Meta de Treino
Conforme configurado pelo usuário (`RF-HIS-001`), uma sessão `S` contabiliza como "Treino Concluído para Meta" quando satisfaz o critério ativo:
1. **Estrito:** `S.status === 'COMPLETED'`.
2. **Tolerante (padrão recomendado — `>= 80%`):** `S.status === 'COMPLETED' || (S.effective_active_ms / S.planned_duration_ms >= 0.80)`.
3. **Por Tempo Mínimo:** `S.effective_active_ms >= min_valid_minutes * 60_000` (ex.: qualquer sessão com pelo menos 15 minutos ativos).
*(Nota: quando a meta do usuário é medida em **Minutos por dia/semana**, todo minuto efetivo ativo de sessões `COMPLETED` ou `PARTIAL` soma para o total de minutos).*

### RN-024 — Regras de Internacionalização em Tempo Real
- Proibido concatenar strings traduzidas manualmente em código; usar interpolação e pluralização ICU/i18next (`count`).
- Se o usuário alterar o idioma com uma sessão de treino pausada ou em andamento, os rótulos de interface e as próximas frases sintetizadas por TTS mudam imediatamente para o novo idioma selecionado sem reiniciar a contagem do temporizador.

### RN-025 — Guardião Automático de Contraste Semântico (WCAG)
- Sempre que o usuário selecionar uma cor customizada $C_{\text{bg}}$ para fundo de fase do timer ou botão primário, o motor calcula a luminância relativa $L(C_{\text{bg}})$ conforme fórmula oficial W3C WCAG 2.x e escolhe automaticamente o token de conteúdo sobreposto (`#FFFFFF` ou `#0B0F19`) que maximize a razão de contraste $(L_1 + 0{,}05)/(L_2 + 0{,}05)$. Se a cor escolhida para texto/ícone sobre superfície do tema tiver contraste `< 3.0:1`, a UI ajusta automaticamente o tom de luminosidade HSL ou alerta visualmente antes de salvar.

### RN-026 — Tratamento de Alteração de Fuso Horário e Horário do Dispositivo
- Ao detectar mudança de fuso horário (`Localization.getCalendars()[0].timeZone`), os lembretes locais futuros (`hid_*`) são reagendados para os horários locais equivalentes (`08:00` continua sendo `08:00` no novo fuso onde o usuário acordará). Registros passados preservam a `logical_date` original em que ocorreram.

### RN-027 — Validação e Versionamento de Backup / Importação
- Todo arquivo de backup `.hydrotempo-backup.json` contém cabeçalho `{ magic: "HYDROTEMPO_BACKUP", formatVersion: 1, dbSchemaVersion: N, exportedAt: ISO, sha256: "..." }` seguido de `payload`.
- Na importação:
  1. Verifica `magic` e se `formatVersion <= APP_SUPPORTED_BACKUP_VERSION` (se o backup veio de uma versão futura mais nova do app, rejeita com mensagem clara pedindo atualização do aplicativo).
  2. Recalcula o `SHA-256` canônico do `payload` e compara com `sha256`; qualquer divergência aborta antes de tocar no banco atual.
  3. Valida 100% das coleções contra os schemas `Zod`.
  4. Caso `dbSchemaVersion < CURRENT_DB_VERSION`, aplica transformadores de migração de payload em memória e executa substituição integral dentro de uma única transação SQLite (`ROLLBACK` automático em qualquer erro).

### RN-028 — Segurança em Operações Destrutivas
- Operações de exclusão em massa (limpar histórico, resetar dados, sobrescrever banco por importação de backup) exigem confirmação explícita informando a quantidade exata de registros que serão substituídos/removidos (ex.: *"Isso apagará 14 treinos e 312 registros de histórico"*), cancelam e recriam de forma limpa as notificações agendadas no SO após o commit, e oferecem atalho para *"Exportar Backup Primeiro"* antes de prosseguir.
