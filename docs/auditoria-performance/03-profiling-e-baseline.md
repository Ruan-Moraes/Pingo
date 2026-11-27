# 03 — Profiling e baseline

Metodologia, ambiente, comandos e números brutos da baseline (**antes** de qualquer alteração). Todos os números deste documento foram medidos em 27/11/2026. Nada foi estimado ou simulado.

## 1. Ambiente

| Item | Android | iOS |
|---|---|---|
| Alvo | Emulador AVD `Medium_Phone_API_37.0` (`sdk_gphone64_arm64`), Android 17, arm64-v8a | Simulador iPhone 17, iOS 27.2 |
| Recursos | 4 GB de RAM, tela de 1080×2400 a **60 Hz** (único modo disponível) | Processo nativo no host |
| Host | Apple M4, macOS 27.2.1 | idem |
| Build | `npx expo run:android --variant release --no-bundler` (R8 ligado no `android/` gerado; Hermes; New Arch; APK universal de 119 MB) | `npx expo run:ios --configuration Release --device "iPhone 17" --no-bundler` |
| Estado inicial | App instalado + onboarding via Maestro (`clearState`), dados criados **pelo próprio app**: treinos semeados, água registrada nos fluxos, 2 treinos concluídos | idem (1 treino concluído) |
| Ferramentas | `adb` (`am start -W`, `dumpsys meminfo`, `dumpsys gfxinfo`, `/proc/<pid>/stat`, `/proc/<pid>/task/*/comm`, `dumpsys alarm`, logcat), Maestro 2.12.1 | `footprint`, `top -stats th`, `ps -o cputime`, `simctl`, Maestro |
| Bundle | `npx expo export --platform android --source-maps` + análise do source map | — |

Os scripts e fluxos usados estão descritos em [05 §2](05-prevencao-de-regressoes.md). Nesta etapa eles ficaram fora do repositório, para não alterar o projeto.

### 1.1 Limitações (leia antes dos números)

1. **Não houve dispositivo físico** (decisão do usuário). Números absolutos de FPS, bateria, térmica e ANR não representam aparelhos reais.
2. **O jank do emulador está contaminado pela GPU emulada.** Calibração: o app **Ajustes do sistema** (`com.android.settings`), rolado 20× no mesmo emulador, teve **84,55% de frames janky**, P50 de 65 ms, e 183 de 220 frames com "Slow issue draw commands". O HydroTempo ficou **melhor** que o app do sistema em todos os cenários. Conclusão: os números de `gfxinfo` servem **só para comparar antes e depois no mesmo emulador**, nunca como diagnóstico absoluto de jank. Por isso, nenhum problema de FPS foi classificado como confirmado.
3. **Simulador iOS** roda na CPU do Mac (M4) e sem limites de memória do iOS real. Percentuais de CPU não são comparáveis com o Android nem com um iPhone.
4. **Tempo de JS por interação (ms por toque)**, duração de render e GC do Hermes **não foram medidos**: exigem perfil de CPU do Hermes / React Profiler num build de profiling. O procedimento está na §5. Os itens que dependem disso estão como "custo hipótese" em 02.
5. **Bateria**: não medida (o emulador não fornece dados significativos). Usamos CPU por janela e frames contínuos como indicadores.
6. **Tempo até interativo (TTI)**: tentamos medir por polling do `uiautomator dump`, mas o próprio dump espera a UI ficar ociosa (~4 s por chamada), então a medida foi **descartada**. Ficaram o `TotalTime` (primeiro frame) e os marcadores do logcat.
7. **iOS sem cold start medido** (não há marcador equivalente ao `am start -W` sem instrumentar o app).
8. **Permissão de notificação no iOS**: o onboarding via Maestro não concede a permissão no simulador. Por isso, a reconciliação de lembretes no iOS provavelmente retorna antes de agendar (`perm !== 'granted'`), e o custo de foreground no iOS medido abaixo **não inclui** o reagendamento. No Android a permissão estava concedida (`POST_NOTIFICATIONS: granted=true`).
9. Um cenário Android (CPU em repouso e o primeiro início de treino) foi **descartado** porque o app de Ajustes do sistema estava em primeiro plano depois da calibração. Ele foi refeito com o app confirmado em foco (`topResumedActivity`).

## 2. Baseline Android (release, emulador)

### 2.1 Inicialização

| Medida | Execuções | Valores | Mediana |
|---|---|---|---|
| Cold start `TotalTime` (`am start -W`, `force-stop` antes) | 6 | 999, 922, 973, 964, 806, 970 ms | **967 ms** |
| Warm start (HOT, HOME → voltar) | 6 | 82, 149, 145, 88, 102, 144 ms | **123 ms** |
| `wm_activity_launch_time` (eventos do sistema) | 3 | 1136, 1189, 986 ms | 1136 ms |

