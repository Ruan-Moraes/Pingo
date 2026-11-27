# 02 — Problemas identificados

Catálogo dos problemas encontrados na auditoria de performance do HydroTempo (branch `redesign/v2`, commit base `3f81f7c` + working tree de 27/11/2026).

**Como ler**
- **Gravidade**: P0 crítico · P1 alto · P2 médio · P3 baixo (critérios no enunciado da auditoria).
- **Evidência**: `confirmado por profiling` (medido em build release, ver [03](03-profiling-e-baseline.md)) · `confirmado por código` (comportamento comprovado lendo o código, custo ainda não medido) · `hipótese` (precisa de validação antes de qualquer correção).
- Todas as medições vieram de **emulador Android (arm64, Android 17, 4 GB RAM, 60 Hz) em build release** e/ou simulador iOS. Os números servem para comparar antes e depois, **não** representam aparelhos físicos (ver limitações em 03).
- O **React Compiler está ativo** (`app.json → experiments.reactCompiler: true`). Por isso, recomendações de `useMemo`/`useCallback` manuais foram evitadas: o compilador já memoiza componentes e valores. Os itens abaixo tratam de custo que o compilador **não** remove (I/O, SQLite, serialização, trabalho nativo, dependências).

**Resumo**

| ID | Título | Grav. | Evidência |
|---|---|---|---|
| PERF-001 | Rajadas de threads `ExoPlayer:Loader` a cada cue de áudio no treino | P2 | profiling |
| PERF-002 | Players de áudio (ExoPlayer/AudioTrack) nunca liberados após o treino | P2 | profiling + código |
| PERF-003 | Reconciliação de lembretes cancela e reagenda os 48 alarmes a cada volta ao app / registro de água | P2 | profiling + código |
| PERF-004 | `refreshAll` faz serialização dupla (`JSON.stringify`) e consultas redundantes a cada registro de água | P2 | código |
| PERF-005 | `dataRevision` invalida todas as consultas SQLite derivadas a cada refresh | P2 | código |
| PERF-006 | Loop de 100 ms do player + barra animada mantêm CPU e GPU ocupadas durante todo o treino | P2 | profiling (atribuição: hipótese) |
| PERF-007 | Checkpoint síncrono do treino a cada 5 s serializa o plano inteiro e duplica o valor em memória | P2 | código |
| PERF-008 | Leitura de progresso diário escreve no SQLite (`ensureAndSyncDailySummaryHydration`) | P3 | código |
| PERF-009 | `computeStreaks` varre todo o histórico e é chamado 2–3× por registro de água | P3 | código |
| PERF-010 | `zod` (~9% do código-fonte do bundle) carregado no boot só para backup/restauração | P3 | análise do bundle |
| PERF-011 | Dependências declaradas e não usadas (algumas com módulo nativo) | P3 | código |
| PERF-012 | Dependências fora da versão do SDK e peer `expo-asset` ausente (risco de estabilidade) | P3 | expo-doctor |
| PERF-013 | Configuração de build Android vive só no `android/` gerado; APK universal de 119 MB; avisos de R8 | P3 | build |
| PERF-014 | Portal de Sheet reenvia o nó a cada render do dono (re-render do host) | P3 | código |
| PERF-015 | Os três idiomas (i18n) carregados no boot | P3 | análise do bundle |
| PERF-016 | Java heap passou de 10 para 44 MB após dois treinos (retenção ou GC preguiçoso?) | P3 | hipótese |
| PERF-017 | Lista de treinos em `ScrollView` + `map` sem virtualização | P3 | hipótese (escala) |
| PERF-018 | Sombra grande animada no Island (Android) | P3 | hipótese |

Não foi encontrado nenhum P0 (crash, ANR, vazamento progressivo). Também **não** houve P1 confirmado: o problema mais pesado medido (PERF-001) é um desperdício de threads com limite natural, não um crescimento sem fim. Itens verificados que **não** são problema estão no fim deste documento.

---

## PERF-001 — Rajadas de threads `ExoPlayer:Loader` a cada cue de áudio no treino

1. **ID**: PERF-001
2. **Título**: Rajadas de threads nativas de carregamento a cada som do treino
3. **Gravidade**: P2
4. **Arquivo e linha**: `src/shared/audio/audioEngine.ts:149-151` (`playCue` → `player.seekTo(0); player.play()`); disparado por `src/pages/workout-player/WorkoutPlayerPage.tsx:76-185` (`handleEngineEvents`)
5. **Módulo**: `shared/audio/audioEngine` (`OfflineAudioAndVoiceService.playCue`)
6. **Descrição técnica**: a cada evento sonoro (início de fase, contagem 3-2-1, conclusão), o player em cache volta para 0 e toca de novo. No Android (expo-audio sobre ExoPlayer), cada repetição cria novas threads `ExoPlayer:Loader`. A maioria morre em cerca de 60 s, mas uma parte fica viva indefinidamente (36–68 no fim dos treinos medidos).
7. **Causa raiz**: provavelmente o `seekTo(0)` num item que já terminou faz o ExoPlayer preparar a mídia de novo, e cada preparo usa uma thread de carregamento nova. Que o `seekTo` seja o gatilho exato é **hipótese**: precisa de um trace Perfetto com os nomes das threads e do horário de criação.
8. **Evidência**: profiling no Tabata Clássico de 4 min (release, emulador):
   - total de threads do processo: **57 no repouso → 106 → 126 → 180** ao longo de 3 min de treino;
   - ao agrupar por nome, **101 threads `ExoPlayer:Loade(r)`** de 180;
   - no 2º treino, amostragem a cada 15 s: picos de **53–61** loaders logo após as transições, caindo para 10–24 antes da próxima rajada (padrão em dente de serra);
   - depois do 1º treino, **68 loaders** ainda vivas 2 min após o fim; depois do 2º, o número caiu para **37 e ficou parado**: as mesmas 37 seguiam vivas mais de 10 min depois, com o app parado no Hoje (12:40, total de 109 threads, contra 57 no boot). Ou seja, parte das threads **não** é descartada.
9. **Impacto**: CPU e memória nativa (cada thread tem pilha própria, ~1 MB virtual), mais trabalho do escalonador durante o treino, que é o momento mais sensível a atraso de áudio. Também custa bateria. FPS não foi afetado de forma mensurável no emulador.
10. **Plataformas**: Android (confirmado, com nomes de thread). No iOS (simulador, release), o mesmo treino também levou o processo de **15 para 98 threads** no início, 44 durante e **30 depois do fim** (contra 15 antes). O padrão é parecido, mas o simulador não dá os nomes das threads, então a atribuição ao áudio no iOS é **hipótese** (validar com o Instruments › System Trace num iPhone).
11. **Solução proposta**: (a) primeiro, confirmar com Perfetto qual chamada cria as threads; (b) se for o `seekTo` num item terminado, mudar a forma de reiniciar os sons curtos. Opções a validar na doc do expo-audio do SDK 58: só chamar `seekTo(0)` quando `currentTime > 0`; deixar o player pausado em 0 ao fim de cada reprodução, via o evento de status; ou usar um player por cue com `replace` só quando necessário. Sem trocar de biblioteca.
12. **Exemplo** (ilustrativo; validar a API do SDK 58 antes):
    ```ts
    // Ao criar o player: quando terminar, já deixar pronto em 0 (fora do caminho crítico do próximo cue)
    player.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) { player.pause(); void player.seekTo(0); }
    });
    // Em playCue: só tocar, sem seek síncrono antes
    player.volume = vol;
    player.play();
    ```
13. **Esforço**: M (investigação com Perfetto + ajuste + teste manual de sincronia do áudio)
14. **Risco de regressão**: médio, porque o áudio no tempo certo é requisito central (`RF-TRN`). É preciso testar a contagem 3-2-1, o modo DUCK e o fundo/tela bloqueada.
15. **Validação**: rodar o mesmo Tabata de 4 min. Contar threads `ExoPlayer:Loader` a cada 15 s (script em 05). Critério: pico ≤ 10 loaders e nenhuma depois do treino. Os cues têm de soar no segundo esperado (gravar a tela com áudio).
16. **Evidência**: confirmado por profiling (sintoma); causa exata é hipótese.

