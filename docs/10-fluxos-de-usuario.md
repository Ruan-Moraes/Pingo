# 10 — Fluxos de Usuário

Este documento mapeia os fluxos principais e alternativos de utilização do **HydroTempo**, garantindo mínima fricção nas ações recorrentes e tratamento previsível de interrupções.

---

## 1. Fluxo de Onboarding Inicial (`RF-CFG-001`)

Objetivo: deixar o aplicativo pronto e personalizado em `< 45 segundos` na primeira abertura, sem nenhuma barreira obrigatória de conta ou internet.

```mermaid
flowchart LR
    A["Primeira Abertura"] --> S1["Passo 1: Idioma, Tema e Unidades (pré-detectados do SO)"]
    S1 --> S2["Passo 2: Perfil Opcional (Peso/Sexo/Idade/Rotina) -> Meta de Água Calculada ou Manual"]
    S2 --> S3["Passo 3: Horário de Acordar e Dormir + Meta Semanal de Treino"]
    S3 --> S4["Passo 4: Ativar Lembretes Locais (Permissão do SO)"]
    S1 -. "Pular tudo (Usa padrões do SO + 2.000 ml)" .-> H["Tela Inicial (Hoje)"]
    S2 -. "Pular etapa" .-> S3
    S4 --> H
```

- **Decisões de UX no Onboarding:**
  - O Passo 1 já vem pré-preenchido automaticamente com o idioma do sistema (`pt-BR`, `en-US` ou `es-ES`), tema do sistema e unidades regionais (`kg`/`ml` ou `lb`/`fl oz`), bastando tocar em *Continuar* se estiver correto.
  - Se o usuário negar a permissão de notificação no Passo 4, o onboarding **conclui normalmente sem erro**, desativa o switch de lembretes automáticos e salva `onboarding_completed = true`.

---

## 2. Fluxo de Criação e Execução de Treino Composto + Hidratação Intra-Treino

```mermaid
sequenceDiagram
    actor U as Usuário
    participant App as UI Player / Editor
    participant Engine as WorkoutEngine + AudioEngine
    participant Hyd as HydrationService + ReminderScheduler
    participant DB as SQLite Local

    U->>App: Cria ou seleciona "Treino 60m (Corda + Calistenia + Alongamento)"
    U->>App: Toca em "Iniciar Treino" (1 toque)
    App->>Engine: compileTimeline(workout) + startSession()
    Engine->>DB: Salva active_workout_checkpoint
    Engine->>Hyd: suppressRemindersDuringWorkout(estimatedEnd)
    Engine-->>U: Fase PREP (Cor Âmbar + Voz: "Prepare-se: Pular Corda")

    loop Etapas de WORK e REST
        Engine-->>U: Fase WORK (Cor Esmeralda + Ducking + KeepAwake)
        Engine-->>U: Fase REST (Cor Azul + Exibe botão "+250ml Squeeze")
        opt Usuário bebe água no descanso
            U->>App: Toca "+250 ml" (1 toque, sem pausar timer)
            App->>Hyd: logWater(250ml, sessionId)
            Hyd->>DB: Insere hydration_log + atualiza daily_summary
            App-->>U: Haptic leve + Toast "Hidratação +250 ml"
        end
    end

    Engine->>DB: Transação: salva workout_session (COMPLETED) + limpa checkpoint
    Engine->>Hyd: Restaura agenda de lembretes + calcula sugestão ACSM (+600 ml)
    App-->>U: Tela Resumo da Sessão + Card "Adicionar +600 ml à meta de hoje?"
    U->>App: Confirma "+600 ml" (ou fecha)
    App->>DB: Atualiza workout_adjustment_ml da data lógica atual
```

---

## 3. Fluxo de Registro Rápido de Água (4 Caminhos de 1 Toque)

O usuário dispõe de **4 pontos de entrada rápidos** que convergem para o mesmo caso de uso (`features/log-water`):

1. **Pela Aba "Hoje" (Visão Geral):** toca diretamente em um dos chips de recipientes favoritos (`200 ml`, `250 ml`, `500 ml`, `750 ml`) -> grava instantaneamente + exibe *Undo* por 5s.
2. **Pela Aba "Hidratação":** toca no recipiente desejado na grade principal (1 toque) ou toca em `+ Volume Personalizado / Retroativo` para escolher quantidade fracionada, bebida opcional ou horário passado.
3. **Pela Notificação Local (Com o app fechado / tela bloqueada):** expande ou visualiza os botões da notificação e toca em **`+250 ml`** ou **`+500 ml`** -> grava em background no SQLite, cancela os demais lembretes do dia caso atinja `100%` da meta e fecha o banner sem abrir o aplicativo.
4. **Durante o Descanso do Treino:** toca na pílula de hidratação exibida no rodapé das fases `REST` e `TRANSITION`.

---

## 4. Fluxo de Recuperação de Sessão Interrompida (`Crash / Kill Recovery`)

1. Usuário está aos `32 minutos` de um treino de `45 minutos` e a bateria do celular acaba (ou o sistema operacional mata o processo em segundo plano).
2. Ao religar o celular e abrir o **HydroTempo**, o inicializador na camada `app` lê `active_workout_checkpoint`.
3. Dois sub-casos determinísticos:
   - **Caso A — Pouco tempo se passou (ex.: reabriu 2 minutos depois):** exibe modal imediato no topo: *"Treino em andamento detectado (Bloco 2/3 — 32m concluídos)"* com botões **[Retomar Agora]**, **[Salvar Progresso Parcial (32m)]** e **[Descartar]**.
   - **Caso B — Muito tempo se passou (ex.: reabriu 4 horas depois):** exibe modal claro explicando que o treino ficou interrompido às `HH:mm`, oferecendo **[Registrar como Concluído (45m)]**, **[Salvar até a Interrupção (32m — Parcial)]** ou **[Descartar]**.

---

## 5. Fluxo de Backup e Restauração Local (`RF-CFG-009`)

### 5.1. Exportação
`Configurações` -> `Dados e Backup` -> `Criar Backup Local` -> Gera JSON + Hash SHA-256 em `< 300 ms` -> Abre *Share Sheet / Files* nativo -> Usuário salva localmente -> Atualiza timestamp de `last_backup_at`.

### 5.2. Restauração Segura
`Configurações` -> `Dados e Backup` -> `Restaurar Backup` -> Seleciona arquivo `.json` no aparelho -> Valida cabeçalho, versão, checksum SHA-256 e schema Zod:
- **Se inválido/corrompido:** exibe alerta detalhando o motivo exato (*"Arquivo corrompido ou incompatível — seus dados atuais permanecem intactos"*) e encerra sem alterar nada.
- **Se válido:** mostra prévia do conteúdo do backup -> Usuário confirma substituição -> Executa transação SQLite atômica -> Reagenda notificações locais conforme preferências restauradas -> Redireciona para a Home atualizada.
