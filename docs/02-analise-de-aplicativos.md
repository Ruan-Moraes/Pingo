# 02 — Pesquisa e Análise de Aplicativos de Referência

## 1. Metodologia e Seleção dos Aplicativos Analisados

Como existem dezenas de aplicativos nas lojas (Google Play Store e Apple App Store) que utilizam palavras-chave genéricas como *"Interval Timer"* e *"Drink Water Reminder"*, esta pesquisa identificou e analisou tanto os **aplicativos homônimos líderes em downloads** quanto as **referências técnicas de mercado** em cada categoria:

### Categoria A — Interval Timer (Temporizadores de Exercícios)
1. **Interval Timer — HIIT Workouts** *(Dreamspark — iOS & Android)*: principal app homônimo minimalista do mercado.
2. **Seconds Interval Timer** *(Runloop Ltd — iOS & Android)*: referência absoluta em treinos compostos, subtreinos e orientação por voz (TTS).
3. **Tabata Timer: Interval Timer** *(AxiomMobile / Eugene Sharafan — Android & iOS)*: referência em personalização granular, histórico local e *audio ducking*.
4. **SmartWOD Timer** *(SmartWOD — iOS & Android)*: referência em ergonomia visual, alto contraste à distância e temporizadores rápidos avulsos (AMRAP, EMOM, Tabata, For Time).

### Categoria B — Drink Water Reminder (Hidratação)
1. **Water Drink Reminder — Tracker** *(Leap Fitness Group — Android & iOS)*: principal app homônimo global em volume de instalações.
2. **WaterMinder** *(Funn Media — iOS & Android)*: referência em UX/UI, personalização de recipientes, widgets e ações rápidas via notificação.
3. **Hydro Coach** *(Codium App Ideas — Android & iOS)*: referência em cálculo de metas, flexibilidade de lembretes e estatísticas detalhadas.

---

## 2. Análise Detalhada — Categoria Interval Timer

### 2.1. Funcionalidades, Fluxos e Organização de Telas Observadas

| Aspecto | Interval Timer (Dreamspark) | Seconds (Runloop) | Tabata Timer (AxiomMobile) | SmartWOD Timer |
|---|---|---|---|---|
| **Estrutura de Treinos** | Simples (aquecimento, séries de alta/baixa intensidade, desaquecimento). | **Composta/Hierárquica**: suporta *Compound Timers* combinando múltiplos timers em sequência. | Sequência de fases configuráveis (Preparo, Trabalho, Descanso, Ciclos, Tabatas/Blocos). | Modos avulsos rápidos (AMRAP, For Time, EMOM, Tabata) + Mix (combinação básica). |
| **Fluxo Principal** | Lista de rotinas -> Tela cheia do timer -> Configuração rápida. | Pastas/Templates -> Editor de intervalos detalhado -> Player em tela cheia. | Lista de treinos -> Editor em formulário vertical -> Player colorido -> Log no histórico. | Seletor de modalidade na Home (2 toques para iniciar) -> Player escuro gigante. |
| **Execução e Display** | Tela inteira assume a cor da fase atual; dígitos grandes; barra de progresso. | Cor de fundo por intervalo; mostra etapa atual, próxima etapa, tempo restante do bloco e total. | Cores customizáveis por fase; exibe séries/ciclos restantes e botões de pulo/pausa/bloqueio de toque. | Fundo escuro com tipografia neon gigante legível a metros de distância; orientação retrato/paisagem. |
| **Áudio e Voz** | Beeps básicos e vibração; mistura com música externa. | TTS completo lendo o nome dos exercícios, avisos prévios e beeps configuráveis. | TTS, beeps, metrônomo de cadência e configuração explícita de *audio ducking*. | Beeps fortes estilo relógio de box/academia ("3, 2, 1, BEEP") e anúncios de metade do tempo. |
| **Histórico e Metas** | Praticamente inexistente (foco exclusivo em execução imediata). | Registro básico de conclusão sem calendário unificado rico. | Histórico com calendário simples, duração realizada e notas por sessão. | Log básico de sessões realizadas (com limitações na versão gratuita). |

### 2.2. Reclamações Recorrentes e Limitações nos Apps de Timer

