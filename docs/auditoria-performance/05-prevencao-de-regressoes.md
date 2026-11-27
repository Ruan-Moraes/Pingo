# 05 — Prevenção de regressões

Mecanismos para que os problemas de [02](02-problemas-identificados.md) não voltem. Os limites partem da baseline medida em [03](03-profiling-e-baseline.md), no **emulador Android release**. Quando houver medição em aparelho físico, os budgets devem ser recalibrados.

## 1. Budgets de performance

| Métrica | Como medir | Baseline (27/11/2026) | Budget |
|---|---|---|---|
| Bundle Hermes Android (`.hbc`) | `npx expo export --platform android` | 5,2 MB | ≤ 5,2 MB (falha com > +5%) |
| APK release universal | `expo run:android --variant release` | 113,5 MB (Fase 5) | ≤ +3% sem justificativa |
| Módulos pesados fora do boot | revisar imports de `@/features/backup-restore-data` | só `local.ts` e `lazy.ts` no código do app | importar o `index.ts` (com `zod`) só via `loadBackupModule()` |
| Maior dependência no bundle | script `mapsize.js` (abaixo) | `zod` 9,4% fora do caminho de boot | nenhuma lib nova com > 3% sem justificativa no PR |
| Cold start, mediana `TotalTime` (6×) | `am start -W` | 967 ms (emulador) | ≤ +10% |
| Threads com o app parado no Hoje depois do treino | `/proc/<pid>/task` | 109 (boot: 57) | ≤ boot + 10 |
| `ExoPlayer:Loader` 2 min depois do treino | agrupar `comm` das threads | 37 | 0 |
| CPU no treino (Tabata 4 min, janela de 60 s) | `/proc/<pid>/stat` | 8,8–11,8% de um núcleo | ≤ baseline pós-Fase 2 + 10% |
| CPU extra por foreground (4 s) | `/proc/<pid>/stat` | +80–140 ms (ticks 15–21 contra 6–7) | ≤ 40 ms pós-Fase 3 |
| Alarmes cancelados num foreground sem mudança | `dumpsys alarm` antes e depois | 48 recriados | 0 |
| Native Heap depois de 3 ciclos extras de `s1-nav` | `dumpsys meminfo` | 105 MB estável | variação ≤ ±5% entre ciclos |
| `npx expo-doctor` | CLI | 17/20 | 20/20 |

## 2. Benchmarks reproduzíveis

**Versionados na Fase 6 em [`e2e/perf/`](../../e2e/perf/README.md)**, com instruções de uso e as regras de medição aprendidas durante a implementação. Conteúdo:

- **Fluxos Maestro**: `s0-onboard` (onboarding com `clearState`), `s1-nav` (10× Hoje → Treinos → Histórico → Ajustes), `s2-water` (10 copos), `s3-sheets` (abrir e fechar a sheet de água personalizada 20×), `s4-workout-start` (iniciar o treino em destaque), `s5-history` (rolar o Histórico).
- **`measure.sh`**: `cold`, `warm`, `mem`, `gfxreset`, `gfx`.
- **`cpuwin.sh <s>`**: CPU do processo numa janela, via `utime+stime` de `/proc/<pid>/stat`.
- **Contagem de threads por nome**:
  ```bash
  PID=$(adb shell pidof com.hydrotempo.app)
  adb shell "for t in /proc/$PID/task/*; do cat \$t/comm 2>/dev/null; done" | sed -E 's/[0-9]+$/#/' | sort | uniq -c | sort -rn
  ```
- **Análise de bundle** (`mapsize.js`): lê o `.hbc.map` exportado e soma o `sourcesContent` por pacote.
  ```js
  const m = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8')); const agg = {};
  m.sources.forEach((s, i) => { const len = (m.sourcesContent?.[i] || '').length;
    const nm = s.split('node_modules/').pop(); const k = s.includes('node_modules/') ? nm.split('/').slice(0, nm.startsWith('@') ? 2 : 1).join('/') : 'app';
    agg[k] = (agg[k] || 0) + len; });
  Object.entries(agg).sort((a, b) => b[1] - a[1]).slice(0, 30).forEach(([k, v]) => console.log(Math.round(v / 1024) + 'KB', k));
  ```

**Regras de reprodutibilidade**: mesmo AVD (`Medium_Phone_API_37.0`), build **release**, app recém-instalado + `s0-onboard`, nenhum outro app em primeiro plano. Antes de cada cenário, conferir `dumpsys activity activities | grep topResumed`: na baseline, um cenário teve de ser descartado porque outro app estava em primeiro plano. Rodar cada medição de tempo pelo menos 6 vezes e reportar a mediana.

## 3. Monitoramento em runtime (builds internos)

