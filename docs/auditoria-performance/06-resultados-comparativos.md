# 06 — Resultados comparativos

> **Estado: Fases 1 a 6 concluídas (27/11/2026).** O consolidado final está em [Validação final](#validação-final-fase-6--baseline--build-final). As seções por fase registram o antes e depois de cada etapa. A seção "Fase 1" no fim deste documento traz antes, depois e variação. As tabelas de baseline abaixo continuam sendo a referência para as próximas fases. Preencher sempre **no mesmo ambiente e com o mesmo protocolo** de [03](03-profiling-e-baseline.md), sem estimativas.

## Condições dos testes

| Item | Baseline | Depois |
|---|---|---|
| Data | 27/11/2026 | |
| Commit / working tree | `3f81f7c` + alterações locais da branch `redesign/v2` | |
| Android | Emulador `Medium_Phone_API_37.0`, Android 17, arm64, 4 GB, 60 Hz, build release (R8) | |
| iOS | Simulador iPhone 17, iOS 27.2, build Release | |
| Host | Apple M4, macOS 27.2.1 | |
| Dados | Criados pelo app (onboarding + fluxos Maestro), sem dados fictícios | |
| Dispositivo físico | **Não usado** | |

## Android

| Métrica | Item | Antes | Depois | Variação % | Fase |
|---|---|---|---|---|---|
| Cold start, mediana `TotalTime` (6×) | PERF-010/011/015 | 967 ms | | | 5 |
| Warm start, mediana (6×) | — | 123 ms | | | 5 |
| Processo → `Running "main"` (logcat) | PERF-010 | ~658 ms | | | 5 |
| Bundle `.hbc` | PERF-010/011 | 5,2 MB | | | 5 |
| `zod` no bundle | PERF-010 | 807 KB (9,4%), no boot | | | 5 |
| CPU em repouso no Hoje (60 s) | — | 1,53% | | | — |
| CPU no treino (média de 3 × 60 s) | PERF-001/006 | 10,36% (8,80–11,82) | | | 1–2 |
| Threads no treino (pico) | PERF-001 | 180 | | | 1 |
| `ExoPlayer:Loader` por rajada (pico) | PERF-001 | 61 | | | 1 |
| Threads no Hoje ~10 min depois do treino | PERF-001/002 | 109 (boot 57) | | | 1 |
| `ExoPlayer:Loader` / `Playback` / `AudioTrack` depois do treino | PERF-001/002 | 37 / 9 / 9 | | | 1 |
| CPU extra por foreground (média de 5) | PERF-003 | +98 ms (80–140) | | | 3 |
| Alarmes recriados num foreground sem mudança | PERF-003 | 48 | | | 3 |
| Java Heap depois de 2 treinos | PERF-016 | 44,6 MB | | | 3 |
| Native Heap depois de 3 repetições de `s1-nav` | — (controle) | 105,1 / 105,4 / 105,2 MB | | | — |
| Frames em 3 min de treino sem toque | PERF-006 | 6.885 | | | 2 |
| Jank `s1-nav` / `s2-water` / `s3-sheets` / `s5-history` (relativo) | — | 64,0 / 62,5 / 64,7 / 78,1% | | | 2–4 |
| Calibração do emulador (Ajustes do sistema) | — | 84,55% janky | | | — |
| `expo-doctor` | PERF-012 | 17/20 | | | 1 |

## iOS (simulador)

| Métrica | Item | Antes | Depois | Variação % | Fase |
|---|---|---|---|---|---|
| Footprint em repouso depois do onboarding | — | 78 MB | | | — |
| Footprint estável depois da navegação (platô) | — | 138 MB | | | — |
| Footprint ~2 min depois do treino | PERF-002 | 148 MB | | | 1 |
| Threads: antes / pico / depois do treino | PERF-001/002 | 15 / 98 / 30 | | | 1 |
| CPU no treino (média de 3 × 60 s, núcleo do host) | PERF-006 | 22,48% | | | 1–2 |
| CPU em repouso no Hoje (60 s) | — | 1,02% | | | — |

## Métricas ainda sem baseline

Precisam ser medidas **antes** da fase correspondente (procedimento em 03 §5). Sem elas, o ganho desses itens não pode ser declarado:

- ms de JS por toque em "registrar água" (PERF-004, -005, -009): perfil Hermes.
- Divisão da CPU do treino entre tick JS, UI e áudio (PERF-006).
- Bytes e ms por checkpoint (PERF-007).
- Linhas alteradas em `daily_summaries` ao navegar no calendário (PERF-008).
- P95/P99 de frame, bateria e ANR em aparelho físico.

## Limitações

- Emulador e simulador apenas. Jank absoluto não é confiável (calibração de 84,55% no app do sistema).
- O custo de foreground no iOS foi medido sem permissão de notificação.
- Bateria não medida.

## Fase 1 — antes × depois (Android, release, emulador)

Condições: mesmo AVD e mesmo Tabata Clássico de 4 min. **A sessão do emulador mudou** entre baseline e Fase 1 (boot a frio sem janela depois de um crash de GPU; ver 03 §6.1). Por isso, só entram aqui métricas que não dependem da renderização: threads e versão das dependências. A CPU total do processo foi excluída por não ser comparável.

| Métrica | Antes | Depois | Variação | Critério da Fase 1 | Atendido? |
|---|---|---|---|---|---|
| `ExoPlayer:Loader` durante o treino (máximo nas amostras de 15 s) | 61 (101 no pior momento) | 12 | **−80%** (−88% sobre 101) | ≤ 10 | **Parcial**: 9–12, sem rajadas. O mínimo estrutural é ~1 por player ativo (9–10 players) |
| Total de threads durante o treino (máximo) | 180 | 83 | **−54%** | — | — |
| `ExoPlayer:Loader` / `Playback` / `AudioTrack` ~2 min depois do treino | 68 / 9 / 9 (2 min); 37 / 9 / 9 (10 min) | 1 (qualquer `ExoPlayer:*`) / 0 | **−98% / −100%** | 0 / 0 / 0 | **Parcial**: resta 1 thread `ExoPlayer:*`; `AudioTrack` = 0 |
| Threads acima do repouso, ~2 min depois do treino | 140 − 57 = **+83** | 54 − 40 = **+14** | **−83%** | ≤ repouso + 10 (05) | **Não** (+14 contra +10); a origem das 14 restantes não foi investigada |
| Threads totais no Hoje depois do treino | 109 (10 min) | 54 (2 min) | −50% | ≤ 65 | **Sim** |
| `npx expo-doctor` | 17/20 | 20/20 | — | 20/20 | **Sim** |
| Testes (tsc, lint, jest, e2e release Android) | OK | OK (e2e passou na 2ª execução; a 1ª falhou por timing de 10 s do emulador) | — | sem quebra | **Sim** |
| Cues de áudio no segundo correto | — | **não verificado** (sem áudio audível na automação) | — | desvio ≤ 100 ms | **Pendente** (teste manual) |
| iOS: threads e footprint depois do treino | 30 threads / 148 MB | **não medido** (driver do Maestro iOS com timeout) | — | — | **Pendente** |

### Limitações da Fase 1
- Sem dispositivo físico; sessão do emulador diferente da baseline (ver acima).
- A remedição no iOS ficou pendente.
- O tempo dos sons não foi conferido de ouvido.
- O arquivo `silent_loop.wav` passou de 88 KB para 480 KB (+392 KB no binário).

## Fase 2 — antes × depois (Android, release, emulador, mesma sessão)

Comparação A/B na **mesma sessão** do emulador (Fase 1 = antes, Fase 2 = depois), 60 s de treino, protocolo de 03 §7.1.

| Métrica | Antes | Depois | Variação | Critério | Atendido? |
|---|---|---|---|---|---|
| Frames em 60 s, treino de 60 min | 3.302 | 122 | **−96%** | redução sem mudança visível | **Sim** |
| CPU do processo, treino de 60 min (ticks/60 s) | 3.274 | 283 | **−91%** | −30% | **Sim** |
| Frames em 60 s, Tabata 4 min | 3.181 | 3.621 | +14% (ruído) | sem piora visual | **Sim** (visual igual; sem ganho, como esperado) |
| CPU do processo, Tabata | 3.235 | 3.210 | −1% | — | — |
| JS (`mqt_v_js`) no treino | 42–60 ticks/60 s | 51–63 ticks/60 s | ≈ 0 (ruído) | — | — |
| Precisão dos cues | não alterada (motor e tick intactos) | — | — | desvio ≤ 100 ms | **Não se aplica**: o motor não mudou |
| tsc / lint / jest / e2e | OK | OK (e2e na 1ª execução) | — | sem quebra | **Sim** |

### Limitações da Fase 2
- No emulador, a renderização é por software e conta como CPU do app. Num aparelho com GPU, a parcela de CPU tende a ser menor, mas os frames evitados (e o trabalho da GPU) se mantêm. Com 120 Hz (plugin `withHighRefreshRate`), a barra animada custaria o dobro de frames.
- Em treinos curtos (< ~18 min numa tela de 1080 px), o custo continua o mesmo; reduzi-lo exigiria mudar o visual.
- iOS não medido.

## Fase 3 — antes × depois (Android, release, emulador, mesma sessão)

| Métrica | Antes | Depois | Variação | Critério | Atendido? |
|---|---|---|---|---|---|
| Voltas ao app (5) com alarmes reagendados sem mudança de dados | 5/5 | 0/5 | **−100%** | 0 cancelamentos sem mudança | **Sim** |
| CPU extra por volta ao app (média de 5) | 198 ms | 86 ms | **−57%** | ≤ 40 ms | **Não** (86 ms; inclui renderização por software da transição) |
| JS em 10 copos + 5 s (média de 3 rodadas) | 46 ticks | 46 ticks | 0% (ruído) | −50% | **Não**: sem ganho mensurável com 1 dia de histórico |
| Escritas em `daily_summaries` ao ler o mesmo dia de novo | 1 por leitura | 0 | **−100%** | 0 ao navegar | **Sim** (teste automatizado; não medido no app) |
| Checkpoint ≤ 1 KB | — | não feito | — | ≤ 1 KB | **Não feito** (decisão baseada em dados; 02 PERF-007) |
| Testes | 65 | 77 (12 novos) | — | sem quebra | **Sim**; e2e passou |

### Limitações da Fase 3
- O ganho de 3.2/3.3 depende do tamanho do histórico, e só foi medido com 1 dia de dados.
- O custo no `system_server` (AlarmManager), que a Fase 3 também reduz, não foi medido.
- iOS não medido. No iOS, a estratégia de IDs por data e o diff usam a mesma API; vale verificar num iPhone que os lembretes continuam chegando.

## Fase 4 — antes × depois (Android, release, emulador, mesma sessão)

| Métrica | Antes | Depois | Variação | Critério | Atendido? |
|---|---|---|---|---|---|
| Histórico atualiza depois de novos registros (copos → Histórico) | **não** (400 ml contra 800 ml reais) | sim (800 ml) | bug corrigido | telas continuam atualizando | **Sim** |
| Memos ligados à revisão, conferidos na saída do compilador | 0 de 10 | 10 de 10 | — | — | **Sim** |
| Consultas SQLite por copo registrado | 15 (1,55–1,65 ms) | 15 + as consultas das telas montadas, agora refeitas (~0,3–3 ms; estimado pelos tempos de 03 §9.1, não remedido) | — | ≤ 1 consulta de mês por copo | **Não medido** depois da correção |
| 1ª abertura da aba Treinos, 43 treinos | JS 80–100 ms, +1.340 views | sem mudança (migração não feita) | — | migrar só com custo relevante | **Decisão registrada** |
| Testes | 77 | 78 | — | sem quebra | **Sim**; e2e passou (2/3, falha por timing já conhecida) |

### Limitações da Fase 4
- A correção do bug faz as telas montadas voltarem a reler o SQLite depois de cada mudança. O custo foi estimado pelas medições do build instrumentado (~0,3 ms por consulta de mês; ~3 ms o Histórico inteiro), mas não foi remedido depois da correção.
- A lista de treinos só foi medida no emulador; o limite sugerido para reavaliar está no doc 02 (PERF-017).

## Fase 5 — antes × depois (Android, release, emulador, mesma sessão)

| Métrica | Antes | Depois | Variação | Critério | Atendido? |
|---|---|---|---|---|---|
| Cold start, mediana `TotalTime` (6×) | 696 ms | 685 ms | −1,6% (ruído) | sem piora; meta ≤ 900 ms | **Sim** |
| Processo → `Running "main"` (mediana, 6×) | 418 ms | 407 ms | −2,6% (ruído) | ≤ antes | **Sim** (sem ganho real) |
| Bundle `.hbc` | 5,15 MB | 5,16 MB | +0,2% | ≤ 4,8 MB | **Não**: premissa errada (o `zod` segue no bundle, carregado sob demanda) |
| `zod` avaliado no boot | sim (via store e rotas) | não, pelo código: só `import()` sob demanda; **não verificado em runtime** | — | fora do boot | **Sim**, pelo código |
| APK release universal | 119,0 MB | 113,5 MB | **−4,7%** | — | — |
| Dependências diretas (`dependencies`) | 47 | 39 | −8 (7 removidas, `jest-expo` para dev) | — | — |
| `prebuild --clean` reproduz o minify | não verificado | idêntico | — | reproduzível | **Sim** |
| e2e | instável (passo do descanso) | 3/3 depois da correção do teste | — | passar | **Sim** |

### Limitações da Fase 5
- O cold start varia até 150 ms entre execuções no emulador, então ganhos pequenos não são detectáveis. Os dados do "antes" e do "depois" eram diferentes (ver 03 §10.1).
- Que o `zod` não é avaliado no boot foi verificado pelo código e pela semântica do Metro, não por trace de runtime.
- iOS não medido. As dependências removidas também saem do iOS, mas o tamanho do IPA não foi medido.

## Validação final (Fase 6) — baseline × build final

Duas sessões de emulador: a **sessão 1** (baseline, com janela) e a **sessão 2** (sem janela, depois do crash de GPU; 03 §6.1). Por isso a tabela separa:
- **(a)** métricas comparáveis entre sessões (threads, alarmes, tamanhos, memória, correção funcional);
- **(b)** métricas de CPU e frames, que só valem como A/B **dentro da sessão 2**.

### (a) Comparáveis com a baseline original

| Métrica | Baseline | Final | Variação |
|---|---|---|---|
| Pico de threads no Tabata de 4 min | 180 | 98 | **−46%** |
| Pico de `ExoPlayer:Loader` no treino | 61 (101 no pior momento) | 24 | **−61%** (−76%) |
| Threads de áudio que sobram depois do treino (Loader / Playback / AudioTrack) | 37 / 9 / 9 (10 min depois) | 1 (`ExoPlayer:Background`, compartilhada) / 0 / 0 | **−98%** |
| Total de threads no Hoje depois do treino | 109 | 56 | **−49%** |
| Alarmes recriados por volta ao app sem mudança | 48 (em toda volta) | 0 (0/5 voltas) | **−100%** |
| Telas com dados desatualizados depois de novos registros (bug) | 8 telas / 10 consultas | 0 | corrigido |
| APK release universal | 119,0 MB | 113,5 MB | **−4,7%** |
| Bundle Hermes | 4,91 MiB | 4,92 MiB | +0,2% |
| PSS em repouso / depois de `s1-nav` | 107,4 / 155,8 MB | 108,2 / 157,4 MB | ≈ 0 (fora do escopo das mudanças) |
| Native Heap no platô de navegação | 105,1–105,4 MB | 95,9–103,6 MB | ≈ 0 a −9% (variação entre repetições) |
| `npx expo-doctor` | 17/20 | 20/20 | — |
| Testes automatizados | 65 | 78 | +13 |
| e2e `01-hydrotempo-full-flow` | instável no passo do descanso | 3/3 (teste corrigido) | — |

Inicialização: baseline (sessão 1) com `TotalTime` mediano de 967 ms e warm de 123 ms; final (sessão 2) com **666 ms** e **54 ms**. **Essa melhora não é atribuível às mudanças**: na mesma sessão 2, o build da Fase 4 já tinha 696 ms antes das mudanças de inicialização da Fase 5 (03 §10). A diferença vem do ambiente.

### (b) CPU e frames, A/B dentro da sessão 2

| Cenário (60 s) | Antes das Fases 2–3 | Final | Variação |
|---|---|---|---|
| Treino de 60 min: frames | 3.302 | 124 | **−96%** |
| Treino de 60 min: CPU do processo | 3.274 ticks | 346 ticks | **−89%** |
| Tabata 4 min: frames / CPU | 3.181 / 3.235 | 3.181 / 3.274 | ≈ 0 (esperado: a barra continua animando) |
| Volta ao app: CPU extra (média de 5) | 198 ms | 92 ms | **−54%** |
| 10 copos: JS | 46 ticks | 46 ticks | 0 (sem ganho mensurável com 1 dia de histórico) |

### iOS (simulador), baseline × final

| Métrica | Baseline | Final | Variação |
|---|---|---|---|
| Threads depois do treino | 30 | 29–30 | **0**: sem melhora no iOS |
| Footprint: aumento com o treino | +10 MB (138 → 148) | +10–16 MB (120 → 130–136) | ≈ 0 |
| CPU no Tabata (núcleo do host) | 22,1–22,7% | 21,6–22,5% | ≈ 0 (esperado) |
| Platô de navegação | 138 MB | 111–120 MB | não atribuível (ver 03 §12) |

As correções de áudio da Fase 1 valem para o Android (ExoPlayer). No iOS, as threads e a memória que ficam depois do treino têm outra origem, ainda **não identificada** (hipótese: sessão de áudio/TTS/AVPlayer).

### Critérios de aceitação da Fase 6

| Critério (doc 04) | Resultado |
|---|---|
| Critérios das Fases 1–5 atendidos no mesmo ambiente | **Parcial.** Atendidos: retenção de threads de áudio, 0 reagendamentos, frames no treino longo, bug corrigido, doctor 20/20, testes e e2e. Não atendidos (detalhes nas seções das fases): pico de loaders ≤ 10 (24), +12 threads acima do repouso depois do treino (meta +10), CPU extra por foreground ≤ 40 ms (92), −50% de JS por copo (0%), bundle ≤ 4,8 MB (premissa errada) |
| Nenhum teste quebrado; e2e no release | **Sim** (78/78; e2e 3/3) |
| Budgets de 05 verificados ao menos uma vez no CI | **Não**: o projeto não tem remote nem CI. A checagem `pnpm perf:budget` foi criada, roda localmente, passa no build final e falha quando deve (testada com um import proibido) |
| Medição em aparelho físico | **Não feita** (só emulador e simulador, por decisão desde o início) |

### Limitações finais
- Sem aparelho físico: jank absoluto, 90/120 Hz, bateria e ANR não foram medidos.
- Mudança de sessão do emulador no meio do trabalho: CPU e frames só são comparáveis dentro da sessão 2.
- Itens sem ganho mensurável com os dados de teste (store, consultas) podem ganhar relevância com meses de histórico, o que não foi medido.