> **Atualização da Fase 1 (27/11/2026): causa raiz confirmada e corrigida.** A hipótese do `seekTo` nos cues estava **errada**. Amostrando a contagem a cada ~1 s durante o treino (build de baseline), apareceu outro padrão: **~100 loaders surgem de uma vez a cada ~90 s e morrem a ~1 por segundo**, independente das fases do treino. A causa é o **loop silencioso de 1 s** (`assets/sounds/silent_loop.wav`, 44,1 kHz, exatamente 1,000 s) tocado com `loop = true` durante todo o treino. Com repetição, o ExoPlayer bufferiza à frente **uma repetição por período**, e cada período tem sua própria thread `Loader`. O buffer não desce abaixo de `DefaultLoadControl.DEFAULT_MIN_BUFFER_MS`: o `AudioPlayer.kt` do expo-audio aplica `coerceAtLeast(DEFAULT_MIN_BUFFER_MS)`, então reduzir `preferredForwardBufferDuration` não resolve. **Correção aplicada**: o arquivo foi trocado por 30 s de silêncio digital (8 kHz, 16 bits, mono, 480 KB; o original era 1 s com todas as amostras = 0), o que corta cerca de 30× os períodos bufferizados. O som continua idêntico (silêncio) e não houve mudança de código. **Resultado** (03 §6): loaders estáveis em **9–12** durante o treino, sem rajadas (baseline: picos de 48–61 e 101 no pico), e total de threads de **81–83** (baseline: até 180).

## PERF-002 — Players de áudio nunca liberados após o treino

1. **ID**: PERF-002
2. **Título**: 9 players nativos e 9 `AudioTrack` ficam vivos para sempre depois do primeiro treino
3. **Gravidade**: P2
4. **Arquivo e linha**: `src/shared/audio/audioEngine.ts:36-55` (`players` Map, sem liberação), `:98-122` (`backgroundLoopPlayer` só é pausado); `WorkoutPlayerPage.tsx:199` (`preload` de 8 cues)
5. **Módulo**: `OfflineAudioAndVoiceService`
6. **Descrição técnica**: `preload` cria 8 players (um por cue) e `startBackgroundWorkoutSession` cria o loop silencioso. Nenhum deles é liberado (`release`/`remove`) quando o treino acaba. O serviço é um singleton, então os players vivem até o processo morrer.
7. **Causa raiz**: falta de ciclo de vida, porque o cache foi feito para o primeiro cue não atrasar. Não há o "liberar ao sair do player".
8. **Evidência**: depois do treino, na tela de resumo e na volta para Hoje, o agrupamento de threads mostra **9 `ExoPlayer:Playback` + 9 `AudioTrack`** ainda vivas (ver 03, seção "Threads"). O código não tem nenhuma chamada de liberação: `grep release|remove` em `audioEngine.ts` não encontra nada.
9. **Impacto**: memória nativa (buffers de áudio decodificados e threads) fica presa enquanto o usuário só registra água. Há também um custo pequeno de wakeups.
10. **Plataformas**: Android confirmado. No iOS é provável (mesmo código): o footprint do simulador passou de **138 MB** (estável depois da navegação) para **148–152 MB** depois do treino, com 15 threads a mais (atribuição é hipótese).
11. **Solução proposta**: um método `releaseWorkoutPlayers()` no serviço, chamado no cleanup do efeito de montagem do player (`WorkoutPlayerPage.tsx:212-215`, junto de `stopBackgroundWorkoutSession`). O `preload` já recria os players no próximo treino, então o primeiro cue continua no tempo.
12. **Exemplo**:
    ```ts
    releaseWorkoutPlayers(): void {
      for (const p of this.players.values()) { try { p.remove(); } catch {} } // API conforme doc SDK 58
      this.players.clear();
      try { this.backgroundLoopPlayer?.remove(); } catch {}
      this.backgroundLoopPlayer = null;
    }
    ```
    O som de registro de água (`droplet`) fora do treino deve continuar a ser criado sob demanda.
13. **Esforço**: P
14. **Risco**: baixo. Atenção ao cue `complete`, que toca logo antes da navegação para o resumo: a liberação deve esperar ele terminar, ou só acontecer no unmount.
15. **Validação**: depois do treino, `ExoPlayer:Playback` = 0 e `AudioTrack` = 0. O primeiro cue do treino seguinte continua no tempo.
16. **Evidência**: confirmado por profiling + código.

> **Atualização da Fase 1 (27/11/2026): corrigido.** `releaseWorkoutPlayers()` foi implementado em `src/shared/audio/audioEngine.ts` e é chamado no cleanup do player (`WorkoutPlayerPage.tsx`), com 3 s de atraso para o cue `complete` terminar. O atraso é cancelado se um novo treino começar (`preload`/`startBackgroundWorkoutSession`) e adiado se um som tocar nesse intervalo (ex.: água registrada no resumo). **Achado durante a implementação**: o exemplo acima, com `remove()`, **não funciona**. No Android, `remove()` só tira o player do registro do módulo; o ExoPlayer só é liberado em `sharedObjectDidRelease`, que é disparado por `release()` (o método do `SharedObject`, o mesmo que o hook `useAudioPlayer` usa). A primeira versão com `remove()` deixou as 9 + 9 threads vivas; a versão final usa `release()`. **Resultado** (03 §6): 10 s e 2 min depois do treino, `AudioTrack` = 0 e `ExoPlayer:*` = 0–1 (baseline: 37 Loader + 9 Playback + 9 AudioTrack). O total de threads ficou em 54, contra 109 no baseline. **iOS (Fase 6, 03 §12): sem melhora** nas threads (~30) e na memória (+10–16 MB) que ficam depois do treino no simulador; a origem no iOS não é o ExoPlayer e segue como hipótese (sessão de áudio, `expo-speech`, AVPlayer), a investigar com o Instruments num iPhone.

## PERF-003 — Reconciliação de lembretes reagenda os 48 alarmes a cada volta ao app

1. **ID**: PERF-003
2. **Título**: Cancelar e reagendar todos os lembretes em cada foreground, registro de água e mudança de ajuste
3. **Gravidade**: P2
4. **Arquivo e linha**: `src/features/schedule-hydration-reminders/index.ts:413-479` (`reconcileHydrationNotifications`), `:485-496` (`cancelScheduledWithPrefix`); gatilhos: `src/app/providers/AppRootProvider.tsx:108-117` (todo `AppState → active`), `src/app/store/useHydroTempoStore.ts:343-363` (`scheduleReconcile`/`reconcileNotificationsNow`, chamados por água, perfil, ajustes, recipientes)
5. **Módulo**: `features/schedule-hydration-reminders`, `app/bootstrap/hydrationSurfaces`
6. **Descrição técnica**: cada reconciliação (a) lê o progresso do dia no SQLite, (b) registra de novo a categoria interativa, (c) busca todas as notificações agendadas, (d) cancela todas as `hid_*` (até 48) e (e) agenda até 48 de novo, **uma por vez com `await`**. Depois, `refreshHydrationSurfaces` relê progresso e sequência e atualiza o widget. Não há trava: duas reconciliações podem rodar em paralelo (bootstrap + foreground, ou foreground + água).
7. **Causa raiz**: a estratégia é "apagar e recriar", em vez de comparar o conjunto desejado com o existente.
8. **Evidência**:
   - `dumpsys alarm`: **48 alarmes** `expo.modules.notifications.NOTIFICATION_EVENT` registrados para o app;
   - 5 ciclos de HOME → voltar: o processo gastou **150–210 ms de CPU nos 4 s seguintes à volta, contra 60–70 ms nos 4 s de repouso**, ou seja, cerca de 80–140 ms a mais por foreground. O custo no `system_server` (AlarmManager, NotificationManager) não entra nessa conta;
   - cálculo pelo código: ~97 chamadas nativas assíncronas por reconciliação.