1. **Paywalls frustrantes sobre funções essenciais (*Seconds*):** no plano gratuito do *Seconds*, o usuário consegue gastar 20 minutos criando um treino composto complexo, executá-lo uma vez e descobre que **não pode executá-lo novamente** sem pagar o upgrade Pro. Isso gera enorme volume de avaliações de 1 estrela.
2. **Bug de "Permanent Ducking" com Spotify/Apple Music (*Tabata Timer* e similares no Android):** usuários relatam com frequência que, após um aviso por voz ou beep diminuir o volume da música externa (*ducking*), o aplicativo falha em liberar o foco de áudio (*audio focus*), deixando a música baixa permanentemente até reiniciar o player.
3. **Toques acidentais com mãos suadas:** durante exercícios no chão (burpees, prancha, pular corda), gotas de suor ou esbarrões pausam ou encerram o treino por falta de um botão de **Bloqueio de Tela/Toque (*Touch Lock*)**.
4. **Complexidade excessiva vs. Rigidez:** o *SmartWOD* é rápido para iniciar um timer avulso, mas rígido demais para um treino de 60 min dividido em 3 blocos diferentes; já o *Seconds* permite criar qualquer estrutura, mas exige dezenas de toques até para um timer simples de 15 minutos.
5. **Perda de precisão ou morte em segundo plano:** timers mal projetados que dependem de contadores em JS atrasam vários segundos quando a tela bloqueia ou são encerrados pelo gerenciador de bateria do Android sem salvar o progresso parcial da sessão.

---

## 3. Análise Detalhada — Categoria Drink Water Reminder

### 3.1. Funcionalidades, Onboarding e Notificações Observadas

| Aspecto | Water Drink Reminder (Leap Fitness) | WaterMinder | Hydro Coach |
|---|---|---|---|
| **Onboarding** | Pergunta sexo, peso, horário de acordar e dormir; sugere meta em ml/oz e cria agenda inicial de alarmes. | Onboarding visual pedindo peso, nível de atividade e clima; configura copos padrão. | Assistente detalhado com cálculo explicativo (peso, idade, sexo, estilo de vida) e ajuste manual livre. |
| **Registro de Consumo** | Botão central "+" com copo selecionado; troca de recipiente em modal secundário. | Carrossel/grade de recipientes personalizados com cor, ícone e volume (1 toque registra). | Lista rápida de recipientes favoritos + slider para volume quebrado/customizado e edição retroativa. |
| **Gerenciamento de Notificações** | Intervalo fixo entre acordar e dormir; modo silencioso em horários de refeição/sono; opção de parar após 100%. | Lembretes por intervalo ou horários específicos; ações rápidas na notificação ("Beber 250 ml"). | Lembretes adaptativos (consideram último consumo), dias da semana configuráveis e snooze. |
| **Histórico e Estatísticas** | Gráfico semanal/mensal de barras, média diária, frequência de metas batidas. | Anéis diários no calendário mensal, streaks de dias seguidos, histórico linha a linha com horário. | Gráficos semanais, mensais e anuais, percentual médio e exportação de dados (paga). |

### 3.2. Reclamações Recorrentes e Limitações nos Apps de Hidratação

1. **Anúncios invasivos após cada copo d'água (*Water Drink Reminder*):** a maior queixa dos usuários é abrir o app para uma ação de 1 segundo ("bebi 250 ml") e ser interrompido por um anúncio em vídeo de 15–30 segundos com som.
2. **Fórmulas pseudocientíficas ou exageradas:** muitos apps multiplicam cegamente `peso × 35 ml` ou `peso × 40 ml` sem descontar os ~20% de água provenientes de alimentos sólidos, gerando metas irreais de 4,0 a 4,5 litros de água pura para adultos sedentários sem alertar o usuário.
3. **Falha em rotinas noturnas / turnos que cruzam a meia-noite:** usuários que dormem às `01:30` ou trabalham em turnos reclamam que seletores de horário bloqueiam `hora_dormir < hora_acordar` ou zeram o progresso no meio do seu dia útil sem clareza.
4. **Notificações inconvenientes ou que param de funcionar:**
   - Notificações que continuam disparando de hora em hora mesmo depois que o usuário já bebeu 120% da meta diária.
   - No iOS, apps que tentam agendar centenas de notificações futuras estouram silenciosamente o limite do sistema de **64 notificações locais pendentes**, parando de notificar após alguns dias se o usuário não abrir o app.
5. **Alteração retroativa de histórico:** em vários apps mais simples, quando o usuário muda sua meta diária de `2000 ml` para `2800 ml` hoje, todos os dias do mês passado passam a aparecer como "meta não atingida" no calendário porque o app não versionou o histórico de metas.

---

## 4. Matriz de Diferenciação: Observado vs. Proposto para o HydroTempo

A tabela abaixo diferencia rigorosamente o que foi **observado nos aplicativos de referência**, o que foi **explicitamente solicitado pelo usuário** e as **melhorias inéditas ou adaptadas propostas** pela engenharia de produto para o **HydroTempo**:

