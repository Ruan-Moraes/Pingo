# 01 — Diagnóstico geral

Auditoria de performance do HydroTempo, realizada em 27/11/2026 sobre a branch `redesign/v2` (commit base `3f81f7c` + working tree). **Esta etapa não alterou código-fonte**: só gerou diagnóstico, baseline e plano.

## Resumo executivo

O app está, de modo geral, **bem construído para performance**. A interface usa seletores granulares na store, animações no UI thread (Reanimated 4), tabs congeladas fora de foco, React Compiler ligado, SQLite síncrono com WAL e índices, e debounce nas operações de lembrete e widget. A navegação repetida **não** vaza memória: a memória nativa estabiliza em cerca de 105 MB e as views ficam fixas em 905.

Os desperdícios relevantes estão **fora da árvore React**, em três pontos:

1. **Áudio do treino (Android)**: cada som do treino cria rajadas de threads nativas `ExoPlayer:Loader`. O processo passou de 57 para 180 threads num Tabata de 4 min, e 37 delas, além de 9 players e 9 `AudioTrack`, **continuam vivas** mais de 10 min depois do treino (PERF-001, PERF-002).
2. **Lembretes**: toda volta ao app, todo copo registrado e toda mudança de ajuste **cancela e reagenda os 48 alarmes** de lembrete, uma chamada por vez. Isso custa ~80–140 ms de CPU extra por foreground no processo, mais o custo no sistema, que não foi medido (PERF-003).
3. **Store e SQLite**: cada copo registrado relê o dia e as sequências de 3 a 4 vezes, serializa estruturas com `JSON.stringify` para comparar e invalida, por um contador global, consultas de telas não relacionadas (PERF-004, -005, -008, -009). Hoje o custo é pequeno, mas cresce com o histórico.

Durante o treino, o app consome **~9–12% de um núcleo**, contra 1,5% em repouso, e a tela produz frames sem parar (~38 fps). Parte disso é a barra animada, parte o loop de 100 ms do motor e parte as threads de áudio. A divisão exata ainda precisa de um perfil de CPU (PERF-006).

**Achado funcional durante a implementação (Fase 4):** com o React Compiler ligado, 8 telas (Histórico, Tendências, semana do Hoje, Metas, Dados, detalhe do treino, detalhe do dia e água retroativa) **mostravam dados desatualizados** depois de novos registros. O compilador descartava a dependência `dataRevision` dos memos. O bug já existia antes da auditoria, foi corrigido e está protegido por teste (02, PERF-005).

**Nenhum problema de performance P0 ou P1 foi confirmado.** São 9 itens P2 e 9 P3, catalogados em [02](02-problemas-identificados.md). O plano em [04](04-plano-de-otimizacao.md) começa pelo áudio e pelos lembretes, que têm maior impacto medido e correção localizada.

### Limitação principal

As medições usaram **emulador Android (Android 17, arm64, 4 GB, 60 Hz) e simulador iOS em build release**, por escolha do usuário. O emulador desenha frames de forma lenta por conta própria: **o app de Ajustes do sistema tem 84,5% de frames "janky" no mesmo emulador**, contra 54–78% no HydroTempo. Por isso, os números de FPS e jank **não servem como medida absoluta** e foram usados só para comparação relativa. Memória, threads, CPU por janela, tempo de inicialização e tamanho de bundle são confiáveis **para comparar antes e depois no mesmo ambiente**, mas não representam aparelhos físicos. Detalhes em [03](03-profiling-e-baseline.md).

## Resultado da implementação (Fases 1–6, 27/11/2026)

Medido em release no emulador Android. CPU e frames só foram comparados dentro da mesma sessão do emulador; detalhes e limitações em [06](06-resultados-comparativos.md).

- **Áudio do treino (Android)**: pico de threads de 180 → 98 no Tabata; threads de áudio que sobravam depois do treino de 55 → 1 (compartilhada). A causa real era o loop silencioso de 1 s, não os sons curtos, e `remove()` não liberava os players (é preciso `release()`).
- **Treinos longos**: −96% de frames e −89% de CPU, porque a barra de progresso só anima quando o movimento é visível. Treinos curtos não mudaram, e o visual é o mesmo.
- **Lembretes**: 0 de 5 voltas ao app recriam alarmes (antes: todas recriavam os 48); −54% de CPU extra por volta.
- **Bug corrigido**: 8 telas mostravam dados desatualizados por causa do React Compiler (`readAt()` + teste de proteção).
- **Pacote**: APK −4,7%; 7 dependências sem uso removidas; `expo-doctor` 20/20.
- **Sem ganho mensurável**: inicialização, registro de água e consultas da store (com 1 dia de histórico).
- **iOS (simulador)**: sem melhora nas threads e na memória que ficam depois do treino; origem ainda não identificada.
- **Ferramentas**: `e2e/perf/` (fluxos e scripts de medição) e `pnpm perf:budget` (orçamento automático do bundle).