9. **Impacto**: CPU e bateria a cada desbloqueio ou volta ao app, inclusive na transição `inactive → active` do iOS (ex.: puxar a Central de Controle). No Android há escrita no AlarmManager (wakeups). Responsividade: as promises disputam a JS thread logo na volta, quando o usuário tende a tocar em "registrar água".
10. **Plataformas**: Android e iOS.
11. **Solução proposta** (sem mudar regra de negócio):
    1. **Diff**: calcular os gatilhos desejados (já é feito em `computeHydrationReminderTimestamps`), ler os agendados (`getAllScheduledNotificationsAsync`, já é feito) e só cancelar ou criar os que mudaram (comparar data, corpo e som);
    2. **Serializar** com uma promise compartilhada: uma reconciliação por vez, e a última pedida vence;
    3. Registrar a categoria interativa só quando recipientes, unidade ou idioma mudarem (guardar uma chave em memória).
12. **Exemplo**:
    ```ts
    let inflight: Promise<HydrationReconcileResult> | null = null; let rerun = false;
    export function reconcileSerialized(opts) {
      if (inflight) { rerun = true; return inflight; }
      inflight = (async () => { let r; do { rerun = false; r = await reconcileDiff(opts); } while (rerun); return r; })()
        .finally(() => { inflight = null; });
      return inflight;
    }
    // reconcileDiff: desired = computeHydrationReminderTimestamps(...); existing = getAllScheduled() filtrado por 'hid_'
    // cancelar ids cujo (data|corpo) != desejado; agendar só ids ausentes/alterados.
    ```
13. **Esforço**: M
14. **Risco**: médio. Lembrete é função central e existem testes em `__tests__/notifications-and-widget.test.ts`. Atenção ao texto do corpo, que depende do restante do dia: se ele muda a cada copo, o diff ainda reagenda tudo após um registro de água. Isso continua correto, só economiza menos.
15. **Validação**: repetir os 5 ciclos de foreground. Critério: CPU extra por foreground ≤ 40 ms e **zero** cancelamentos quando nada mudou (contar pelo `dumpsys alarm` antes e depois e pelos IDs). Os testes de notificação devem passar.
16. **Evidência**: confirmado por profiling (CPU por foreground, alarmes) + código.

> **Atualização da Fase 3 (27/11/2026): corrigido.** `applyHydrationPlan()` passou a reconciliar por diff. Cada lembrete agendado guarda uma assinatura (data + conteúdo) no kvStore (`hydrotempo.hydration_schedule.v1`); um lembrete só é cancelado ou criado se sumiu do sistema ou se a assinatura mudou. Os demais `hid_*` (IDs antigos, "Adiar 30m" pendente, teste) continuam sendo cancelados, como antes. Para o diff funcionar, **os IDs passaram a vir da data** (`hid_YYYYMMDDHHmm`, antes `hid_slot_N`, que mudavam todos quando um lembrete passava). A alternância do texto passou a usar a posição do lembrete dentro do dia, então lembretes seguidos continuam diferentes; só o último de um dia e o primeiro do dia seguinte podem repetir. As chamadas ficaram **serializadas** (uma por vez; as que chegam durante uma execução viram uma única execução seguinte com as opções mais recentes). A categoria interativa só é registrada de novo quando os botões mudam. Na estratégia `ADAPTIVE` (padrão), os horários de *hoje* dependem do relógio e ainda são reagendados quando mudam; os dos dias seguintes ficam estáveis. **Resultado** (03 §8): em 5 voltas ao app sem mudança de dados, os alarmes **não mudaram nenhuma vez** (antes: mudavam em todas) e o CPU extra por volta caiu de 140–270 ms para 70–120 ms (mesma sessão). 9 testes novos em `__tests__/reminder-schedule-diff.test.ts`.

## PERF-004 — `refreshAll` com serialização dupla e consultas redundantes por registro de água

1. **ID**: PERF-004
2. **Título**: Cada copo registrado provoca de 3 a 4 releituras do dia e serializações JSON completas
3. **Gravidade**: P2
4. **Arquivo e linha**: `src/app/store/useHydroTempoStore.ts:98-106` (`keepIfSame` com `JSON.stringify(prev) === JSON.stringify(next)`), `:317-341` (`refreshAll`), `:401-430` (`quickLogContainer`); `src/app/bootstrap/hydrationSurfaces.ts:53-55`; `src/features/schedule-hydration-reminders/index.ts:427-428`
5. **Módulo**: store global (zustand) + bootstrap de superfícies
6. **Descrição técnica**: um toque em "registrar água" faz:
   - `refreshAll('hydration')`: `getHydrationProgressForDate` (2 SELECTs + INSERT + UPDATE, ver PERF-008), `computeStreaks` (varredura total, PERF-009) e `keepIfSame` serializando **prev e next** do progresso e da sequência;
   - 1,2 s depois, `reconcileNotificationsNow` → `reconcileHydrationNotifications` chama `getHydrationProgressForDate` e `getActiveContainers` de novo, e em seguida `refreshHydrationSurfaces` chama `getHydrationProgressForDate` **e** `computeStreaks` de novo.
   
   Com `scope = 'all'` (perfil, ajustes, recipientes, bootstrap, foreground), `keepIfSame` também serializa a **árvore completa de treinos** (blocos + exercícios) duas vezes, além de settings, profile e containers.
7. **Causa raiz**: `keepIfSame` usa `JSON.stringify` como comparação profunda genérica, e cada camada lê o SQLite de novo em vez de receber os dados já lidos.
8. **Evidência**: leitura do código, com a sequência de chamadas acima. O custo em ms ainda **não foi medido**, porque exige um perfil de CPU do Hermes (o procedimento está em 03 e 05).
9. **Impacto**: tempo da JS thread no toque (latência de interação) e GC por strings grandes. Cresce com o número de treinos e com o histórico.
10. **Plataformas**: ambas.
11. **Solução proposta**: (a) trocar `keepIfSame` por comparação estrutural rasa por campo (`shallow` do zustand por item, ou comparar `updatedAt`/ids). As entidades já têm `updatedAt`. (b) Passar `progress`/`streaks` já calculados de `refreshAll` para `refreshHydrationSurfaces` e `reconcileHydrationNotifications`, que já aceitam parâmetros opcionais. Não reler.
12. **Exemplo**:
    ```ts
    import { shallow } from 'zustand/shallow';
    const sameList = <T extends { id: string; updatedAt?: string }>(a: T[], b: T[]) =>
      a.length === b.length && a.every((x, i) => x.id === b[i]!.id && x.updatedAt === b[i]!.updatedAt);
    patch.workouts = sameList(prev.workouts, next) ? prev.workouts : next;
    patch.todayHydration = shallow(prev.todayHydration, th) && prev.todayHydration.logs.length === th.logs.length ? prev.todayHydration : th;
    ```
    (Validar campo por campo que o critério "igual" não esconde mudanças, como editar o volume de um log sem mudar a contagem; para logs, usar id + volume + loggedAt.)
13. **Esforço**: M
14. **Risco**: médio. Uma comparação errada deixa a interface desatualizada. É preciso ter testes de store cobrindo edição de log, edição de treino e troca de dia.
15. **Validação**: perfil de CPU do Hermes no fluxo "10 copos seguidos" (`s2-water`). Medir o tempo de JS por toque antes e depois (meta: −50%) e verificar a interface atualizada nos testes.
16. **Evidência**: confirmado por código; impacto em ms é hipótese a medir.

