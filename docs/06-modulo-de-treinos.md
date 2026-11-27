# 06 — Módulo de Treinos e Temporizadores

Este documento detalha o funcionamento interno, a hierarquia de dados funcionais, a máquina de estados do temporizador e os subsistemas de voz/áudio do módulo de Treinos (`RF-TRN-001` a `RF-TRN-018`).

---

## 1. Avaliação da Estrutura Hierárquica Ideal

Um erro clássico em aplicativos de *Interval Timer* é forçar o usuário a preencher 4 níveis obrigatórios de aninhamento até para criar um bloco simples de "30 minutos pulando corda".

### Decisão de Modelagem Funcional: Hierarquia de 3 Níveis com Dois Modos de Bloco

```mermaid
flowchart TD
    W["Treino (Workout)"] --> B1["Bloco 1: Contínuo (Ex.: Pular Corda - 30 min)"]
    W --> B2["Bloco 2: Intervalado (Ex.: Calistenia - 3 ciclos x 4 séries)"]
    W --> B3["Bloco 3: Contínuo ou Sequência (Ex.: Alongamento - 15 min)"]
    B2 --> C["Ciclos (Repetição do Circuito)"]
    C --> S["Séries / Exercícios (Trabalho + Descanso)"]
```

Cada **Bloco (`WorkoutBlock`)** opera em um de **três modos visuais no editor**, que por baixo dos panos compilam para a mesma estrutura canônica (`RN-005`):

1. **Bloco Contínuo (*Single Duration Block*):**
   - Campos exibidos: `Nome`, `Preparação opcional`, `Duração Total`, `Transição pós-bloco opcional`.
   - Ideal para: *Pular corda 30 min*, *Corrida contínua 20 min*, *Alongamento final 15 min*.
2. **Bloco Intervalado Uniforme (*Standard HIIT / Tabata Block*):**
   - Campos exibidos: `Nome`, `Preparação`, `Trabalho`, `Descanso`, `Séries por Ciclo`, `Ciclos`, `Descanso entre Ciclos`, `Transição pós-bloco`.
   - Ideal para: *Tabata (20s/10s × 8)*, *Tiros de corrida (1m forte / 1m leve × 10)*, *Séries de musculação/calistenia com descanso fixo*.
3. **Bloco de Circuito Nomeado (*Named Exercises Circuit*):**
   - Igual ao Intervalado, porém permite dar **nomes individuais (e durações específicas, se desejado) a cada série do ciclo** (ex.: Série 1: *Flexão 40s*, Série 2: *Agachamento 40s*, Série 3: *Barra Fixa 30s*, Série 4: *Prancha 45s* — repetir por 3 ciclos).
   - Justificativa: permite que a **Orientação por Voz (`RF-TRN-012`)** anuncie exatamente *"Próximo exercício: Agachamento"* sem exigir criar 12 blocos separados!

---

## 2. Temporizadores Rápidos Independentes (*Quick Timers* — `RF-TRN-003`)

Acessíveis diretamente do topo da aba **Treinos** ou de atalho na **Home**, permitem iniciar uma atividade sem criar cadastro prévio:

| Modo Rápido | Parâmetros Rápidos | Comportamento |
|---|---|---|
| **Intervalado Rápido** | Preparo, Trabalho, Descanso, Séries | Compila 1 bloco intervalado imediato em memória. |
| **Tabata** | Pré-preenchido `10s prep / 20s work / 10s rest × 8 rounds` (4 min) + nº de Tabatas | Inicia em 1 toque. |
| **EMOM** | Intervalo (`1:00` padrão) × Total de Minutos (ex.: `15 min`) | Toca sinal/voz a cada virada de minuto para iniciar nova série de repetições. |
| **AMRAP (Regressivo)** | Preparo (`10s`) + Tempo Total (ex.: `12 min`) + botão opcional `+1 Round` na tela | Contagem regressiva única; permite contar rounds manuais na tela se desejado. |
| **Cronômetro Livre** | Preparo opcional + Contagem Progressiva (`00:00 -> ∞`) com botão de Volta (*Lap*) | Único modo progressivo; encerra quando o usuário toca em Concluir, gravando a duração real. |

Ao finalizar qualquer *Quick Timer*, a tela de resumo oferece um botão secundário discreto: **"Salvar como Treino Personalizado"**.

---