Linha do tempo de um cold start (logcat, `--pid`):

| t | Evento |
|---|---|
| 0 ms (21.974) | processo criado (Zygote) |
| +86 ms / +153 ms | SoLoader pronto / `libreactnative.so` carregada |
| +317 ms | tarefa de notificação registrada (`HYDROTEMPO_NOTIFICATION_TASK`) |
| +375 ms | Hermes carregado; `ReactHost` cria a instância bridgeless |
| +535 ms | `ExpoModulesCore: AppContext was initialized` |
| +553 ms | "Loading JS Bundle" |
| +658 ms | `ReactNativeJS: Running "main"` |
| ~+986 ms | primeiro frame (`wm_activity_launch_time`) |

Observações do log: `FirebaseApp failed to initialize` (sem impacto, pois o app não usa Firebase; vem de dependência transitiva das notificações), e os avisos `ExpoModulesV2 … does not implement Enumerable … R8` (ver PERF-013).

### 2.2 Memória (`dumpsys meminfo`, KB → MB)

| Momento | Java Heap | Native Heap | TOTAL PSS | Views |
|---|---|---|---|---|
| Repouso depois do cold start (Hoje) | 10,1 | 34,0 | 107,4 | 247 |
| Depois de `s1-nav` (10 ciclos nas 4 tabs) | 14,1 | 60,1 | 155,8 | 879 |
| Depois de `s2-water` (10 copos) | 18,6 | 81,2 | 187,7 | 905 |
| Depois de `s3-sheets` (20 aberturas) | 19,7 | 93,5 | 202,6 | 905 |
| Depois de `s5-history` | 17,4 | 93,4 | 200,1 | 905 |
| `s1-nav` repetição 1 | 18,3 | **105,1** | 213,9 | 905 |
| `s1-nav` repetição 2 | 21,4 | **105,4** | 217,9 | 905 |
| `s1-nav` repetição 3 | 19,9 | **105,2** | 217,3 | 905 |
| Início do treino 1 | 31,6 | 44,1* | 188,4 | — |
| Fim (3 min) do treino 1 | 42,9 | 47,5* | 205,2 | — |
| Fim do treino 2 | 44,6 | 58,6* | 218,6 | — |

\* Entre a calibração e o treino, o app foi para segundo plano e parte da memória foi para swap (`TOTAL SWAP PSS` 25–94 MB). Por isso, o Native Heap residente cai, e os valores de treino não são comparáveis linha a linha com os de navegação. Compare o **TOTAL PSS** e o **Java Heap**.

**Leitura**: a navegação estabiliza (platô de ~105 MB de Native Heap e 905 views): **não há vazamento progressivo**. O Java heap sobe nos treinos (PERF-016, hipótese).

### 2.3 Threads

| Momento | Total de threads | `ExoPlayer:Loader` | `ExoPlayer:Playback` | `AudioTrack` |
|---|---|---|---|---|
| Repouso no Hoje (antes do treino) | 57 | 0 | 0 | 0 |
| Treino 1, janelas de 60 s | 106 → 126 → **180** | 101 (no 180) | 9 | 9 |
| 2 min depois do treino 1 | 140 | 68 | 9 | 9 |
| Treino 2, a cada 15 s | 87–132 (dente de serra) | picos de 48–61, vales de 10–24 | 9 | 9 |
| Fim do treino 2 | 109 | 37 | 9 | 9 |
| **Hoje, ~10 min depois do treino 2** | **109** | **37** | **9** | **9** |

Série completa do treino 2 (loader/total): 53/124, 38/110, 24/96, 10/121, 48/120, 34/106, 19/91, 59/130, 45/115, 30/101, 16/87, 53/123, 38/109, 24/94, 61/132, 47/117, 37/109, 37/109.

### 2.4 CPU (`utime+stime` de `/proc/<pid>/stat`, % de um núcleo)

| Cenário | Janela | CPU |
|---|---|---|
| Repouso no Hoje | 60 s | **1,53%** (92 ticks) |
| Treino (Tabata Clássico 4 min), janela 1 | 60 s | **10,47%** |
| Treino, janela 2 | 60 s | **11,82%** |
| Treino, janela 3 | 60 s | **8,80%** |

### 2.5 Foreground (HOME → voltar), 5 ciclos

| Ciclo | Ticks nos 4 s depois da volta | Ticks nos 4 s seguintes (repouso) | Extra |
|---|---|---|---|
| 1 | 21 | 7 | +140 ms |
| 2 | 15 | 7 | +80 ms |
| 3 | 16 | 6 | +100 ms |
| 4 | 15 | 6 | +90 ms |
| 5 | 15 | 7 | +80 ms |