> **Atualização da Fase 3 (27/11/2026): feito, sem ganho medido.** `keepIfSame` usa `deepEqual` (`src/shared/lib/deepEqual.ts`, para na primeira diferença) em vez de dois `JSON.stringify`. A reconciliação e o widget passaram a reaproveitar o progresso do dia, as sequências e os recipientes que a store acabou de ler (só se forem do mesmo dia lógico; senão, leem do SQLite como antes). A tarefa em segundo plano lê uma vez e compartilha. Por registro de água, saem 2 leituras de progresso (cada uma com 2 SELECTs + escrita) e 1 varredura de sequências. **Medição** (03 §8, 10 copos × 3 rodadas, mesma sessão): JS 39–53 ticks antes e 39–56 depois, **sem diferença mensurável** com o volume de dados do teste (1 dia de histórico, 3 treinos). O ganho esperado cresce com o histórico e o número de treinos, e não foi medido.

## PERF-005 — `dataRevision` invalida todas as consultas derivadas a cada refresh

1. **ID**: PERF-005
2. **Título**: Contador global de revisão refaz consultas SQLite de telas não relacionadas
3. **Gravidade**: P2
4. **Arquivo e linha**: `useHydroTempoStore.ts:340` (`dataRevision: prev.dataRevision + 1` em **todo** `refreshAll`); consumidores: `src/pages/today-overview/useWeekStrip.ts:22-59`, `src/pages/history-analytics/HistoryPage.tsx:44-55`, `TrendsView.tsx:30-33`, `DayLogsSheet.tsx:25`, `RetroWaterSheet.tsx:37`, `src/pages/settings/GoalsSettingsPage.tsx:46`, `DataManagementSettingsPage.tsx:39`, `src/pages/workouts-list/WorkoutDetailPage.tsx:44`
5. **Módulo**: store + páginas
6. **Descrição técnica**: qualquer refresh, inclusive um registro de água ou um foreground sem nenhuma mudança, incrementa `dataRevision`. Todos os `useMemo` que o usam rodam de novo: o mês do calendário (`getMonthCalendarSummaries`), o período de tendências (`getPeriodAnalytics`, até 12 meses), a semana do Hoje (que consulta o mês inteiro, e até 2 meses na virada), o detalhe do treino etc. As tabs usam `freezeOnBlur` (`app/(tabs)/_layout.tsx:15`), mas o recálculo apenas fica para quando a tab volta a ter foco. As telas de Stack (Ajustes › Metas, Dados, Detalhe do treino) não são congeladas.
7. **Causa raiz**: invalidação grossa, porque um único contador representa "algo mudou".
8. **Evidência**: código (o incremento não tem condição). O número de consultas extras por ação sai do código: o Hoje faz 1–2 consultas de mês por copo; a History, ao ganhar foco, faz 3 consultas.
9. **Impacto**: JS thread e SQLite síncrono, logo latência no toque e na troca de tab. É pequeno hoje e cresce com o histórico.
10. **Plataformas**: ambas.
11. **Solução**: dividir em revisões por domínio (`hydrationRevision`, `workoutRevision`, `settingsRevision`) e só incrementar quando o `patch` realmente mudou alguma referência (`keepIfSame` já diz isso).
12. **Exemplo**:
    ```ts
    const hydChanged = patch.todayHydration !== prev.todayHydration || patch.streaks !== prev.streaks;
    set({ ...patch, ...extra, hydrationRevision: prev.hydrationRevision + (hydChanged ? 1 : 0) });
    // useWeekStrip: depende de workoutRevision (status de treino), não de água
    ```
13. **Esforço**: P–M
14. **Risco**: médio, porque uma tela pode deixar de atualizar. Cada consumidor precisa ser revisto quanto à fonte de dados que realmente usa.
15. **Validação**: instrumentar temporariamente (só no build de profiling) um contador de chamadas de `getMonthCalendarSummaries`/`getPeriodAnalytics` no fluxo `s2-water` (meta: 0 chamadas de tendências e ≤ 1 de mês por copo). Os testes de UI das telas devem continuar passando.
16. **Evidência**: confirmado por código.

> **Atualização da Fase 4 (27/11/2026): o problema era outro, um bug de dados desatualizados, e foi corrigido.** Medindo com o SQLite instrumentado (temporário), um copo registrado custa 15 consultas e ~1,6 ms, e abrir o Histórico inteiro, 24 consultas e ~3 ms. Mas voltar ao Histórico depois de novos registros fazia **0 consultas**, e a tela continuava mostrando os valores antigos: Histórico com 400 ml e 2 registros enquanto o Hoje mostrava 800 ml e 4. **Causa**: o React Compiler (ligado em `app.json`) recria as dependências dos `useMemo` a partir do que o corpo usa. O padrão `void dataRevision; return consulta()` não tem efeito, então o compilador **descartava `dataRevision`**, como mostrou a saída do `babel-plugin-react-compiler` 1.0.0 (memo dependendo só de `ym.m`/`ym.y`). Afetava **10 consultas em 8 arquivos**: Histórico (mês, dia, sessões), Tendências, semana do Hoje (`useWeekStrip`), detalhe do dia, água retroativa, Metas, Dados e detalhe do treino. **Correção**: helper `readAt(revision, read)` (`src/shared/lib/readAt.ts`); com a revisão como argumento de uma chamada, o compilador não a descarta. A saída do compilador foi conferida nos 8 arquivos, e o teste `__tests__/compiler-safe-revisions.test.ts` impede a volta do padrão. Validado no app: o mesmo cenário agora mostra 800 ml no Histórico. A divisão em revisões por domínio (item 11) **não foi feita**, porque recalcular custa ~1,6–3 ms (medido) e não justifica o risco.

## PERF-006 — Loop de 100 ms + barra animada mantêm CPU e GPU ocupadas durante todo o treino

1. **ID**: PERF-006
2. **Título**: Custo contínuo do player de treino
3. **Gravidade**: P2
4. **Arquivo e linha**: `WorkoutPlayerPage.tsx:229-293` (`setInterval` de 100 ms; `getSnapshot()` a cada tick; string de chave a cada tick), `src/features/run-workout-session/timerEngine.ts:441-507` (`getSnapshot` aloca um objeto, um `Set` e percorre os passos até o atual), `:533-542` (`findStepIndexForOffset` linear a cada tick), `WorkoutPlayerPage.tsx:787` (`<Bar … smoothMs={1000}>`, animação linear contínua)
5. **Módulo**: página do player + motor de timer
6. **Descrição técnica**: a JS thread acorda 10×/s. Em cada tick, o motor avança, gera um snapshot novo (alocação + laço O(passo atual)), monta uma string de chave e compara. Com a chave, o React re-renderiza só cerca de 1×/s, o que é bom. A barra de progresso total anima de forma linear por 1 s a cada segundo, então o UI thread e a GPU produzem frames sem parar durante o treino inteiro.
7. **Causa raiz**: precisão de 100 ms escolhida de propósito (cues no segundo exato), somada a uma animação que nunca para. A divisão do custo entre JS, UI e áudio ainda **não foi isolada**.
8. **Evidência**: build release, Tabata de 4 min, 3 janelas de 60 s: **8,8% / 10,5% / 11,8% de um núcleo**, contra **1,5%** com o app parado no Hoje. `gfxinfo` em 3 min de treino sem toque: **6.885 frames (~38 fps contínuos)**. Parte dessa CPU vem das threads do PERF-001.
9. **Impacto**: bateria em treinos longos, com a tela sempre ligada (`keep-awake`). Em aparelhos fracos, menos folga para os cues de áudio.
10. **Plataformas**: ambas.
11. **Solução proposta**, só depois de isolar o custo com o perfil de CPU do Hermes e um trace Perfetto:
    - montar a chave direto dos campos do motor, sem `getSnapshot()` a cada tick; chamar `getSnapshot()` só quando a chave mudar;
    - manter `completedWorkSetsCount`/`completedBlocks` incrementais no motor (atualizar ao entrar em passo), não recalcular;
    - `findStepIndexForOffset`: começar a busca de `currentStepIndex` (os passos são ordenados);
    - avaliar uma barra que anima até o fim do passo com uma única `withTiming(duração restante)` (reiniciada em pausa ou ajuste), em vez de 1 s por segundo. Isso não reduz frames; só reduz trabalho JS → UI. Reduzir frames exigiria mudar o visual (ex.: atualizar a barra a 1 Hz sem interpolação), o que **não** é recomendado sem aval de design.
    - **Não** reduzir o tick de 100 ms sem medir a precisão dos cues: é uma regra de produto.
