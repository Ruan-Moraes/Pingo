# 20 — Plano de Implementação Incremental

Este documento estabelece o roteiro de engenharia para construção do **HydroTempo** após a aprovação desta documentação, estruturado em **8 Etapas Incrementais (`ETAPA-01` a `ETAPA-08`)**, cada uma entregando um incremento vertical testável e íntegro.

---

## Visão Geral da Sequência de Engenharia

```mermaid
flowchart LR
    E1["ETAPA 01\nFundação FSD, DB, Tema & i18n"] --> E2["ETAPA 02\nPerfil Único & Módulo Hidratação"]
    E2 --> E3["ETAPA 03\nCRUD Treinos Compostos & Templates"]
    E3 --> E4["ETAPA 04\nPlayer Determinístico, Voz & Background"]
    E4 --> E5["ETAPA 05\nLembretes Locais & Sinergia Treino+Água"]
    E5 --> E6["ETAPA 06\nHome Unificada, Onboarding, Metas & Calendário"]
    E6 --> E7["ETAPA 07\nEstatísticas, Central de Ajustes & Backup"]
    E7 --> E8["ETAPA 08\nPolimento, Could Haves, Stress & Homologação Física"]
```

---

## Detalhamento das Etapas

### ETAPA-01 — Fundação Arquitetural, Persistência SQLite, Design System e i18n
- **Objetivo:** Configurar o projeto Expo (Development Build + TypeScript estrito), estruturar as camadas FSD + Expo Router sem colisão, implantar o esquema SQLite com migrações Drizzle, o sistema de tokens de tema e a infraestrutura trilíngue e de unidades canônicas.
- **Escopo e Requisitos Contemplados:** `RF-CFG-003`, `RF-CFG-004`, `RF-CFG-005`, `RNF-001`, `RNF-009`, `RNF-012`, `RNF-014`, `RNF-015`, `RNF-016`, `RN-001`, `RN-002`, `RN-024`, `RN-025`.
- **Dependências:** Aprovação formal da documentação da Fase 1.
- **Riscos:** Conflito de caminhos de alias TypeScript/Babel com Expo Router ou falha de bundling de arquivos `.sql` de migração. *Mitigação:* configurar `tsconfig.json` (`@/* -> ./src/*`), `babel-plugin-inline-import` para `.sql` e regras ESLint de fronteira FSD já no primeiro commit.
- **Entregáveis:** Projeto inicializando em Android/iOS com navegação base das 5 abas, banco SQLite (WAL + FKs) migrando automaticamente, componentes atômicos (`Button`, `Card`, `Ring`, `Sheet`, `Text` com `tabular-nums`), troca ao vivo entre Claro/Escuro e `pt-BR`/`en-US`/`es-ES`, e conversores de unidades.
- **Critérios de Conclusão:** `CA-036`, `CA-037`, `CA-038`, `CA-050`.
- **Estratégia de Validação e Testes:** Testes unitários de `UnitConverter`, `LogicalDate`, contraste WCAG (`RN-025`), paridade de chaves JSON de tradução e teste de integração de migração inicial SQLite.

---

### ETAPA-02 — Perfil Pessoal Unificado e Núcleo de Hidratação
- **Objetivo:** Implementar a fonte única de perfil/rotina e todo o fluxo de metas, recipientes personalizados e registro rápido/retroativo de hidratação.
- **Escopo e Requisitos Contemplados:** `RF-CFG-002`, `RF-HID-001` a `RF-HID-006`, `RN-003`, `RN-009`, `RN-010`, `RN-012`, `RN-013`, `RN-014`, `RN-020`.
- **Dependências:** `ETAPA-01`.
- **Riscos:** Quebra de cálculo em rotinas que atravessam a meia-noite ou perda de meta histórica ao editar a meta atual. *Mitigação:* testes exaustivos da `RN-014` e versionamento temporal em `hydration_goals` + `daily_summaries`.
- **Entregáveis:** Tela de Perfil Pessoal, Calculadora Científica (EFSA/NAM com transparência alimentar de 20%), Gerenciador *drag-and-drop* de Recipientes Personalizados, Aba **Água** funcional com registro de 1 toque + *Undo* (5s) e edição/lançamento retroativo.
- **Critérios de Conclusão:** `CA-020` a `CA-025`, `CA-035`, `CA-044`, `CA-046`, `CA-047`.
- **Estratégia de Validação e Testes:** Testes unitários de `HydrationCalculator` e `LogicalDate`; testes de integração SQLite validando transações de log + resumo diário; testes de componentes RNTL do registro de 1 toque.

---