`dumpsys alarm`: **48** alarmes `expo.modules.notifications.NOTIFICATION_EVENT` do app (= `MAX_HYDRATION_NOTIFICATION_SLOTS`). O custo no `system_server` não foi medido.

### 2.6 Frames (`dumpsys gfxinfo`; só para comparação relativa, ver 1.1-2)

| Cenário | Frames | Janky | P50 | P90 | P95 | P99 | Slow UI thread | Slow issue draw |
|---|---|---|---|---|---|---|---|---|
| **Calibração: Ajustes do sistema** | 220 | **84,55%** | 65 | 93 | 93 | 101 | 78 | 183 |
| `s1-nav` (10 ciclos de tabs) | 1.526 | 64,02% | 32 | 48 | 48 | 65 | 519 | 923 |
| `s2-water` (10 copos) | 1.811 | 62,51% | 48 | 65 | 73 | 85 | 703 | 1.073 |
| `s3-sheets` (20 aberturas) | 499 | 64,73% | 40 | 53 | 61 | 73 | 111 | 302 |
| `s5-history` (rolagem) | 283 | 78,09% | 48 | 77 | 81 | 101 | 104 | 219 |
| Treino, 3 min sem toque | **6.885** (~38 fps contínuos) | 54,89% | 36 | 53 | 61 | 65 | 2.155 | 3.595 |

O dado útil é o **volume** de frames do treino: a tela desenha sem parar durante o treino inteiro (PERF-006).

### 2.7 Bundle e binário

| Item | Valor |
|---|---|
| Bundle Hermes Android (`entry-*.hbc`) | **5,2 MB** (source map 12 MB) |
| Módulos no bundle | 2.280 |
| Fonte agregada | 8.564 KB |
| APK release universal (4 ABIs) | 119 MB |

Maiores contribuições (soma de `sourcesContent` por pacote):

| Pacote | KB | % |
|---|---|---|
| react-native | 2.199 | 25,7 |
| expo-router | 1.305 | 15,2 |
| react-native-reanimated | 833 | 9,7 |
| **zod** | **807** | **9,4** |
| react-native-gesture-handler | 441 | 5,1 |
| react-native-svg | 271 | 3,2 |
| @expo/ui | 172 | 2,0 |
| react-native-worklets | 167 | 2,0 |
| @react-native/virtualized-lists | 154 | 1,8 |
| react-native-screens | 152 | 1,8 |
| expo | 141 | 1,6 |
| app: `src/shared/i18n` | 136 | 1,6 |
| app: `src/pages/settings` | 112 | 1,3 |
| lucide-react-native | 38 (51 ícones) | 0,4 |

## 3. Baseline iOS (Release, simulador iPhone 17)

| Momento | Footprint (`phys_footprint`) | Threads (`top`) |
|---|---|---|
| Repouso no Hoje depois do onboarding | 78 MB | 8–9 |
| Depois de `s1-nav` | 109 MB | 11 |
| Depois de `s2-water` | 124 MB | 15 |
| Depois de `s3-sheets` (fechando pelo scrim; o iOS não tem "voltar") | 132 MB | 15 |
| Depois de `s5-history` | 133 MB | 15 |
| `s1-nav` × 5 repetições extras | 134 → 138 → **138 → 138 → 138** MB | 15 |
| Início do treino | 144 MB | **98** |
| Durante o treino (3 × 60 s) | 146 → 147 → 150 MB | 44–45 |
| ~2 min depois do fim do treino | 148 MB | **30** |
| Depois dos ciclos de foreground | 152 MB | 31 |

| CPU (`ps cputime`) | Janela | % de um núcleo do host |
|---|---|---|
| Repouso no Hoje | 60 s | 1,02% |
| Treino, 3 janelas | 60 s | 22,13 / 22,62 / 22,68% |
| 2 min depois do treino | 30 s | 1,20% |

Foreground (abrir Ajustes do simulador → voltar ao app), 5 ciclos: CPU nos 4 s depois da volta = 210 / 70 / 80 / 70 / 140 ms, contra 20–50 ms em repouso. Sem permissão de notificação (ver 1.1-8).

**Leitura iOS**: navegação com platô (138 MB). O treino deixa **+15 threads e +10–14 MB** depois do fim, o que é consistente com PERF-001 e PERF-002 (a atribuição no iOS é hipótese).

## 4. Verificações estáticas