12. **Exemplo**:
    ```ts
    // timerEngine: chave barata, sem alocação de snapshot
    renderKey(): string { const s = this.plan!.steps[this.currentStepIndex]!; /* ...só números... */ }
    // player:
    const key = engine.renderKey();
    if (key !== renderKeyRef.current || events.length) { renderKeyRef.current = key; setSnapshot(engine.getSnapshot()); }
    ```
13. **Esforço**: M
14. **Risco**: médio (motor coberto por `__tests__/domain-and-engines.test.ts`; manter a semântica de `getSnapshot`).
15. **Validação**: CPU média em 3 janelas de 60 s no mesmo treino (meta: −30% depois de PERF-001 corrigido, para isolar). Os testes do motor devem passar. O desvio dos cues tem de ficar ≤ 100 ms (gravação com áudio).
16. **Evidência**: sintoma confirmado por profiling; atribuição das causas é hipótese.

> **Atualização da Fase 2 (27/11/2026): investigado e corrigido em parte.** A divisão do custo foi medida por thread (`/proc/<pid>/task/*/stat`, 60 s de treino, release). **JS (`mqt_v_js`) ≈ 0,7–1% de um núcleo**, então o loop de 100 ms e o `getSnapshot()` são baratos, e as otimizações do motor (item 11, tópicos 1–3) **não foram feitas**: não trariam ganho mensurável e mexeriam num código crítico. O custo real vem da **barra de progresso total animada** (`smoothMs={1000}`), que faz a tela redesenhar em toda vsync. Experimento com a barra sem animação no Tabata: frames de 3.885 para 199 e CPU do processo de 2.897 para 462 ticks. **Correção aplicada**, com aval do usuário: a `Bar` (`src/shared/ui/kit/Ring.tsx`) só desliza quando o passo é visível (≥ 1 pixel físico, usando a largura da janela como limite superior da largura da barra). Abaixo disso, aplica o valor direto. **Não há mudança visível**: em treinos curtos a barra continua deslizando, e em treinos longos o passo por segundo é menor que 1 px. Num celular de 1080 px de largura, a animação deixa de rodar em treinos de mais de ~18 min. **Resultado A/B na mesma sessão** (03 §7): treino de 60 min, frames −96% (3.302 → 122) e CPU do processo −91% (3.274 → 283 ticks/60 s); Tabata sem mudança (esperado). Pendente: em treinos curtos o custo continua o mesmo, e reduzi-lo exigiria mudar o visual (opção oferecida e não escolhida).

## PERF-007 — Checkpoint síncrono a cada 5 s serializa o plano inteiro

1. **ID**: PERF-007
2. **Título**: `JSON.stringify` do plano + escrita SQLite síncrona na JS thread a cada 5 s e a cada evento
3. **Gravidade**: P2
4. **Arquivo e linha**: `WorkoutPlayerPage.tsx:261-267`; `timerEngine.ts:509-525` (checkpoint inclui `plan` completo); `src/shared/lib/kvStore.ts:46-55` (`setString` grava em `memoryFallback` **e** no nativo) e `:16-20` (verificação `JEST_Worker_ID` nunca bate; a variável real é `JEST_WORKER_ID`)
5. **Módulo**: player + `shared/lib/kvStore`
6. **Descrição técnica**: a cada 5 s, e em toda troca de passo, o checkpoint (com o **plano compilado completo**: todos os passos com `effectiveConfig`) é serializado e gravado de forma síncrona (`setItemSync`). Uma cópia da string fica ainda no `Map` em memória, sem necessidade no dispositivo.
7. **Causa raiz**: o checkpoint carrega dados imutáveis (o plano) junto com o estado mutável, e o fallback em memória é preenchido mesmo com backend nativo.
8. **Evidência**: código. O tamanho do JSON por plano e o tempo de escrita **não foram medidos**: precisa de um log temporário de `cp.length` e `performance.now()` num build de profiling.
9. **Impacto**: picos curtos na JS thread durante o treino, perto dos cues de troca de passo, além de memória duplicada.
10. **Plataformas**: ambas.
11. **Solução**: (a) gravar o plano **uma vez** no início (`ACTIVE_WORKOUT_PLAN`) e, a cada 5 s, só o estado (≈ 300 bytes); a restauração junta os dois. (b) `memoryFallback` só quando não há backend nativo. (c) Corrigir o nome da variável de ambiente do Jest.
12. **Exemplo**:
    ```ts
    setString(key, value) {
      const backend = getBackend();
      if (backend) { try { backend.setItemSync(key, value); return; } catch {} }
      memoryFallback.set(key, value);
    }
    ```
13. **Esforço**: P (kvStore) + M (checkpoint dividido, com compatibilidade de leitura do formato antigo)
14. **Risco**: médio. A restauração de um treino "órfão" (`RF-TRN-010`) é crítica, e é preciso ler checkpoints no formato antigo.
15. **Validação**: medir bytes e ms por checkpoint antes e depois. Matar o processo no meio do treino e conferir a restauração. Testes `sqlite-integration` devem passar.
16. **Evidência**: confirmado por código; custo é hipótese.

> **Atualização da Fase 3 (27/11/2026): não feito, por decisão baseada em dados.** Na Fase 2 (03 §7.2), a thread JS inteira durante o treino, com checkpoint incluído, ficou em ~1% de um núcleo. Dividir o checkpoint mexe na restauração de treino interrompido (`RF-TRN-010`) por um ganho que não apareceria nas medições. Fica reavaliável com uma medição de ms por checkpoint num aparelho físico fraco. As correções pequenas do kvStore (cópia em memória, nome da variável do Jest) também ficaram de fora: o ganho de memória é de poucos KB.

## PERF-008 — Leitura de progresso diário escreve no SQLite

1. **ID**: PERF-008
2. **Título**: `getHydrationProgressForDate` faz `INSERT OR IGNORE` + `UPDATE` a cada leitura
3. **Gravidade**: P3
4. **Arquivo e linha**: `src/entities/hydration-log/index.ts:313-360` (`ensureAndSyncDailySummaryHydration`), chamado em `:500`; usos em leitura: `HistoryPage.tsx:48-51` (cada dia selecionado), `refreshAll`, reconciliação, widget
5. **Módulo**: `entities/hydration-log`
6. **Descrição técnica**: um getter recalcula o total do dia e regrava `daily_summaries` sempre, mesmo sem mudança. Navegar pelo calendário gera escritas em WAL.
7. **Causa raiz**: sincronização "preguiçosa" do resumo diário feita no caminho de leitura.
8. **Evidência**: código.
9. **Impacto**: I/O e checkpoints de WAL desnecessários, mais tempo síncrono na JS thread. Baixo por chamada.
10. **Plataformas**: ambas.
11. **Solução**: fazer o UPDATE só se os valores mudaram (`UPDATE … WHERE logical_date = ? AND (total IS NOT ? OR …)`), ou mover a sincronização para os caminhos de escrita (registrar, editar ou remover log, mudar meta), que já existem.
12. **Exemplo**: `UPDATE daily_summaries SET hydration_consumed_ml = ?, hydration_goal_met = ? WHERE logical_date = ? AND (hydration_consumed_ml IS NOT ? OR hydration_goal_met IS NOT ?);`
13. **Esforço**: P
14. **Risco**: baixo a médio (a consistência do resumo afeta as sequências).
15. **Validação**: contar `changes` dos `runSync` no fluxo de navegação do calendário (meta: 0). Testes de domínio devem passar.
16. **Evidência**: confirmado por código.