### ETAPA-03 — Gerenciamento de Treinos Compostos, Blocos e Templates Offline
- **Objetivo:** Construir a modelagem, os repositórios, o compilador puro de timeline e as interfaces de listagem, busca, reordenação e edição de treinos compostos por múltiplos blocos.
- **Escopo e Requisitos Contemplados:** `RF-TRN-001`, `RF-TRN-002`, `RF-TRN-004`, `RF-TRN-005`, `RF-TRN-006`, `RF-TRN-011` (cadastro/herança), `RN-004`, `RN-005`, `RN-007`, `RN-021`.
- **Dependências:** `ETAPA-01`.
- **Riscos:** Formulário de edição de blocos ficar pesado ou confuso para blocos simples contínuos. *Mitigação:* `react-hook-form` + alternância limpa entre os 3 modos visuais de bloco (`Contínuo`, `Intervalado`, `Circuito Nomeado`).
- **Entregáveis:** Aba **Treinos**, seeds de Templates Offline nos 3 idiomas, Editor completo de Treino e Blocos, Detalhe de Treino, Favoritos, *Drag-and-drop* e `TimelineCompiler` 100% testado.
- **Critérios de Conclusão:** `CA-001`, `CA-002`, `CA-003`, `CA-005`, `CA-006`, `CA-007`.
- **Estratégia de Validação e Testes:** Testes unitários cobrindo todas as permutações do `TimelineCompiler` e cascata de herança; testes de integração SQLite para duplicação de treino e *soft-delete* com histórico preservado.

---

### ETAPA-04 — Motor de Execução Determinístico, Player Imersivo, Voz Offline e Segundo Plano
- **Objetivo:** Entregar o coração técnico do módulo de treinos: temporizador imune a deriva temporal, *Quick Timers*, orientações faladas offline, *audio ducking* seguro, operação com tela bloqueada e recuperação de *checkpoint*.
- **Escopo e Requisitos Contemplados:** `RF-TRN-003`, `RF-TRN-007` a `RF-TRN-017`, `RNF-003`, `RNF-004`, `RNF-005`, `RNF-013`, `RN-006`, `RN-008`, `RN-019`, `CC-001` a `CC-003`, `CC-007`, `CC-012`, `CC-015`, `CC-019`.
- **Dependências:** `ETAPA-03` e geração de **Expo Development Build** para Android e iOS.
- **Riscos:** Bug de *permanent ducking* no Android ou suspensão em tela bloqueada. *Mitigação:* máquina de estados explícita `AudioSessionManager` com watchdog de restauração `mixWithOthers`, sessão de background ativa apenas em `RUNNING` e reconciliação `AppState` + relógio monotônico.
- **Entregáveis:** *Quick Timers* (Intervalo, Tabata, EMOM, AMRAP, Livre), Tela `WorkoutPlayerPage` de alto contraste com *Keep Awake* e *Touch Lock*, `AudioEngine` (`.wav` locais + `expo-speech` + fallback), persistência de `workout_sessions`, tela de Resumo Pós-Treino e fluxo de *Crash Recovery*.
- **Critérios de Conclusão:** `CA-004`, `CA-008` a `CA-018`, `CA-041`, `CA-043`, `CA-045`.
- **Estratégia de Validação e Testes:** Testes unitários de avanço temporal simulado de 2h com `FakeClockPort`; homologação em *Development Build* com música externa tocando e tela bloqueada.

---

### ETAPA-05 — Motor Local de Lembretes, Ações na Notificação e Sinergia Treino × Água
- **Objetivo:** Implementar o agendador inteligente de janela deslizante (`<= 48` slots), notificações interativas em background e todas as integrações cruzadas entre Hidratação e Exercícios.
- **Escopo e Requisitos Contemplados:** `RF-HID-008` a `RF-HID-014`, `RNF-006`, `RN-011`, `RN-015` a `RN-018`, `CC-004` a `CC-006`, `CC-008`, `CC-017`, `CC-018`.
- **Dependências:** `ETAPA-02` e `ETAPA-04`.
- **Riscos:** Estouro do limite de 64 notificações do iOS ou falha de listener em background ao clicar no botão da notificação com o app encerrado. *Mitigação:* invariante rígida de orçamento (`48 + 16 = 64`) testada em unidade e registro de `setNotificationCategoryAsync` + listener no escopo raiz do entrypoint.
- **Entregáveis:** Tela de Lembretes de Hidratação, `ReminderReconciler` (Adaptativo, Intervalo Fixo, Horários Fixos), ações rápidas `+Recipiente` / `Adiar` direto na notificação, pílula de água de 1 toque no descanso do Player de Treino, supressão automática durante esforço e card de bônus hídrico ACSM no resumo pós-treino.
- **Critérios de Conclusão:** `CA-027` a `CA-033`, `CA-048`, `CA-049`.
- **Estratégia de Validação e Testes:** Testes unitários da fila de agendamentos em múltiplos dias e viradas de fuso; teste em *Development Build* do clique em botão da notificação com app fechado.

---