| Ferramenta | Resultado |
|---|---|
| `npx tsc --noEmit` | 0 erros |
| `npx expo lint` | 0 problemas |
| `npx expo-doctor` | 17/20. Falhas: dois lockfiles (`pnpm-lock.yaml` + `package-lock.json`); peer `expo-asset` ausente (exigido por `expo-audio`); `expo` 58.0.26 (esperado ~58.1.0) + 9 pacotes com patch atrasado |
| Runtime | New Architecture **ligada** (`newArchEnabled=true`, logs `BridgelessReact`), Hermes **ligado**, R8 ligado só no `android/` gerado |

## 5. Medições pendentes e como fazê-las

Precisam de um **build de profiling** (release com instrumentação temporária, nunca no código de produção):

1. **Perfil de CPU do Hermes** nos fluxos `s2-water` (ms de JS por toque: PERF-004, -005, -009) e treino (divisão do PERF-006). Usar o React Native DevTools (Performance), conectado a um build com `hermes sampling profiler` ligado, ou `adb shell` + Perfetto com a categoria `hermes`.
2. **Perfetto** (`record_android_trace` com `sched`, `thread_name`, `gfx`, `view`, `am`) durante o Tabata, para confirmar quem cria os `ExoPlayer:Loader` (PERF-001).
3. **Dump de heap Java** (`am dumpheap`) depois de 5 treinos seguidos com GC forçado (PERF-016).
4. **Bytes e ms por checkpoint** (log temporário) (PERF-007).
5. **Cenários num aparelho físico** Android intermediário e num iPhone: `gfxinfo framestats` (P95/P99 reais), 90/120 Hz (o plugin `withHighRefreshRate` não pôde ser validado), bateria (Battery Historian / Xcode Energy), ANR.
6. **Instruments** (Time Profiler, Allocations, System Trace) no iPhone para os itens de áudio no iOS.

## 6. Remedição após a Fase 1 (27/11/2026, tarde)

**O que mudou no código e nas dependências**: `src/shared/audio/audioEngine.ts` (`releaseWorkoutPlayers`, com `release()`), `src/pages/workout-player/WorkoutPlayerPage.tsx` (chamada no cleanup), `assets/sounds/silent_loop.wav` (1 s → 30 s de silêncio), dependências (`expo-asset` adicionado, `npx expo install --fix`, só pnpm). Detalhes em [02](02-problemas-identificados.md) (PERF-001, -002, -012) e [04](04-plano-de-otimizacao.md).

### 6.1 Mudança de ambiente (afeta comparações)

O emulador **travou durante a fase** ("bad color buffer handle", erro de GPU do host) e teve de ser reiniciado com **boot a frio e sem janela** (`-no-snapshot-load -no-window`), depois de limpar o banco de crashes do emulador. O log de boot mostra que o API 37 **força renderização GLES por software** ("API level 37 requires GLES 3.1, forcing software rendering for GLES"; `swangle` + `lavapipe`). Nessa sessão, a **`RenderThread` do app consome ~52% de um núcleo** durante o treino: trace por thread de 10 s = 526 ticks de `RenderThread`, contra 11 de `mqt_v_js` (JS) e ~10 do ExoPlayer. A CPU total do processo (~50% no treino, 2,7% em repouso) **não é comparável** com a baseline (10%, 1,5%), porque a renderização por software entra na conta do app e mudou com a sessão. Por isso, a comparação da Fase 1 usa **métricas que não dependem da GPU**: contagem e nomes de threads e CPU por thread de JS e áudio.

Consequência para as próximas fases: **CPU total do processo só vale como comparação dentro da mesma sessão do emulador.** Ao medir uma fase, medir também o build anterior na mesma sessão (A/B), ou usar CPU por thread (`mqt_v_js`, `ExoPlayer:*`, `AudioTrack`).

### 6.2 Causa raiz do PERF-001 (investigação)

Amostragem a cada ~1 s no build de **baseline**, já na sessão nova, durante o Tabata: `ExoPlayer:Loader` = **100 → 99 → 96 → … → 10** (cai ~1 por segundo), depois **36 → 88 → 101** em ~2 s (44:20–44:22) e volta a cair. O padrão é **independente das fases do treino** (que mudam a cada 10–20 s) e bate com o loop silencioso de 1,000 s: cada repetição é um período bufferizado com sua própria thread `Loader`, e o buffer mínimo do ExoPlayer (50 s, que o expo-audio não deixa reduzir) é reabastecido em rajada.

### 6.3 Resultados Android (release, emulador, sessão nova)