> **Atualização da Fase 3 (27/11/2026): corrigido.** O `UPDATE` em `ensureAndSyncDailySummaryHydration` só grava quando `hydration_consumed_ml` ou `hydration_goal_met` mudou. Com isso, o `updated_at` deixa de mudar em leituras. Teste novo em `__tests__/sqlite-integration.test.ts`: duas leituras seguidas não gravam nada, e um novo registro grava uma vez.

## PERF-009 — `computeStreaks` varre todo o histórico e roda de 2 a 3× por copo

1. **ID**: PERF-009
2. **Título**: Sequências recalculadas do zero (O(dias de uso)) várias vezes por ação
3. **Gravidade**: P3
4. **Arquivo e linha**: `src/entities/goal/index.ts:235-320`; chamadas: `useHydroTempoStore.ts:327`, `hydrationSurfaces.ts:54`
5. **Módulo**: `entities/goal`
6. **Descrição técnica**: lê todas as linhas de `daily_summaries` até hoje e percorre cada dia do calendário desde o primeiro uso (limite de 4.000 dias).
7. **Causa raiz**: falta cache ou cálculo incremental.
8. **Evidência**: código. Com o histórico do emulador (1 dia), o custo é desprezível; com 1–2 anos, são 365–730 linhas por chamada.
9. **Impacto**: cresce linearmente com o tempo de uso, na JS thread e no toque.
10. **Plataformas**: ambas.
11. **Solução**: (a) chamar uma vez por ação (PERF-004 já repassa o resultado); (b) memoizar por `(todayLogicalDate, versão de daily_summaries)` em memória, já que só a data de hoje muda o resultado no dia a dia. Uma versão incremental só se a medição mostrar necessidade.
12. **Exemplo**: `let streakCache: { key: string; value: StreaksSummary } | null` invalidado nas escritas de `daily_summaries`.
13. **Esforço**: P
14. **Risco**: baixo a médio (regras `RN-022` de dia de descanso).
15. **Validação**: banco de teste **gerado pelo próprio app** (registros reais em vários dias via fluxo Maestro com data do sistema alterada, sem dados fictícios inseridos direto). Medir ms por chamada com 365 dias. Testes de domínio devem passar.
16. **Evidência**: confirmado por código; impacto é hipótese dependente do histórico.

> **Atualização da Fase 3 (27/11/2026): número de chamadas reduzido, cache não feito.** Com o repasse de dados do PERF-004, `computeStreaks` passou de 2–3 para 1 chamada por registro de água no app (a tarefa em segundo plano faz 1). O cache sugerido no item 11b não foi feito: sem medição com histórico longo, não há como provar o ganho.

## PERF-010 — `zod` carregado no boot só para backup e restauração

1. **ID**: PERF-010
2. **Título**: 94 módulos do `zod` (~807 KB de fonte, 9,4% do código do bundle) avaliados no import da store
3. **Gravidade**: P3
4. **Arquivo e linha**: `src/app/store/useHydroTempoStore.ts:62-65` importa `clearHistorySelective`/`performFactoryReset` de `src/features/backup-restore-data/index.ts`, que importa `zod` no topo
5. **Módulo**: store / backup
6. **Descrição técnica**: o arquivo de backup mistura operações leves (limpar histórico, reset) com validação de importação (zod). Como a store importa o arquivo, o `zod` entra no caminho de boot.
7. **Causa raiz**: falta separação de módulos, e os imports são estáticos.
8. **Evidência**: `expo export --platform android` + source map: bundle Hermes de **5,2 MB**; agregando o `sourcesContent` por pacote, `zod` = **807 KB (9,4%)**, o 4º maior depois de react-native, expo-router e reanimated. `grep` mostra que só `backup-restore-data` importa `zod`.
9. **Impacto**: tempo de inicialização do JS (execução das fábricas de módulo) e memória do heap Hermes. A magnitude em ms **não foi medida** (precisa de um trace de inicialização).
10. **Plataformas**: ambas.
11. **Solução**: mover `clearHistorySelective`/`performFactoryReset` para um arquivo sem `zod`, e deixar o import de arquivo (com `zod`) só na tela Ajustes › Dados, com `require`/`import()` sob demanda. Alternativa: `zod/mini`, mas o primeiro passo dispensa mudar a validação.
12. **Exemplo**: `src/features/backup-restore-data/reset.ts` (sem zod) e `index.ts` reexportando; a store importa de `reset.ts`.
13. **Esforço**: P
14. **Risco**: baixo.
15. **Validação**: refazer a análise do bundle (o script está em 05). O `zod` não deve ser exigido no boot: verificar com `metro` `--dump` ou com trace de `require`. Medir `Running "main"` até a primeira tela em 6 cold starts.
16. **Evidência**: confirmado pela análise do bundle; ganho de tempo é hipótese.

> **Atualização da Fase 5 (27/11/2026): feito, sem ganho mensurável no boot.** `clearHistorySelective`, `performFactoryReset` e `getLocalDataStats` foram para `src/features/backup-restore-data/local.ts` (sem `zod`). O `index.ts` reexporta essas funções, então a API não mudou. A store e a tela de Dados importam de `local.ts`. Exportar, importar e exportar preset passam a ser carregados sob demanda (`lazy.ts` → `import('./index')`) na tela de Dados e no detalhe do treino; antes, o módulo vinha junto com a árvore de rotas no boot. Validado no app: "Exportar backup agora" abre o seletor de compartilhamento do Android. **Medição** (6 cold starts por build, mesma sessão): `TotalTime` mediano de 696 → 685 ms e processo → `Running "main"` de 418 → 407 ms (−1,6% / −2,6%), **dentro do ruído** (até 150 ms entre execuções). Há um viés a favor do "depois": o "antes" rodou com 43 treinos e histórico, o "depois" com dados recém-criados. O bundle **não encolhe** (5,15 → 5,16 MB), porque o `zod` continua no bundle e só deixa de ser avaliado no boot. A expectativa de ≤ 4,8 MB do plano partia de uma premissa errada.

## PERF-011 — Dependências declaradas e não usadas

1. **ID**: PERF-011
2. **Título**: Pacotes sem nenhum import no código, alguns com módulo nativo autolinkado
3. **Gravidade**: P3
4. **Arquivo e linha**: `package.json` (dependencies)
5. **Módulo**: dependências
6. **Descrição técnica**: `grep` em `src/`, `app/` e `plugins/` não encontra import de: `react-hook-form`, `@hookform/resolvers`, `date-fns`, `expo-image`, `expo-glass-effect`, `expo-web-browser`, `expo-device`, `expo-symbols`. Os pacotes nativos (`expo-image`, `expo-glass-effect`, `expo-web-browser`, `expo-device`, `expo-symbols`) são autolinkados: entram no binário e são registrados no início do processo. `jest-expo` está em `dependencies` em vez de `devDependencies`.
7. **Causa raiz**: sobras do template ou do redesign.
8. **Evidência**: `grep -rnE "react-hook-form|@hookform|date-fns|expo-image|expo-glass-effect|expo-web-browser|expo-device|expo-symbols" src app plugins` → sem resultados. (`expo-constants`, `expo-font`, `expo-linking`, `expo-system-ui` são usados direta ou indiretamente e ficam fora.)
9. **Impacto**: tamanho do APK/IPA, tempo de build e um pouco do registro nativo no boot. Os pacotes JS sem import não vão para o bundle.
10. **Plataformas**: ambas.
11. **Solução**: confirmar com `npx expo-doctor` e um build limpo que nenhum plugin ou config depende deles, e então remover (`npm uninstall`). Mover `jest-expo` para dev.
12. **Exemplo**: `npm uninstall react-hook-form @hookform/resolvers date-fns expo-image expo-glass-effect expo-web-browser expo-device expo-symbols`
13. **Esforço**: P
14. **Risco**: baixo (algum uso dinâmico não detectado: o build e o e2e revelam).
15. **Validação**: build release e e2e `01-hydrotempo-full-flow.yaml` passando; comparar o tamanho do APK por ABI.
16. **Evidência**: confirmado por código.