## Stack e arquitetura auditadas

| Item | Versão / estado |
|---|---|
| Expo SDK | 58 (`expo` 58.0.26; o doctor espera ~58.1.0) |
| React Native / React | 0.88.1 / 19.3.0 |
| Arquitetura | New Architecture (Fabric, TurboModules, bridgeless: `BridgelessReact` no log), Hermes ligado |
| React Compiler | ligado (`app.json → experiments.reactCompiler`) |
| Animação / gestos | Reanimated 4.7.1 + Worklets 0.13 / Gesture Handler 3.3 |
| Navegação | expo-router 58 (raiz `./app`), Stack + Tabs com `freezeOnBlur` |
| Estado | zustand 5 (store única `src/app/store/useHydroTempoStore.ts`, 747 linhas) |
| Persistência | expo-sqlite síncrono (WAL) + `expo-sqlite/kv-store` |
| Organização | Feature-Sliced Design: `app/` (rotas) → `src/pages` → `src/features` → `src/entities` → `src/shared` |
| Nativo | CNG (`android/` e `ios/` gerados e ignorados pelo git), plugin local `withHighRefreshRate`, widgets (`expo-widgets`), notificações com tarefa em segundo plano |
| Bundle | Hermes bytecode de **5,2 MB** (Android); 2.280 módulos |

## Diagnóstico por área do escopo

| Área (enunciado) | Situação | Itens |
|---|---|---|
| 3.1 Renderização / reconciliação | Boa. Seletores granulares, React Compiler, render do player limitado a ~1×/s. O ponto fraco é a invalidação por `dataRevision` | PERF-005, PERF-014 |
| 3.2 FPS e fluidez | Animações no UI thread. O emulador não permite conclusão sobre jank. A barra do player gera frames contínuos | PERF-006, PERF-018 |
| 3.3 Memória | Sem vazamento na navegação. Recursos de áudio nunca liberados. O Java heap cresce depois dos treinos (a investigar) | PERF-002, PERF-007, PERF-016 |
| 3.4 CPU | Loop de 100 ms + áudio durante o treino; reconciliação de lembretes; serialização JSON | PERF-001, PERF-003, PERF-004, PERF-006 |
| 3.5 Listas | Volumes pequenos; `ScrollView` adequado hoje; lista de treinos sem virtualização (escala) | PERF-017 |
| 3.6 Imagens e mídia | Nenhuma imagem remota; só ícones e splash. Mídia = 9 WAVs curtos, com problema no ciclo de vida dos players | PERF-001, PERF-002 |
| 3.7 Navegação e ciclo de vida | Tabs congeladas; foreground dispara refresh completo + reconciliação | PERF-003, PERF-005 |
| 3.8 Estado | Store única bem selecionada; comparação por `JSON.stringify`; contador global de revisão | PERF-004, PERF-005 |
| 3.9 Requisições e armazenamento | Sem rede. SQLite síncrono com escrita no caminho de leitura; checkpoint grande a cada 5 s | PERF-007, PERF-008, PERF-009 |
| 3.10 Runtime nativo | New Arch + Hermes ativos; avisos de R8 do `ExpoModulesV2` no release; minify só no `android/` gerado | PERF-013 |
| 3.11 Inicialização e dependências | Primeiro frame em ~0,95 s (emulador); `zod` e 3 idiomas no boot; 8 pacotes sem uso; peer `expo-asset` ausente | PERF-010, -011, -012, -015 |

## Fluxos mais custosos (ordem medida)

1. **Treino em execução**: CPU ~9–12% de um núcleo, frames contínuos, rajadas de threads de áudio.
2. **Volta ao app (foreground)**: refresh completo da store + reagendamento de 48 alarmes.
3. **Registro de água em sequência**: refresh da store, reconciliação com debounce, widget.
4. **Navegação entre tabs**: no primeiro acesso, monta cada tab (a memória nativa vai de 34 para ~105 MB depois de todas as tabs e cenários); depois, estável.

## O que não foi possível medir

- Comportamento em **dispositivo físico** (térmica, GPU real, 90/120 Hz, ANR em aparelhos fracos).
- **Consumo de bateria** real (o emulador não fornece um Battery Historian significativo).
- **Tempo de JS por interação** (ms por toque): exige perfil de CPU do Hermes, que depende de um build de profiling. O procedimento está em 03 e 05.
- **iOS**: cold start e nomes de threads não medidos (o simulador não os expõe sem instrumentar). O custo de foreground no iOS foi medido sem permissão de notificação. Footprint, threads e CPU estão em 03 §3.

## Próximos passos

Seguir o [04 — plano de otimização](04-plano-de-otimizacao.md) na ordem das fases, medindo de novo depois de cada grupo com os scripts de [05](05-prevencao-de-regressoes.md) e registrando os resultados em [06](06-resultados-comparativos.md).