| Medida | Baseline | Fase 1 |
|---|---|---|
| Threads em repouso no Hoje antes do treino | 57 | 40 |
| `ExoPlayer:Loader` durante o treino (a cada 15 s) | 10–61 (rajadas; 101 no pico) | **9–12** (estável) |
| Total de threads durante o treino | 87–180 | **81–83** |
| 10 s depois do fim (Hoje) | — | 54 threads; `ExoPlayer:*` 0; `AudioTrack` 0 |
| ~2 min depois do fim | 140 (68 Loader, 9 Playback, 9 AudioTrack) | **54** (1 `ExoPlayer`, 0 `AudioTrack`) |
| ~10 min depois do fim | 109 (37 / 9 / 9) | não medido (2 min já estável) |
| CPU de `mqt_v_js` no treino inteiro (~4 min) | não medido por thread | 182 ticks (~0,8% de um núcleo) |
| CPU do ExoPlayer no treino inteiro | não medido por thread | 163 ticks (~0,7%) |
| Memória ~2 min depois do treino | Java 42,9 MB / Native 47,5 MB / PSS 205 MB (sessão antiga) | Java 30,1 / Native 58,7 / PSS 170 MB (sessão nova, não comparável) |

Na primeira versão, com `remove()` em vez de `release()`, 10 s depois do treino ainda havia **17 Loader + 9 Playback + 9 AudioTrack**. Isso mostrou que `remove()` não libera o player nativo (ver 02, PERF-002).

**Regressão funcional**: `npx tsc --noEmit` OK, `npx expo lint` OK, `jest` 65/65, e2e `01-hydrotempo-full-flow.yaml` **passou** no release Android. A primeira execução falhou no último passo (`intra-workout-water-btn`): o botão estava visível, mas o descanso de 10 s acabou enquanto o Maestro tirava o screenshot anterior. Isso é timing do emulador, não regressão, e a segunda execução passou inteira. **Precisão sonora dos cues não foi verificada de ouvido** (sem áudio audível no ambiente de automação): falta o teste manual previsto no critério.

### 6.4 iOS

Build Release da Fase 1 compilado e instalado no simulador. A **remedição não foi concluída**: o driver XCTest do Maestro passou a dar timeout ao iniciar (`IOSDriverTimeoutException`), mesmo com reboot do simulador, `--reinstall-driver` e timeout de 300 s. Sem automação, não foi possível iniciar o treino de forma reproduzível. Medição única antes de travar: footprint de 73 MB e 7 threads no Hoje em repouso (baseline: 78 MB, 8–9). **Pendente**: repetir o treino no simulador ou num iPhone (threads antes, durante e depois; footprint).

## 7. Fase 2 (27/11/2026, fim da tarde)

### 7.1 Protocolo (corrigido durante a fase)

Script `workout-ab.sh`: `pm clear` → onboarding (`s0`) → abrir o treino (Tabata: `s4-workout-start`; 60 min: `s4-long`, Treinos › "60 min" › Iniciar) → esperar 20 s → `gfxinfo reset` e CPU por thread por 60 s → registrar `mWakefulness` e uma captura de tela. Sempre A/B **na mesma sessão do emulador** (03 §6.1).

**Duas rodadas de medição foram descartadas**, e os motivos ficam registrados para não se repetirem:
1. A primeira versão do script matava o app no meio do treino. Na medição seguinte, o treino interrompido era retomado, e as medições "60 min" na verdade mediram o **Tabata** (as capturas mostraram isso). Correção: `pm clear` + onboarding a cada medição, com captura de tela obrigatória.
2. Duas medições "Fase 2" rodaram com um **build experimental ainda instalado** (barra sem nenhuma animação), o que deu 202 frames no Tabata, um resultado impossível para a lógica da Fase 2. Correção: reinstalar o build alvo imediatamente antes de cada bloco de medição. **Erro corrigido na Fase 3**: a conferência do bundle com `strings | grep` não funciona no bytecode Hermes (deu 0 até para strings presentes). O método certo é `unzip -p app-release.apk assets/index.android.bundle | LC_ALL=C grep -c -a "<string>"`. Os resultados finais da Fase 2 continuam válidos, porque o comportamento distingue os builds (Tabata com 3.621 frames na Fase 2, contra 202 no build experimental).

### 7.2 Investigação (60 s de treino, CPU por thread em ticks de 10 ms)

| Build / treino | Frames | CPU total | `RenderThread` | UI (`.hydrotempo.app`) | JS (`mqt_v_js`) | ExoPlayer |
|---|---|---|---|---|---|---|
| Fase 1 / Tabata | 3.885 | 2.897 | 2.487 | 276 | 42 | 48 |
| Experimento: barra sem animação / Tabata | 199 | 462 | 58 | 167 | 82 | 120 |