> **Atualização da Fase 5 (27/11/2026): feito.** Removidos `react-hook-form`, `@hookform/resolvers`, `date-fns`, `expo-image`, `expo-web-browser`, `expo-device` e `expo-symbols` (opcional do `expo-router`, só para abas nativas, que o app não usa). `jest-expo` foi para `devDependencies`. **`expo-glass-effect` ficou**: é dependência direta do `expo-router`, e removê-la do projeto não tiraria o módulo nativo, além de poder quebrar o autolinking com pnpm. Resultado: APK release universal de **119,0 → 113,5 MB (−4,7%)**; `expo-doctor` 20/20.

## PERF-012 — Versões fora do SDK e peer `expo-asset` ausente

1. **ID**: PERF-012
2. **Título**: `expo-doctor` reprova 3 de 20 checagens
3. **Gravidade**: P3, com risco de estabilidade a observar
4. **Arquivo e linha**: `package.json`; `package-lock.json` + `pnpm-lock.yaml`
5. **Módulo**: dependências
6. **Descrição técnica**: (a) falta a dependência peer `expo-asset`, exigida por `expo-audio` ("Your app may crash outside of Expo Go"); (b) `expo` 58.0.26 quando o esperado é ~58.1.0, e 9 pacotes com patch atrasado (`expo-notifications`, `expo-router`, `expo-image` etc.); (c) há dois lockfiles.
7. **Causa raiz**: instalação sem `npx expo install --fix`.
8. **Evidência**: saída do `npx expo-doctor` (em 03). O build release no emulador **não** quebrou, porque os sons tocaram; mesmo assim, o peer ausente é um risco de comportamento diferente entre plataformas e builds EAS.
9. **Impacto**: estabilidade e correções de performance de patch não recebidas. O impacto em performance não foi medido.
10. **Plataformas**: ambas.
11. **Solução**: `npx expo install expo-asset` e `npx expo install --fix`; manter um só gerenciador de pacotes (decisão da equipe: pnpm ou npm).
12. **Exemplo**: —
13. **Esforço**: P
14. **Risco**: baixo a médio (atualizações de patch; rodar a suíte).
15. **Validação**: `npx expo-doctor` com 20/20, `tsc`, `lint`, `jest`, e2e.
16. **Evidência**: confirmado por ferramenta.

> **Atualização da Fase 1 (27/11/2026): corrigido.** Gerenciador definido: **pnpm** (`package-lock.json` removido). `expo-asset` adicionado (com plugin em `app.json`) e `npx expo install --fix` aplicado (`expo` 58.1.0 + patches). O `expo install` também incluiu automaticamente o plugin `expo-image` no `app.json`; ele foi retirado, porque o pacote está sem uso e tem remoção prevista em PERF-011. Para o pnpm aceitar a instalação, `pnpm-workspace.yaml` precisou de uma decisão sobre o build script de `@parcel/watcher`, que estava como placeholder: ficou **`false`** (não executar scripts de instalação). `npx expo-doctor`: **20/20**.

## PERF-013 — Configuração de build Android só no diretório gerado; APK universal; avisos de R8

1. **ID**: PERF-013
2. **Título**: O build release depende de ajustes em `android/` (CNG, gitignored)
3. **Gravidade**: P3
4. **Arquivo e linha**: `android/gradle.properties` (`android.enableMinifyInReleaseBuilds=true`, `reactNativeArchitectures=armeabi-v7a,arm64-v8a,x86,x86_64`); `app.json` não tem `expo-build-properties`
5. **Módulo**: configuração nativa
6. **Descrição técnica**: o minify (R8) está ligado no `android/` gerado, mas não há configuração equivalente versionada. Um `prebuild --clean` ou um build EAS pode gerar uma configuração diferente da medida. O APK release local é universal (4 ABIs) e tem **119 MB**. Em runtime, o log mostra avisos do `ExpoModulesV2` ("… does not implement Enumerable … R8 keeps an enum's entries … only when it does"), ou seja, um risco de enum com comportamento diferente só no release.
7. **Causa raiz**: configuração fora do controle de versão.
8. **Evidência**: `android/gradle.properties`, tamanho do APK e logcat do cold start (em 03).
9. **Impacto**: reprodutibilidade das medições e tamanho do download (a Play Store divide por ABI via AAB, então o impacto real é menor). Risco funcional no release.
10. **Plataformas**: Android.
11. **Solução**: declarar no `app.json` (via config plugin, por exemplo `expo-build-properties`, se a equipe aceitar a dependência, ou um plugin local como o `withHighRefreshRate`) o minify e o shrink de recursos. Investigar os avisos de R8 com os mantenedores do Expo e as regras keep.
12. **Exemplo**: plugin local que define `android.enableMinifyInReleaseBuilds=true` via `withGradleProperties`.
13. **Esforço**: P
14. **Risco**: baixo a médio (R8 pode remover classes; validar com e2e no release).
15. **Validação**: `npx expo prebuild --clean` seguido de build release, com as mesmas propriedades; e2e passando; tamanho do AAB por ABI.
16. **Evidência**: confirmado pelo build e pelo log.

> **Atualização da Fase 5 (27/11/2026): a parte de configuração não era problema.** `npx expo prebuild --platform android --clean` regenerou `gradle.properties` e as linhas de minify/shrink do `build.gradle` **idênticos** aos usados nas medições. O minify vem do template padrão do Expo SDK 58 e é reproduzível, então nenhum plugin foi criado. Os avisos de R8 do `ExpoModulesV2` vêm da biblioteca (não do código do app) e ficam para acompanhar com o Expo. O APK universal só afeta builds locais; a Play Store divide por ABI.

## PERF-014 — Portal de Sheet reenvia o nó a cada render do dono

1. **ID**: PERF-014
2. **Título**: `useLayoutEffect` sem dependências chama `portal.set` em todo render
3. **Gravidade**: P3
4. **Arquivo e linha**: `src/shared/ui/kit/Sheet.tsx:111-113`, `:46-55` (`setEntries` cria um array novo), `:70-83` (`SheetHost`)
5. **Módulo**: `shared/ui/kit/Sheet`
6. **Descrição técnica**: com a sheet aberta, cada render do componente dono gera um `setEntries` novo, que re-renderiza o `SheetPortalProvider` e o `SheetHost` (e, nele, a sheet). No player, o dono re-renderiza cerca de 1×/s com a sheet de pausa aberta. Com a sheet fechada, o `set(key, null)` devolve `prev` e não há custo.
7. **Causa raiz**: o padrão de portal empurra o conteúdo pelo estado, de propósito, para refletir sempre a versão mais nova.
8. **Evidência**: código. O fluxo `s3-sheets` (20 aberturas) não mostrou regressão de memória: PSS de 187,7 para 202,6 MB, que estabilizou depois (ver 03).
9. **Impacto**: renders extras localizados, baixo.
10. **Plataformas**: ambas.
11. **Solução**: só agir se o profiler do React mostrar custo. Seria possível comparar `props` e `visible` antes de chamar `set`, mas como `children` muda a cada render do dono, o ganho real é limitado. **Recomendação: monitorar e não mexer agora.**
12. **Exemplo**: —
13. **Esforço**: —
14. **Risco**: —
15. **Validação**: React Profiler com a sheet de pausa aberta no player.
16. **Evidência**: confirmado por código; impacto é hipótese (baixo).

## PERF-015 — Três idiomas do i18n carregados no boot