### ETAPA-06 — Onboarding, Visão Geral ("Hoje"), Metas de Treino e Calendário Unificado
- **Objetivo:** Consolidar a experiência diária na Home, o onboarding inicial de 4 passos, o motor de metas/*streaks* com dias de descanso programado e o Calendário Unificado interativo.
- **Escopo e Requisitos Contemplados:** `RF-CFG-001`, `RF-CFG-012`, `RF-HIS-001` a `RF-HIS-007`, `RF-HIS-010`, `RNF-002`, `RNF-010`, `RN-022`, `RN-023`.
- **Dependências:** `ETAPA-02`, `ETAPA-04`, `ETAPA-05`.
- **Riscos:** Poluição visual nas células do calendário em telas de `360dp`. *Mitigação:* renderização vetorial limpa de anel duplo dividido (`react-native-svg`) sem textos internos + legenda expansível.
- **Entregáveis:** Fluxo de Onboarding pulável, Aba **Hoje** completa operável com uma mão, Configuração de Metas de Exercício e *Rest Days*, Aba **Histórico — Visão Calendário** e painel cronológico unificado de detalhe/edição do dia selecionado.
- **Critérios de Conclusão:** `CA-034`, `CA-053`, `CA-054`.
- **Estratégia de Validação e Testes:** Testes unitários de `StreakEngine` (com e sem dias de descanso, metas semanais e diárias); testes de acessibilidade VoiceOver/TalkBack nas células do calendário.

---

### ETAPA-07 — Estatísticas, Central Avançada de Ajustes, Backup SHA-256 e Exportação
- **Objetivo:** Implementar gráficos analíticos locais, personalização avançada de cores com validação WCAG, central de áudio/diagnóstico de permissões e gerenciamento completo de backup/exportação/limpeza de dados.
- **Escopo e Requisitos Contemplados:** `RF-CFG-006` (seletor livre), `RF-CFG-007` a `RF-CFG-011`, `RF-HIS-008`, `RF-HIS-009`, `RNF-007`, `RNF-008`, `RN-027`, `RN-028`, `CC-020`, `CC-022`.
- **Dependências:** `ETAPA-06`.
- **Riscos:** Corrupção acidental durante importação de arquivo inválido. *Mitigação:* validação em 4 barreiras (`Magic` -> `Version` -> `SHA-256` -> `Zod`) antes de iniciar transação SQLite.
- **Entregáveis:** Aba **Histórico — Visão Estatísticas** (`7d`/`30d`/`12m` + card de sinergia Treino × Água), Central de Sons e Voz com pré-escuta, Painel de Diagnóstico de Permissões do SO, Backup/Restauração `.hydrotempo-backup.json`, Exportação `CSV`/`JSON` e fluxos protegidos de Limpeza Seletiva e *Factory Reset*.
- **Critérios de Conclusão:** `CA-039`, `CA-040`, `CA-042`, `CA-051`, `CA-052`, `CA-055`.
- **Estratégia de Validação e Testes:** Testes de corrupção/adulteração de arquivos de backup, teste de rollback transacional e auditoria de tráfego zero em Modo Avião.

---

### ETAPA-08 — Funcionalidades Opcionais (*Could Have*), Teste de Carga de 5 Anos e Homologação Física
- **Objetivo:** Incorporar melhorias opcionais de baixo acoplamento, executar testes E2E completos (`Maestro`), teste de estresse com 5 anos de dados simulados, bloqueio de permissão `INTERNET` na build de produção e bateria de testes físicos Android/iOS.
- **Escopo e Requisitos Contemplados:** `RF-TRN-018` (compartilhar preset de treino), `RF-HID-007` (tipos de bebida opcionais), `RNF-001` a `RNF-004`, protocolo físico `PHY-01` a `PHY-06`.
- **Dependências:** `ETAPA-07`.
- **Riscos:** Regressão sutil de performance em listas longas ou diferenças de motor TTS entre fabricantes Android. *Mitigação:* `FlashList` / virtualização otimizada no histórico longo e homologação real em dispositivos físicos em Modo Avião.
- **Entregáveis:** Suíte Maestro E2E verde, benchmark de `< 15 ms` com 22.000 registros no SQLite, builds `release` Android e iOS auditadas sem permissões de rede ou SDKs de rastreamento, prontas para uso e distribuição.
- **Critérios de Conclusão:** `CA-019`, `CA-026` e 100% do checklist `PHY-01..06` aprovado.

---

## Decisões Recomendadas para Validação do Usuário Antes da Fase 2 (Implementação)

Embora toda a documentação já traga padrões recomendados sólidos para que nenhum desenvolvedor fique bloqueado, destacam-se **4 pontos de preferência de produto** para sua confirmação na revisão:

1. **Nome definitivo do produto e da pasta:** mantemos **`HydroTempo`** (`/Users/ruanmoraes/Documents/Projetos/HydroTempo`)?
2. **Virada do Dia Lógico (`RN-014`):** concorda em deixar `Automática pós-sono` como padrão (para não zerar a meta à meia-noite quando a pessoa dorme à `01:00`), com opção de mudar para `00:00 estrito` em Ajustes?
3. **Bônus Hídrico Pós-Treino (`RF-HID-013`):** concorda com o comportamento padrão **"Perguntar no resumo pós-treino"** (ex.: *"Adicionar +450 ml à meta de hoje?"*), permitindo mudar para automático ou desligado?
4. **Escopo dos itens *Could Have* (`RF-HID-007` Tipos de Bebida e `RF-TRN-018` Exportar Preset Individual de Treino):** deseja incluí-los já na `ETAPA-08` da v1.0 ou reservá-los para a v1.1?