Conclusão: ~95% dos frames e ~84% da CPU do processo no treino vêm da animação da barra de progresso total. O JS (motor + React) fica perto de 1% de um núcleo.

### 7.3 Resultado A/B (mesma sessão, protocolo corrigido)

| Treino | Métrica | Fase 1 | Fase 2 | Variação |
|---|---|---|---|---|
| Treino Completo 60 min | Frames em 60 s | 3.302 | **122** | **−96%** |
| | CPU do processo (ticks/60 s) | 3.274 | **283** | **−91%** |
| | `RenderThread` | 2.920 | 17 | −99% |
| Tabata Clássico 4 min | Frames em 60 s | 3.181 | 3.621 | +14% (ruído; a barra continua animando, como esperado) |
| | CPU do processo | 3.235 | 3.210 | −1% |

Log temporário (removido) confirmou a regra no dispositivo: largura da janela 411,4 dp × 2,625 → passo de **0,26–0,29 px/s** no treino de 60 min (sem animação) e **4,2–4,9 px/s** no Tabata (com animação).

Tentativa descartada no meio do caminho: medir a largura real da barra com `onLayout`. Funcionava, mas foi trocada pela largura da janela, que é mais simples, dispensa estado e é conservadora (na dúvida, anima). A troca **não** mudou os resultados; a suspeita sobre o `onLayout` vinha do erro de protocolo 7.1-1.

### 7.4 Verificação funcional

`tsc` OK, `lint` OK, `jest` 65/65, e2e `01-hydrotempo-full-flow.yaml` passou na primeira execução (release Android). iOS não foi medido (driver do Maestro iOS ainda com timeout; 03 §6.4).

## 8. Fase 3 (27/11/2026, noite)

Mesma sessão do emulador da Fase 2. Build alvo conferido com `grep -a` no bundle antes de cada bloco.

### 8.1 Volta ao app (foreground), `fg-ab.sh`

`pm clear` → permissão de notificação concedida → onboarding → 15 s → 5 ciclos (HOME, 3 s, hash dos alarmes do app no `dumpsys alarm`, volta, CPU do processo nos 4 s seguintes e nos 4 s de repouso, hash de novo).

| Build | CPU extra por volta (5 ciclos) | Alarmes mudaram? | Total de alarmes |
|---|---|---|---|
| Antes (reagenda tudo) | 270 / 220 / 140 / 180 / 180 ms (média 198) | **sim, nos 5** | 58 |
| Depois (diff) | 90 / 70 / 80 / 120 / 70 ms (média 86) | **não, em nenhum** | 58 |

Variação: **−57%** de CPU extra por volta, e reagendamentos desnecessários de 5/5 para **0/5**. Os valores absolutos incluem a renderização por software da transição (03 §6.1); a comparação vale por ser A/B na mesma sessão.

### 8.2 Registrar 10 copos, `water-ab.sh`

Por rodada: CPU por thread durante o `s2-water` + 5 s (cobre a reconciliação com debounce de 1,2 s). 3 rodadas por build.

| Build | JS (`mqt_v_js`) ticks | UI | Total do processo |
|---|---|---|---|
| Antes (store/SQLite originais; lembretes já com diff) | 53 / 39 / 46 | 481 / 475 / 474 | 3.456 / 3.368 / 3.243 |
| Depois (deepEqual + repasse + UPDATE condicional) | 56 / 43 / 39 | 483 / 482 / 470 | 3.458 / 3.319 / 3.307 |

**Sem diferença mensurável** com 1 dia de histórico e 3 treinos. O custo evitado (serialização JSON, 2 leituras de progresso e 1 de sequências por copo) cresce com o histórico. Medir com histórico longo exigiria gerar meses de dados pelo app (data do sistema alterada + fluxos Maestro), o que não foi feito.

### 8.3 Verificação funcional

`tsc` OK, `lint` OK, `jest` **77/77** (12 testes novos: diff de lembretes, IDs e rotação, `deepEqual`, UPDATE condicional), e2e passou na 1ª execução. Depois do e2e, 48 alarmes de lembrete agendados.

## 9. Fase 4 (27/11/2026, noite)

### 9.1 Custo das consultas (build instrumentado, temporário)

O adaptador do SQLite (`src/shared/db/client.ts`) foi instrumentado num build temporário para registrar a duração e o começo do SQL de cada chamada no logcat. A instrumentação foi revertida, e o build final tem 0 ocorrências de `PERFSQL`.