- **Memória e threads no treino**: no fim de cada treino, num build interno, registrar `threads`/`Java heap` com um módulo de debug opcional. Não incluir isso no build de produção sem decisão de privacidade e telemetria.
- **Frame drops**: em dispositivo físico, `adb shell dumpsys gfxinfo com.hydrotempo.app framestats` nos cenários `s1`–`s5`, com P95/P99 por cenário. No emulador, usar só para comparação relativa, sempre ao lado da calibração (app Ajustes do sistema).
- **ANR e crash**: o projeto não tem SDK de crash reporting. Se a equipe adotar um (decisão de produto), monitorar ANR rate e travamentos por pressão de memória. Até lá, usar **Android Vitals** (Play Console) e **Xcode Organizer** (Hangs, Energy) depois da publicação.

## 4. Integração no CI

Pipeline sugerido (ex.: GitHub Actions), em ordem de custo:

1. **Em todo PR (barato)**: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `npx expo-doctor` e **`pnpm perf:budget`** (`e2e/perf/budget-check.mjs` + `budgets.json`: tamanho do bundle Hermes ≤ 5,16 MiB, participação por pacote e o módulo de backup fora do boot). Sai com código 1 quando excede, então basta adicionar o passo ao workflow quando o projeto tiver CI.
2. **Em PRs que tocam `src/shared/audio`, `src/features/run-workout-session`, `src/pages/workout-player`, `src/features/schedule-hydration-reminders` ou `src/app/store`**: job com emulador (`reactivecircus/android-emulator-runner` ou EAS Workflows com Maestro), build release, `s0` + `s4` e as verificações de threads e CPU com tolerância.
3. **Nightly**: protocolo completo de 03 com registro histórico, para ver tendências.

Os números de emulador em CI variam com a máquina. Por isso, os limites de CI devem ser **relativos à execução do branch principal na mesma máquina e no mesmo job**, nunca absolutos.

## 5. Testes automatizados ligados a performance

Testes Jest baratos, que pegam regressões de lógica sem precisar de dispositivo:

- **Lembretes (PERF-003)**: chamar `reconcileHydrationNotifications` duas vezes seguidas sem mudança de dados e verificar, no mock de `expo-notifications` já usado em `__tests__/notifications-and-widget.test.ts`, que a segunda chamada não cancela nem agenda nada.
- **Store (PERF-004/005)**: `refreshAll('hydration')` sem mudança mantém as mesmas referências de `todayHydration`/`streaks`/`workouts` e não incrementa as revisões.
- **Motor (PERF-006)**: o `tick()` de um passo sem troca não aloca snapshot (espiar `getSnapshot`) e `findStepIndexForOffset` continua correto nos limites.
- **Áudio (PERF-002)**: depois de `releaseWorkoutPlayers()`, o mapa de players está vazio e `release()` (não `remove()`) foi chamado para cada um.

## 5.1 Robustez do e2e

O passo `intra-workout-water-btn` de `e2e/01-hydrotempo-full-flow.yaml` falhava de forma intermitente. A tela do player anima o tempo todo, e o Maestro, que espera a tela "assentar" depois de cada toque (até ~10–13 s), deixava a preparação ou o descanso de 10 s acabar entre os passos. **Corrigido na Fase 5** com `waitToSettleTimeoutMs: 500` nos toques que terminam no player (3/3 execuções passando). Regra para novos fluxos e2e: em telas com animação contínua (player), todo toque precisa de `waitToSettleTimeoutMs` curto.

## 6. Boas práticas específicas do projeto

1. **Nada de "apagar e recriar"** para recursos do sistema operacional (notificações, alarmes, widget). Sempre fazer diff com o estado existente.
2. **Recursos nativos têm dono e ciclo de vida.** Todo `createAudioPlayer`, assinatura ou listener nativo precisa de liberação no unmount da tela que o usa.
3. **Comparação de dados da store sem `JSON.stringify`.** Usar ids e `updatedAt` ou comparação rasa.
4. **Invalidação por domínio**, nunca por um contador global.
5. **Leitura não escreve.** Getters de `entities/*` não devem fazer `INSERT`/`UPDATE`.
6. **Bibliotecas pesadas fora do caminho de boot.** Validação (`zod`), import e export carregam sob demanda.
7. **React Compiler está ligado.** Não espalhar `useMemo`/`useCallback` manuais sem medição; o compilador já memoiza. Focar em I/O, SQLite e trabalho nativo.
   - **Nunca** amarrar um memo a um valor por uma instrução sem efeito (`void dataRevision;`): o compilador a descarta, e a tela deixa de atualizar (bug encontrado na Fase 4). Use `readAt(dataRevision, () => consulta())` (`src/shared/lib/readAt.ts`). O teste `__tests__/compiler-safe-revisions.test.ts` barra o padrão antigo.
   - Na dúvida, conferir a saída do compilador: `babel-plugin-react-compiler` sobre o arquivo, procurando as condições `if ($[n] !== …)` do memo.
8. **Animações em Reanimated** (UI thread) e nunca com estado React por frame, como já é feito.
9. **Medir em release** e, sempre que possível, em aparelho físico. Números do modo dev não valem como referência.