## 3. Máquina de Estados e Motor de Execução (`RF-TRN-007` a `RF-TRN-010`)

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> RUNNING : Start (Compila Timeline + Cria Checkpoint)
    RUNNING --> PAUSED : Pause / Chamada Telefônica
    PAUSED --> RUNNING : Resume (Acumula pausedMs)
    RUNNING --> WAITING_BLOCK_CONFIRM : Fim de Bloco (se modo manual ativo)
    WAITING_BLOCK_CONFIRM --> RUNNING : Confirmar Próximo Bloco
    RUNNING --> COMPLETED : Última etapa concluída
    PAUSED --> PARTIAL : Encerrar e Salvar (>= 30s)
    RUNNING --> PARTIAL : Encerrar e Salvar (>= 30s)
    PAUSED --> ABORTED : Descartar Sessão
    COMPLETED --> [*]
    PARTIAL --> [*]
    ABORTED --> [*]
```

### 3.1. Estrutura de Dados da Timeline Compilada (`TimelineStep`)
Ao tocar em **Iniciar**, o `TimelineCompiler` transforma o treino em um array determinístico:

```typescript
interface CompiledTimelineStep {
  index: number;
  phase: 'PREP' | 'WORK' | 'REST' | 'TRANSITION';
  title: string;              // Ex.: "Pular Corda" ou "Descanso"
  subtitle?: string;          // Ex.: "Bloco 1/3 • Ciclo 1/2 • Série 3/8"
  blockIndex: number;         // 0-based
  blockCount: number;
  cycleIndex: number;
  cycleCount: number;
  setIndex: number;
  setCount: number;
  baseDurationMs: number;
  adjustedDeltaMs: number;    // Soma de ajustes +10s / -10s em runtime
  startOffsetMs: number;      // Recalculado em O(N) apenas quando há skip/ajuste
  endOffsetMs: number;
  effectiveStyle: {
    backgroundColorTokenOrHex: string;
    soundPackId: string;
    voiceEnabled: boolean;
    autoAdvanceAtBlockEnd: boolean;
  };
}
```

### 3.2. Operações em Tempo de Execução
- **Avançar Etapa (`Skip Next`):** desloca `manualSkipOffsetMs` exatamente para `currentStep.endOffsetMs`, disparando feedback háptico, atualizando o checkpoint e reagendando os gatilhos futuros. Registra que a etapa pulada não teve duração integral efetiva (`effective_active_ms` contabiliza apenas os milissegundos realmente executados, evitando inflar minutos de treino se o usuário pular blocos inteiros!).
- **Retornar Etapa (`Skip Previous`):** se o usuário estiver a mais de `3 segundos` dentro da etapa atual, volta ao início da etapa atual (`currentStep.startOffsetMs`); se estiver nos primeiros `3 segundos` (ou tocar duas vezes seguidas), retorna ao início da etapa anterior (`prevStep.startOffsetMs`).
- **Ajustar Tempo (`+10s`, `+30s`, `-10s`):** soma o delta em `currentStep.adjustedDeltaMs` (piso mínimo de `1.000 ms` de duração total da etapa; se o tempo restante ficar `<= 0`, avança imediatamente para a próxima etapa).

### 3.3. Comportamento nos 7 Cenários de Execução Exigidos

| Cenário | Comportamento Determinístico do Motor |
|---|---|
| **1. Primeiro plano** | Loop visual via `requestAnimationFrame` / intervalo leve de `100ms` lendo `Clock.now()`, atualizando dígitos `tabular-nums` e disparando marcos sonoros/TTS com precisão `< 30ms`. `expo-keep-awake` ativo. |
| **2. Segundo plano** | Sessão de áudio nativa ativa mantém o event loop vivo para TTS/beeps; adicionalmente, notificações locais das próximas transições (`<= 16` slots) servem como rede de segurança caso o SO suspenda o processo. |
| **3. Tela bloqueada** | Mesmo comportamento do segundo plano; tela de bloqueio exibe notificação de sessão em andamento e reproduz voz/beeps normalmente (respeitando preferência de modo silencioso). |
| **4. Alternância entre apps** | Zero perda de tempo; ao focar o app novamente (`AppState === 'active'`), reconciliação imediata atualiza a UI no mesmo frame antes da pintura. |
| **5. Chamadas telefônicas** | Listener de interrupção de áudio do SO pausa automaticamente o timer no instante em que a chamada assume o áudio (`PAUSED_BY_INTERRUPTION`), preservando o ponto exato para retomada pelo usuário ao desligar. |
| **6. Encerramento inesperado** | Checkpoint síncrono persistido a cada transição/ação garante que nenhum dado da sessão em andamento se perca. |
| **7. Retorno após período longo** | Se o treino não estava pausado e o tempo total já expirou durante a ausência, o motor calcula o horário exato em que o treino terminou (`startedAt + plannedDuration`) e apresenta o resumo de conclusão (ou pergunta se o usuário realmente concluiu caso o processo tenha sido morto pelo SO). |

---

## 4. Personalização Hierárquica de Treinos (`RF-TRN-011`)

| Configuração | Escopo Global (Padrão) | Sobrescrita por Treino | Sobrescrita por Bloco |
|---|---|---|---|
| Cores (`PREP`, `WORK`, `REST`, `TRANSITION`, `DONE`) | Sim | Sim | Sim |
| Tempo padrão de preparação e descanso | Sim (`10s` prep / `15s` rest) | Usado ao criar novos blocos | Configurado diretamente no bloco |
| Pacote de sons (Apito, Boxe, Suave, Beeps, Mudo) | Sim | Sim | Sim |
| Volume relativo dos alertas (`10%` a `100%`) | Sim | Sim | Não necessário (usa do treino) |
| Vibração háptica | Sim | Sim | Sim |
| Orientação por voz (TTS) ativa | Sim | Sim | Sim |
| Manter tela ativa (*Keep Awake*) | Sim (Padrão: Ligado) | Sim | — |
| Contagem regressiva final (`3, 2, 1` visual/sonoro) | Sim (Padrão: `3s`) | Sim (`Off`, `3s`, `5s`, `10s`) | Sim |
| Comportamento ao finalizar bloco | Avançar automaticamente | Avançar auto ou Pausar aguardando toque | Configurável por bloco |
| Comportamento ao finalizar treino | Exibir resumo + sugerir água | Exibir resumo / Reiniciar em loop | — |

---

## 5. Orientação por Voz Offline (`RF-TRN-012`) e Coexistência Musical (`RF-TRN-013`)

### 5.1. Catálogo de Eventos Falados Configuráveis
O usuário pode ligar/desligar individualmente quais famílias de avisos deseja ouvir:
1. **Início de Preparação:** *"Prepare-se. Próximo: [Nome do Exercício/Bloco]"*
2. **Início de Trabalho:** *"Inicie: [Nome do Exercício]"* (ou apenas *"Vai!"* em séries rápidas `<= 15s` para não ocupar metade da série falando!).
3. **Início de Descanso:** *"Descanse [X] segundos. A seguir: [Próximo Exercício]"*
4. **Transição de Bloco:** *"Bloco concluído. Próximo bloco: [Nome do Bloco]"*
5. **Marcos de Tempo Restante (múltiplos selecionáveis):** `Metade do tempo` (se etapa `>= 40s`), `Faltam 30 segundos` (se etapa `>= 45s`), `Faltam 10 segundos` (se etapa `>= 20s`).
6. **Contagem Regressiva Falada:** `"5, 4, 3, 2, 1"` (ou `"3, 2, 1"`).
7. **Conclusão do Treino:** *"Treino concluído! Excelente trabalho."*

> **Regra Anti-Sobreposição de Voz:** Se uma etapa for muito curta (ex.: descanso de `10s` no Tabata), o motor suprime automaticamente avisos redundantes (*"Faltam 10 segundos"*) e prioriza frases curtas, evitando que uma frase atropele o início da próxima etapa.

### 5.2. Estratégia 100% Offline de Síntese e Fallback
1. Na inicialização e na Central de Áudio (`RF-CFG-007`), o app consulta `Speech.getAvailableVoicesAsync()`, filtrando vozes compatíveis com o locale ativo (`pt-BR`, `en-US`, `es-ES`) e priorizando aquelas marcadas como **instaladas localmente (`!networkRequired`)**.
2. Caso o aparelho Android não possua pacote offline instalado para o idioma escolhido ou o motor TTS do sistema esteja desativado:
   - O aplicativo **não trava nem fica mudo**: aciona automaticamente o **Modo Fallback de Cues Sonoros Locais** (sons tonais distintos para Preparo, Trabalho, Aviso de 10s, Contagem 3-2-1, Descanso e Conclusão, `.wav` pré-embarcados no bundle).
   - Exibe um aviso informativo amigável nas configurações de Voz com botão direto para abrir as configurações de *Text-to-Speech* do sistema caso o usuário queira baixar a voz gratuita do SO.