| Ação | Consultas | Tempo total no SQLite |
|---|---|---|
| 1 copo no Hoje (refresh + reconciliação + widget), rodada 1 | 15 | 32,2 ms (31 ms numa única `SUM`, a primeira preparação dela) |
| 1 copo no Hoje, rodada 2 | 15 | 1,65 ms |
| 1 copo com o Histórico montado | 15 | 1,55 ms |
| Abrir o Histórico (1ª vez) | 24 | 2,98 ms |
| Voltar ao Histórico depois de novos copos (build antigo) | **0** | 0, ou seja, **a tela não relia: bug** |

### 9.2 Bug de dados desatualizados

Reprodução no build antigo: onboarding → 2 copos de 200 ml → Histórico (400 ml) → Hoje → 2 copos → Histórico: **continuava 400 ml / 2 registros**, enquanto o Hoje mostrava 800 ml / 4. A saída do React Compiler confirmou o descarte do `dataRevision` (02, PERF-005). No build corrigido, o mesmo roteiro mostra **800 ml** no Histórico.

### 9.3 Lista de treinos (aba Treinos, 1ª abertura depois de reiniciar o app)

| Treinos | JS (ticks de 10 ms) | UI | Total | Frames | Views (antes → depois) |
|---|---|---|---|---|---|
| 3 | 3 / 4 / 4 | 8 / 8 / 9 | 31 / 33 / 32 | 51 | 273 → 453 |
| 43 (40 criados pelo app via Duplicar) | 10 / 8 / 9 | 16 / 13 / 16 | 51 / 43 / 47 | 52–53 | 273 → 1.613 |

### 9.4 Verificação funcional

`tsc` e `lint` OK, `jest` **78/78** (1 teste novo de proteção contra o padrão `void …Revision;`). No e2e, a 1ª execução falhou em `intra-workout-water-btn`, e as 2 seguintes passaram. É o mesmo passo instável das fases anteriores: o descanso de 10 s pode acabar antes da verificação no emulador. Ao todo, esse passo falhou 2 vezes em ~7 execuções, sempre por timing. Recomendação: o fluxo e2e deveria pausar o treino antes de verificar o botão de água (ver 05).

## 10. Fase 5 (27/11/2026, noite)

### 10.1 Inicialização (`cold-ab.sh`: 6 cold starts; `am start -W` e logcat `-v epoch`, do "Process … created" até `Running "main"`)

| Build | TotalTime (ms) | Mediana | Processo → `main` (ms) | Mediana |
|---|---|---|---|---|
| Antes (Fase 4) | 775, 702, 691, 686, 775, 663 | **696** | 470, 412, 424, 384, 483, 410 | **418** |
| Depois (Fase 5) | 647, 718, 814, 704, 666, 662 | **685** | 378, 457, 535, 387, 403, 411 | **407** |

Diferença dentro do ruído. Viés conhecido: o "antes" rodou com os dados acumulados das fases anteriores (43 treinos, histórico), o "depois" com onboarding recente (3 treinos). Esse viés favorece o "depois", e mesmo assim não há ganho mensurável.

### 10.2 Tamanhos

| Item | Antes | Depois |
|---|---|---|
| APK release universal (4 ABIs) | 119.049.841 bytes | 113.512.115 bytes (−4,7%) |
| `assets/index.android.bundle` (Hermes) | 5.150.928 bytes | 5.159.048 bytes (+8 KB: helpers novos; o `zod` continua no bundle, mas carregado sob demanda) |
| Dependências diretas (`dependencies`) | 47 (46 originais + `expo-asset` da Fase 1) | 39 (7 removidas + `jest-expo` movido para dev) |

### 10.3 Reprodutibilidade do build

`npx expo prebuild --platform android --clean`: `gradle.properties` idêntico e minify/shrink do `build.gradle` idênticos ao `android/` usado desde a baseline.

### 10.4 Verificação funcional e e2e

`tsc` e `lint` OK, `jest` 78/78. Exportar backup no app abre o seletor de compartilhamento (módulo sob demanda funcionando).

**O e2e passou a falhar 5 vezes seguidas** no passo `intra-workout-water-btn`. A causa estava no teste, não no app: o Maestro espera a tela "assentar" depois de cada toque (até ~10–13 s), e a tela do player anima o tempo todo. Por isso, a preparação ou o descanso de 10 s acabavam entre os passos, e a verificação caía num bloco de treino, onde o botão de água não aparece (tempos no `maestro.log`). **Correção no teste**: `waitToSettleTimeoutMs: 500` nos toques que terminam no player (iniciar e os dois "próximo"). Depois disso, **3 de 3 execuções passaram**. A instabilidade registrada nas fases anteriores tinha a mesma origem.

## 11. Validação final (Fase 6, 27/11/2026)

Build final (Fases 1–5), release, emulador na **sessão 2** (sem janela, renderização por software; ver §6.1). Scripts versionados em `e2e/perf/`.

