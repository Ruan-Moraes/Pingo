# 04 — Plano de otimização

Plano incremental derivado de [02](02-problemas-identificados.md). Regras:

- **Uma frente por vez.** Cada grupo é implementado, medido com o mesmo protocolo de [03](03-profiling-e-baseline.md) e registrado em [06](06-resultados-comparativos.md) antes de começar o próximo.
- Sem mudança de regra de negócio, de visual ou de funcionalidade. Itens que exigiriam isso estão marcados como **"requer aval"**.
- Sempre antes de fechar um grupo: `npx tsc --noEmit`, `npx expo lint`, `npm test`, e2e `e2e/01-hydrotempo-full-flow.yaml` no build release.
- Itens com evidência do tipo **hipótese** começam por uma etapa de investigação; a correção só entra se a investigação confirmar.

## Fase 1 — Vazamentos, retenção de recursos e bloqueios críticos

> **Status (27/11/2026): implementada; validada no Android, iOS pendente.** 1.1: `releaseWorkoutPlayers()` com `release()`. 1.2: causa raiz real = loop silencioso de 1 s, não o `seekTo`; corrigido com um WAV de silêncio de 30 s. 1.3: `expo-asset`, `expo install --fix`, só pnpm (`package-lock.json` removido; `@parcel/watcher` sem build script em `pnpm-workspace.yaml`). Resultados e critérios atendidos e não atendidos em [06](06-resultados-comparativos.md#fase-1--antes--depois-android-release-emulador). Pendências: teste manual de sincronia dos cues, remedição no iOS e investigação das ~14 threads acima do repouso que sobram depois do treino.

Não há P0. Esta fase trata a retenção de recursos nativos confirmada por profiling.

| Ordem | Item | Ação | Esforço | Risco |
|---|---|---|---|---|
| 1.1 | PERF-002 | Liberar players de áudio e o loop silencioso ao sair do player | P | Baixo |
| 1.2 | PERF-001 | Trace Perfetto para confirmar o gatilho dos `ExoPlayer:Loader`; depois, ajustar o reinício dos cues sem `seekTo` síncrono | M | Médio |
| 1.3 | PERF-012 | `npx expo install expo-asset` e `npx expo install --fix`; um só lockfile | P | Baixo/médio |

**Critérios de aceitação**
- Durante o Tabata de 4 min: pico de threads `ExoPlayer:Loader` ≤ 10 (baseline 61 por rajada; 180 threads no total).
- 2 min depois do fim do treino: `ExoPlayer:Loader` = 0, `ExoPlayer:Playback` = 0, `AudioTrack` = 0 (baseline 37 / 9 / 9).
- Total de threads com o app parado no Hoje depois do treino: ≤ 65 (baseline 109; 57 no boot).
- Cues de áudio no segundo correto (gravação com áudio; contagem 3-2-1 e conclusão), inclusive com a tela bloqueada.
- `npx expo-doctor`: 20/20.

## Fase 2 — Frame drops e uso das threads

> **Status (27/11/2026): concluída no Android.** 2.1: a investigação mostrou JS ≈ 0,7–1% de um núcleo e a barra animada como origem de ~95% dos frames. 2.2: **não feita**, porque o ganho seria imensurável e o risco, num motor crítico, não se justifica. 2.3: substituída, com aval do usuário, por "a barra só desliza quando o passo é ≥ 1 px físico" (sem mudança visível), com −96% de frames e −91% de CPU no treino de 60 min; o Tabata ficou igual. 2.4: pendente (exige aparelho físico). O critério de CPU "≤ 7%" deixou de fazer sentido como valor absoluto neste emulador (renderização por software, 03 §6.1) e foi substituído pela comparação A/B na mesma sessão. Detalhes em [03 §7](03-profiling-e-baseline.md) e [06](06-resultados-comparativos.md).

| Ordem | Item | Ação | Esforço | Risco |
|---|---|---|---|---|
| 2.1 | PERF-006 (investigação) | Perfil de CPU do Hermes + Perfetto durante o treino, para dividir o custo entre o tick JS, a barra (UI) e o áudio | P | — |
| 2.2 | PERF-006 | Chave de render sem `getSnapshot()` por tick; contadores incrementais no motor; busca de passo a partir do atual | M | Médio |
| 2.3 | PERF-006 (barra) | Uma `withTiming` até o fim do passo, em vez de 1 s por segundo. **Não** reduzir a fluidez visual sem aval | P | Baixo |
| 2.4 | PERF-018 (investigação) | Medir a sombra do Island num aparelho físico; só agir se o P95 piorar | P | — |

**Critérios de aceitação**
- CPU média do processo no Tabata de 4 min (3 janelas de 60 s): ≤ 7% de um núcleo (baseline 8,8–11,8%, **já descontada a Fase 1**: medir de novo depois dela e recalcular a meta como −30% sobre o novo valor).
- Precisão dos cues inalterada (desvio ≤ 100 ms).
- Testes `__tests__/domain-and-engines.test.ts` passando.
- Sem piora de jank no `gfxinfo` em relação à própria baseline (no emulador, só comparação relativa).

## Fase 3 — Memória e CPU (store, SQLite, lembretes)

> **Status (27/11/2026): concluída no Android, com dois itens não feitos por decisão baseada em dados.** 3.1 ✔ (diff + serialização + IDs por data; 0/5 reagendamentos e −57% de CPU extra por foreground). 3.2 ✔ e 3.3 ✔ parcial (deepEqual, repasse de dados, 1 chamada de sequências), **sem ganho mensurável** com o volume de dados atual. 3.4 ✔ (UPDATE condicional, verificado por teste). 3.5 ✘ não feito: o JS do treino inteiro é ~1% de um núcleo, e mexer na restauração de treino não se justifica. 3.6 pendente (dump de heap). O critério "ms de JS por toque −50%" não foi atingido; a medição mostra que, com os dados atuais, esse custo já é pequeno. Detalhes em [03 §8](03-profiling-e-baseline.md) e [06](06-resultados-comparativos.md).

| Ordem | Item | Ação | Esforço | Risco |
|---|---|---|---|---|
| 3.1 | PERF-003 | Reconciliação de lembretes por diff + serializada; categoria registrada só quando muda | M | Médio |
| 3.2 | PERF-004 | Substituir `JSON.stringify` em `keepIfSame` por comparação estrutural; repassar progresso e sequências já lidos | M | Médio |
| 3.3 | PERF-009 | Uma chamada de `computeStreaks` por ação + cache invalidado nas escritas | P | Baixo/médio |
| 3.4 | PERF-008 | UPDATE condicional em `ensureAndSyncDailySummaryHydration` | P | Baixo/médio |
| 3.5 | PERF-007 | `kvStore` sem cópia em memória no dispositivo; checkpoint dividido em plano (1×) + estado (a cada 5 s), lendo o formato antigo | P+M | Médio |
| 3.6 | PERF-016 (investigação) | Dump de heap depois de 5 treinos (após a Fase 1); só corrigir se houver retenção | M | — |

**Critérios de aceitação**
- Foreground sem mudança de dados: **0** cancelamentos ou agendamentos de alarme; CPU extra por foreground ≤ 40 ms (baseline 80–140 ms).
- Fluxo `s2-water` (10 copos): tempo de JS por toque −50% no perfil Hermes (a baseline em ms precisa ser medida primeiro, ver 03 §5).
- Navegar 31 dias no calendário: 0 linhas alteradas em `daily_summaries`.
- Checkpoint: ≤ 1 KB por gravação periódica; restauração de treino órfão funcionando (matar o processo no meio do treino).
- Testes `sqlite-integration`, `notifications-and-widget` e `domain-and-engines` passando.

## Fase 4 — Componentes, listas, imagens e navegação

> **Status (27/11/2026): concluída no Android.** 4.1: a medição mostrou que a invalidação por `dataRevision` custa ~1,6–3 ms, mas revelou um **bug**: o React Compiler descartava o `dataRevision`, e 8 telas mostravam dados desatualizados. Corrigido com `readAt()` e um teste de proteção. As revisões por domínio não foram feitas, porque o custo medido é desprezível. 4.2: investigado com 43 treinos criados pelo app; custo linear e abaixo de 0,1 s, então a migração para `FlatList` não foi feita, e o limite para reavaliar está no doc 02. 4.3: sem ação, como previsto. Detalhes em [03 §9](03-profiling-e-baseline.md) e [06](06-resultados-comparativos.md).

| Ordem | Item | Ação | Esforço | Risco |
|---|---|---|---|---|
| 4.1 | PERF-005 | Revisões por domínio (`hydrationRevision`, `workoutRevision`, `settingsRevision`), incrementadas só quando algo mudou | P–M | Médio |
| 4.2 | PERF-017 (investigação) | Criar 40 treinos pelo editor (Maestro) e medir a tab de Treinos; migrar para `FlatList` só se houver custo | P–M | Baixo/médio |
| 4.3 | PERF-014 | Só monitorar (React Profiler com a sheet de pausa aberta). Sem ação prevista | — | — |

**Critérios de aceitação**
- Fluxo `s2-water`: 0 chamadas de `getPeriodAnalytics` e ≤ 1 chamada de `getMonthCalendarSummaries` por copo (contador temporário no build de profiling).
- Todas as telas que dependiam de `dataRevision` continuam atualizando (teste manual: registrar, editar e remover água; salvar e excluir treino; trocar de dia).
- Sem regressão de memória ou views no `s1-nav` (Native Heap estável ±5%).

## Fase 5 — Inicialização, dependências e segundo plano

> **Status (27/11/2026): concluída no Android.** 5.1 ✔ (backup sob demanda; sem ganho mensurável no boot). 5.2 ✔ (7 dependências removidas; APK −4,7%). 5.3 ✘ não feito, por condição do plano (o boot não se mostrou sensível). 5.4 ✔ sem mudança: o `prebuild --clean` provou que o minify vem do template e é reproduzível. Critérios: bundle ≤ 4,8 MB **não atingido** (premissa errada; o `zod` continua no bundle, só não é avaliado no boot); cold start sem piora ✔; `prebuild --clean` reproduzível ✔; e2e ✔ depois de corrigir a instabilidade do próprio teste. Detalhes em [03 §10](03-profiling-e-baseline.md) e [06](06-resultados-comparativos.md).

| Ordem | Item | Ação | Esforço | Risco |
|---|---|---|---|---|
| 5.1 | PERF-010 | Separar `reset`/`clearHistory` do módulo com `zod`; import sob demanda na tela de dados | P | Baixo |
| 5.2 | PERF-011 | Remover dependências sem uso e mover `jest-expo` para dev | P | Baixo |
| 5.3 | PERF-015 | Idioma sob demanda, **só se** 5.1 mostrar que o boot do JS é sensível a módulos | P | Baixo/médio |
| 5.4 | PERF-013 | Minify e shrink versionados via config plugin; investigar os avisos de R8 | P | Baixo/médio |

**Critérios de aceitação**
- Bundle: `zod` ausente do grafo de boot; tamanho do `.hbc` ≤ 4,8 MB (baseline 5,2 MB).
- Cold start (6 execuções, mediana de `TotalTime`): sem piora; meta ≤ 900 ms no emulador (baseline mediana 967 ms).
- Intervalo entre o processo criado e `Running "main"` no logcat: ≤ baseline (≈ 0,66 s).
- `prebuild --clean` + build release gera as mesmas propriedades de minify; e2e passa.

## Fase 6 — Validação final e prevenção de regressões

> **Status (27/11/2026): concluída, com limitações.** Protocolo completo repetido no Android (03 §11) e no iOS (03 §12); consolidado em [06](06-resultados-comparativos.md#validação-final-fase-6--baseline--build-final). Scripts e fluxos de medição versionados em `e2e/perf/`, com o orçamento automático `pnpm perf:budget`. Sem CI no projeto: o orçamento foi verificado localmente (passa no build final e falha com um import proibido). Medição em aparelho físico não foi feita.

- Repetir **todo** o protocolo de 03 (cold/warm start, `s1`–`s5`, treino, foreground) e preencher [06](06-resultados-comparativos.md) com antes, depois e variação %.
- Repetir os cenários críticos num **dispositivo Android físico intermediário** e num iPhone, se a equipe tiver acesso, para validar o que o emulador não mede (jank absoluto, 120 Hz, bateria).
- Ativar os budgets e scripts de [05](05-prevencao-de-regressoes.md) no CI.

**Critérios de aceitação**
- Todos os critérios das fases 1–5 atendidos no mesmo ambiente da baseline.
- Nenhum teste existente quebrado; e2e passando no release.
- Budgets de 05 documentados e verificados ao menos uma vez no CI.

## Itens que exigem aval antes de qualquer mudança

- Reduzir a frequência do tick de 100 ms (precisão dos cues é requisito de produto).
- Mudar o comportamento visual da barra de progresso ou da sombra do Island.
- Escolha do gerenciador de pacotes (npm ou pnpm).
- Adicionar `expo-build-properties` em vez de um plugin local (é uma dependência nova).