1. **ID**: PERF-015
2. **Título**: `pt-BR`, `en-US` e `es-ES` (base + UI) importados de forma estática
3. **Gravidade**: P3
4. **Arquivo e linha**: `src/shared/i18n/index.ts:4-6`, `src/shared/i18n/locales/**`
5. **Módulo**: `shared/i18n`
6. **Descrição técnica**: cerca de 136 KB de fonte (1,6% do bundle) de traduções. Só um idioma é usado por vez, mas os três objetos são criados no heap.
7. **Causa raiz**: imports estáticos.
8. **Evidência**: análise do bundle (`app:src/shared/i18n` = 136 KB).
9. **Impacto**: pequeno no boot e na memória do Hermes.
10. **Plataformas**: ambas.
11. **Solução**: carregar sob demanda (`require` condicional por idioma em `applyAppLocale`) e manter o idioma de fallback. **Prioridade baixa**: só fazer se a medição de boot mostrar ganho.
12. **Exemplo**: `const bundles = { 'pt-BR': () => require('./locales/pt-BR').ptBR, ... }`
13. **Esforço**: P
14. **Risco**: baixo a médio (fallback de chaves ausentes).
15. **Validação**: tempo de `Running "main"` até a primeira tela; testes de i18n.
16. **Evidência**: confirmado pelo bundle; ganho é hipótese.

> **Atualização da Fase 5 (27/11/2026): não feito.** A condição do plano era "só se 5.1 mostrar que o boot é sensível a módulos", e não mostrou (PERF-010).

## PERF-016 — Java heap cresce depois dos treinos

1. **ID**: PERF-016
2. **Título**: Java heap passou de 10 para 44 MB ao longo da sessão de testes
3. **Gravidade**: P3
4. **Arquivo e linha**: — (nativo; candidatos: players do PERF-002, notificação persistente do treino `src/features/workout-live-status/liveSurface.android.ts`)
5. **Módulo**: a determinar
6. **Descrição técnica**: `dumpsys meminfo`: Java Heap de **10,1 MB** (boot) → 14–21 MB (navegação, estável) → **31,6 MB** (início do 1º treino) → **42,9 MB** (fim do 1º) → **44,6 MB** (fim do 2º). A memória nativa estabilizou (~105 MB depois das navegações repetidas). Pode ser só o GC adiando a coleta, sem retenção real.
7. **Causa raiz**: desconhecida.
8. **Evidência**: série de `meminfo` em 03. Não foi feito dump de heap.
9. **Impacto**: potencial, em sessões longas com muitos treinos.
10. **Plataformas**: Android.
11. **Solução**: antes de corrigir, investigar: `adb shell am dumpheap` depois de 5 treinos seguidos, com GC forçado; analisar no Android Studio Profiler (dominators). Corrigir PERF-002 antes e medir de novo.
12. **Exemplo**: —
13. **Esforço**: M (investigação)
14. **Risco**: —
15. **Validação**: 5 treinos seguidos; o Java heap depois do GC volta a ≤ 1,2× o valor depois do 1º treino.
16. **Evidência**: hipótese pendente de validação.

## PERF-017 — Lista de treinos sem virtualização

1. **ID**: PERF-017
2. **Título**: `WorkoutsListPage` renderiza todos os treinos em `ScrollView`
3. **Gravidade**: P3
4. **Arquivo e linha**: `src/pages/workouts-list/WorkoutsListPage.tsx:198-209`
5. **Módulo**: página de treinos
6. **Descrição técnica**: todas as linhas são montadas de uma vez. Com os treinos semeados (poucos), não há problema mensurável. Uma lista de dezenas de treinos criados pelo usuário aumentaria o tempo de montagem da tab e a memória de views.
7. **Causa raiz**: escala não prevista.
8. **Evidência**: código. No emulador, com o volume atual, o scroll e a navegação não mostraram diferença em relação à calibração do emulador (ver 03).
9. **Impacto**: hipotético; depende do volume.
10. **Plataformas**: ambas.
11. **Solução**: **não migrar agora**. Definir um limite (ex.: > 30 treinos) e, se a medição com dados reais criados pelo app mostrar custo, migrar para `FlatList` (já incluso no RN; não precisa de FlashList).
12. **Exemplo**: —
13. **Esforço**: P–M
14. **Risco**: baixo a médio (reordenação e favoritos).
15. **Validação**: criar 40 treinos pelo editor (fluxo Maestro) e medir o tempo de foco da tab e os Views no `meminfo`.
16. **Evidência**: hipótese.

> **Atualização da Fase 4 (27/11/2026): investigado, migração não feita.** Criei 40 treinos pelo próprio app (Duplicar, via Maestro) e medi a primeira abertura da aba Treinos (3 rodadas, release, emulador). Com **3 treinos**: JS 30–40 ms, UI 80–90 ms, +180 views. Com **43 treinos**: JS 80–100 ms, UI 130–160 ms, **+1.340 views**. O custo é linear (~1,5 ms de JS e ~29 views por treino) e pago uma vez por sessão, porque a aba fica montada (`freezeOnBlur`). Abaixo de 0,1 s mesmo nesse caso extremo, então a migração para `FlatList` não se justifica agora. **Limite sugerido para reavaliar**: usuários com mais de ~80 treinos, ou abertura da aba acima de 150 ms de JS num aparelho físico intermediário.

## PERF-018 — Sombra grande animada no Island (Android)

1. **ID**: PERF-018
2. **Título**: `shadowRadius: 17`, `shadowOpacity: 0.45` numa view que escala com mola
3. **Gravidade**: P3
4. **Arquivo e linha**: `src/shared/ui/kit/Island.tsx:232-235`
5. **Módulo**: `shared/ui/kit/Island`
6. **Descrição técnica**: com a New Architecture, a sombra do iOS é desenhada por camada, e no Android (API 28+) `shadow*` também é suportado. Uma sombra grande numa view com `transform` animado pode forçar o redesenho do blur a cada frame.
7. **Causa raiz**: escolha visual.
8. **Evidência**: código. O fluxo `s2-water` (10 Islands) mostrou "Slow issue draw commands" altos, **mas** o próprio app de Ajustes do sistema tem o mesmo padrão no emulador (calibração, em 03). Logo, é **inconclusivo** no emulador.
9. **Impacto**: hipotético, em GPU fraca.
10. **Plataformas**: Android e iOS.
11. **Solução**: medir num dispositivo físico com o GPU rendering profile. Só então avaliar uma sombra pré-renderizada ou mais leve, sem mudar o visual de forma perceptível.
12. **Exemplo**: —
13. **Esforço**: P
14. **Risco**: visual.
15. **Validação**: `gfxinfo` em aparelho físico, 10 Islands, P95 de frame antes e depois.
16. **Evidência**: hipótese.

---

## Verificado e sem problema (não exige ação)

- **Vazamento de memória na navegação**: 3 repetições extras de 10 ciclos entre as 4 tabs mantiveram Native Heap em **105,1 / 105,4 / 105,2 MB** e Views em **905**. Há platô, sem crescimento progressivo.
- **Listeners e timers**: `AppState` (`AppRootProvider.tsx:110`, `WorkoutPlayerPage.tsx:303`), `BackHandler` (`Sheet.tsx:148`, `OnboardingPage.tsx:85`), `setInterval` do player e timers do Island e do áudio têm limpeza.
- **Seletores da store**: as telas usam seletores granulares com `useShallow`; o provider raiz assina só os campos de tema (`AppRootProvider.tsx:79-93`).
- **Tema**: `AppThemeProvider` memoiza `tokens` e `value`.
- **Animações**: Bar, Ring, Sheet, Island e PressScale rodam no UI thread (Reanimated, `useAnimatedStyle`/`withTiming`), sem estado React por frame.
- **Re-render do player**: limitado a cerca de 1×/s por chave de render (`WorkoutPlayerPage.tsx:241-248`).
- **Debounces**: reconciliação (1.200 ms) e widget (800 ms) agrupam rajadas.
- **SQLite**: WAL, `synchronous = NORMAL` e índices nas consultas por data (`schema.ts:216-223`).
- **`QuickLogDock` `onScroll`**: `setFade` com o mesmo booleano não re-renderiza (o React ignora estado igual).
- **Tabs**: `freezeOnBlur: true` impede renders em tabs ocultas.
- **Taxa de quadros alta**: plugin `withHighRefreshRate` e `CADisableMinimumFrameDurationOnPhone` permitem 90/120 Hz. O emulador só oferece 60 Hz, então isso não foi validado.