| Funcionalidade / Capacidade | Origem | Como funciona nos Apps de Referência | Como será no HydroTempo |
|---|---|---|---|
| **Treinos compostos por múltiplos blocos sequenciais** | Solicitado + Observado (*Seconds*) | No *Seconds*, exige criar "Compound Timers" separados; bloqueado por paywall após 1 uso. | Nativo, ilimitado e gratuito no editor hierárquico de Treino -> Blocos -> Ciclos/Séries (`RF-TRN-004`). |
| **Temporizador Avulso Rápido (*Quick Timer*)** | Solicitado + Observado (*SmartWOD*) | No *SmartWOD*, é o foco principal (Tabata, EMOM, AMRAP em 2 toques). | Acesso rápido na aba Treinos para iniciar um timer imediato sem precisar cadastrar treino (`RF-TRN-003`). |
| **Templates Predefinidos Offline por Modalidade** | **Proposta de Melhoria** | Alguns apps vêm vazios ou cobram pacotes de templates. | Biblioteca inicial offline editável (Tabata 4 min, HIIT 20 min, Corda + Calistenia + Alongamento, EMOM, Pomodoro Ativo) (`RF-TRN-006`). |
| **Bloqueio contra Toque Acidental (*Touch Lock*)** | **Proposta inspirada em Referência** (*Tabata Timer*) | Presente apenas nos melhores timers dedicados; evita pausar com suor. | Cadeado de deslizar/pressionar por 1,5s na tela de execução que trava botões mantendo visibilidade total (`RF-TRN-015`). |
| **Orientação por Voz Offline + Audio Ducking Seguro** | Solicitado + Observado (*Seconds* / *Tabata*) | Sofre com bug de *permanent ducking* no Android quando mal gerenciado. | Máquina de estados de sessão de áudio que ativa `duckOthers` antes da fala/beep e restaura `mixWithOthers` nos callbacks `onDone`/`onError`/`onStopped`, com fallback de beeps locais se TTS indisponível (`RF-TRN-012`, `RF-TRN-013`). |
| **Calculadora Científica com Distinção Água Total vs. Líquidos** | Solicitado + Fundamentação Científica | Apps comuns usam regras populares opacas sem citar fontes nem descontar alimentos. | Cálculo transparente baseado em **EFSA / NAM (IOM)** descontando ~20% de alimentos para sugerir meta líquida real + ajuste de exercício **ACSM**, sempre editável (`RF-HID-002`, `RN-009`). |
| **Atalho de Água de 1 Toque no Descanso do Treino** | Solicitado + **Diferencial Unificado** | **Inexistente** (apps são separados). | Card/botão compacto exibido nas fases `REST` e `BLOCK_TRANSITION` para registrar o recipiente favorito sem pausar o timer (`RF-HID-012`). |
| **Supressão Automática de Lembretes de Água no Esforço** | Solicitado + **Diferencial Unificado** | **Inexistente** (lembrete de água toca no meio da série de HIIT). | Motor de notificações silencia/adia automaticamente lembretes de hidratação enquanto uma sessão de treino estiver ativa em fase `PREP` ou `WORK` (`RF-HID-012`, `RN-018`). |
| **Registro de Água Direto na Notificação (Sem Abrir App)** | Solicitado + Observado (*WaterMinder*) | Disponível em apps pagos como *WaterMinder*. | Categorias interativas do `expo-notifications` com ações rápidas (ex.: `+250 ml`, `+500 ml`, `Adiar 30m`) processadas em background (`RF-HID-011`). |
| **Janela Deslizante de 64 Notificações + Reconciliação** | Solicitado + **Solução de Engenharia** | Apps amadores estouram o limite de 64 notificações do iOS e param de avisar. | Agendador determinístico que reserva até 48 slots para hidratação (próximos dias) + 16 slots para eventos de treino ativo, renovando a janela a cada abertura, ação de notificação ou background task (`RNF-006`, `RN-016`). |
| **Dias de Descanso Programado (*Rest Days*) nas Metas** | Solicitado + **Proposta de Melhoria** | Apps quebram a sequência (*streak*) do usuário no domingo de descanso muscular. | O calendário e o motor de streaks respeitam dias de descanso planejados sem quebrar a sequência consecutiva de treinos (`RF-HIS-003`, `RN-022`). |
| **Preservação Histórica de Metas Vigentes (*Goal Snapshots*)** | Solicitado + **Correção de Falha de Mercado** | Muitos apps alteram o passado quando o usuário edita a meta atual. | Versionamento temporal de metas (`effective_from`) + gravação da meta vigente no resumo diário, garantindo imutabilidade histórica (`RF-HIS-002`, `RN-020`). |
| **Tipos de Bebida com Fator de Hidratação Opcional** | **Proposta Opcional (*Could Have*)** observada em *Hydro Coach* / *WaterMinder* | Permite registrar chá, café ou isotônico com índice de hidratação. | Projetado de forma não-intrusiva (padrão 100% água pura com 1 toque; opção avançada desbloqueável sem poluir a UI) (`RF-HID-007`). |
| **Compartilhamento Offline de Treino via Arquivo Local** | **Proposta Opcional (*Could Have*)** observada em *Seconds* | Exporta preset para enviar por AirDrop/Bluetooth/arquivo local a um amigo. | Exportação/importação de um único treino em `.hydrotempo-workout.json` via * Share Sheet* nativo offline (`RF-TRN-018`). |