### 11.1 Android: protocolo completo

| Medida | Valores |
|---|---|
| Cold start `TotalTime` (6×) | 628, 665, 708, 667, 660, 734 ms (mediana **666**) |
| Processo → `Running "main"` (6×) | 376, 425, 485, 396, 388, 490 ms (mediana **411**) |
| Warm start (6×) | 63, 42, 67, 46, 62, 43 ms (mediana **54**) |
| Memória em repouso | Java 11,8 MB / Native 33,1 MB / PSS 108,2 MB / 247 views / 40 threads |
| Depois de `s1-nav` / `s2-water` / `s3-sheets` / `s5-history` | PSS 157,4 / 181,1 / 193,9 / 195,0 MB; views 879 / 905 / 905 / 905 |
| `s1-nav` × 3 extras (Native Heap) | 103,6 / 95,9 / 99,3 MB (platô; views 905) |
| Frames (janky): `s1-nav` / `s2-water` / `s3-sheets` / `s5-history` | 3,7% / 12,1% / 30,5% / 42,7% |
| Calibração (Ajustes do sistema, mesma sessão) | 71,1% janky (sessão 1: 84,5%) |
| Treino Tabata, 60 s | 3.181 frames; CPU 3.274 ticks (RenderThread 2.887, JS 55, ExoPlayer 48) |
| Treino 60 min, 60 s | 124 frames; CPU 346 ticks (RenderThread 16, JS 68, ExoPlayer 106) |
| Tabata completo, threads a cada 15 s (Loader/total) | 13/82 13/83 12/86 12/86 11/85 11/85 11/85 10/84 10/84 9/83 9/83 24/98 24/98 24/98 23/97 23/97 22/96 22/96; **pico 98** |
| Depois do Tabata | 10 s: 56 threads, `ExoPlayer`+`AudioTrack` = 1; 2 min: 56 threads, 1 `ExoPlayer:Background` (thread compartilhada do ExoPlayer), 0 `AudioTrack` |
| Foreground (5 ciclos) | extra 170 / 50 / 80 / 70 / 90 ms (média 92); alarmes recriados: **0/5** |
| Bundle Hermes (`pnpm perf:budget`) | 4,92 MiB (a baseline, 5.150.760 bytes, equivale a 4,91 MiB) |
| APK release universal | 113,5 MB |

Os frames janky da sessão 2 (3,7–42,7%) são bem menores que os da sessão 1 (62–78%), mas a calibração também mudou (84,5% → 71,1%), e o modo sem janela renderiza de outro jeito. **Não dá para atribuir essa queda às otimizações.** O único efeito de renderização atribuível é o do treino longo (Fase 2, A/B na mesma sessão).

### 11.2 Correção no fluxo de medição

O `e2e/perf/flows/s0-onboard.yaml` ganhou `hideKeyboard` antes do "Continuar" do passo do nome: no iOS, o primeiro toque só fechava o teclado, e o fluxo parava. A primeira rodada do protocolo iOS da Fase 6 foi **descartada** por isso, porque todos os fluxos falharam e o app ficou parado (footprint e CPU constantes). A segunda rodada aborta se qualquer fluxo falhar.

## 12. iOS: validação final (simulador iPhone 17, Release)

| Momento | Baseline (03 §3) | Final |
|---|---|---|
| Repouso depois do onboarding | 78 MB / 8–9 threads / CPU 1,02% | 87 MB / 9 threads / CPU 1,55% |
| Platô da navegação (`s1-nav` repetido) | 138 MB | 111 → 111 → 111 → 120 MB |
| Início do Tabata | 144 MB / 98 threads | 130 MB / 117 threads |
| Durante o Tabata (3 × 60 s) | 44–45 threads / CPU 22,1–22,7% | 41–42 threads / CPU 21,6–22,5% |
| ~2 min depois do fim | 148 MB / 30 threads | 132 MB / 29 threads |
| Hoje depois do treino | 152 MB / 31 threads | 136 MB / 30 threads |

**Leitura**: no iOS, as threads que sobram depois do treino **não mudaram** (~30, contra ~10–15 antes do treino), e o footprint continua subindo ~10–16 MB com o treino. As correções da Fase 1 atacavam o ExoPlayer (Android); no iOS, a origem dessas threads e da memória retida (sessão de áudio, TTS do `expo-speech`, AVPlayer) **segue como hipótese**, a investigar com o Instruments › System Trace/Allocations num iPhone. O platô de navegação mais baixo (111–120 contra 138 MB) não é atribuível com segurança: o simulador e o histórico de uso diferem entre as rodadas.
