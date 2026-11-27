# 19 — Backlog do Produto e Matriz de Priorização (MoSCoW)

Este documento organiza o backlog completo do **HydroTempo** em **8 Épicos (`EP-01` a `EP-08`)** e **32 Histórias de Usuário (`US-001` a `US-032`)**, classificando cada entrega segundo **MoSCoW**, **origem do requisito** e **rastreabilidade completa**.

---

## 1. Legenda de Classificação

- **Prioridade MoSCoW:**
  - **Must Have:** indispensável para o lançamento da v1.0.
  - **Should Have:** importante e previsto na v1.0 logo após os itens *Must*, sem comprometer a fundação.
  - **Could Have:** desejável / polimento diferencial incluído se não impactar estabilidade; desacoplado arquiteturalmente.
  - **Won't Have (v1.0):** explicitamente fora desta versão (`WH-001` a `WH-004`, documentados em `03-requisitos-funcionais.md`).
- **Origem:**
  - `[SOL]` Solicitado explicitamente pelo usuário.
  - `[REF]` Identificado nos aplicativos de referência analisados.
  - `[PRO]` Melhoria proposta pela análise de produto/engenharia.
  - `[TEC]` Exigência / validação de viabilidade técnica de SO.

---

## 2. Épicos e Histórias de Usuário

### EP-01 — Fundação Offline, Tema Dinâmico, i18n e Perfil Único
| ID | História / Capacidade | Requisitos | Origem | MoSCoW | Etapa |
|---|---|---|---|---|---|
| `US-001` | Inicialização offline-first, SQLite (WAL) + Drizzle, MMKV e estrutura FSD + Expo Router | `RNF-001`, `RNF-012`, `RNF-014`, `RNF-016` | `[SOL][TEC]` | **Must Have** | `ETAPA-01` |
| `US-002` | Sistema de Design Tokens semânticos, temas Claro/Escuro/Auto e 5 paletas curadas | `RF-CFG-005`, `RF-CFG-006`, `RNF-009` | `[SOL]` | **Must Have** | `ETAPA-01` |
| `US-003` | Seletor livre de cores customizadas com guardião automático de contraste WCAG | `RF-CFG-006`, `RN-025` | `[SOL][PRO]` | **Should Have** | `ETAPA-07` |
| `US-004` | Internacionalização completa (`pt-BR`, `en-US`, `es-ES`) e conversor canônico de unidades (`kg`/`lb`, `ml`/`L`/`fl oz`) | `RF-CFG-003`, `RF-CFG-004`, `RN-001`, `RN-002`, `RN-024` | `[SOL]` | **Must Have** | `ETAPA-01` |
| `US-005` | Cadastro de Perfil Pessoal Único e rotina de sono/vigília (incluindo virada pós-meia-noite) | `RF-CFG-002`, `RN-003`, `RN-014` | `[SOL]` | **Must Have** | `ETAPA-02` |

### EP-02 — Gestão de Treinos Compostos e Templates
| ID | História / Capacidade | Requisitos | Origem | MoSCoW | Etapa |
|---|---|---|---|---|---|
| `US-006` | CRUD completo de treinos personalizados (criar, editar, renomear, duplicar, soft-delete) | `RF-TRN-001`, `RN-004`, `RN-021` | `[SOL]` | **Must Have** | `ETAPA-03` |
| `US-007` | Editor de múltiplos blocos sequenciais (Contínuo, Intervalado e Circuito Nomeado) + compilador de timeline | `RF-TRN-004`, `RF-TRN-005`, `RN-005`, `RN-007` | `[SOL][REF]` | **Must Have** | `ETAPA-03` |
| `US-008` | Favoritos, reordenação *drag-and-drop* e filtros por modalidade/busca | `RF-TRN-002` | `[SOL][PRO]` | **Must Have** | `ETAPA-03` |
| `US-009` | Temporizador Rápido Avulso (*Quick Timer*: Intervalo, Tabata, EMOM, AMRAP, Livre) + salvar como treino | `RF-TRN-003` | `[SOL][REF]` | **Must Have** | `ETAPA-04` |
| `US-010` | Biblioteca inicial de Templates Offline nos 3 idiomas | `RF-TRN-006` | `[REF][PRO]` | **Should Have** | `ETAPA-03` |
| `US-011` | Compartilhamento offline de preset individual de treino via arquivo `.json` | `RF-TRN-018` | `[REF][PRO]` | **Could Have** | `ETAPA-08` |

### EP-03 — Execução Determinística do Temporizador, Voz Offline e Segundo Plano
| ID | História / Capacidade | Requisitos | Origem | MoSCoW | Etapa |
|---|---|---|---|---|---|
| `US-012` | Motor determinístico por timestamps (Play, Pause, Resume, Skip, Restart, `+10s/+30s/-10s`) | `RF-TRN-007`, `RF-TRN-008`, `RNF-005`, `RN-006` | `[SOL]` | **Must Have** | `ETAPA-04` |
| `US-013` | Interface imersiva do Player de alto contraste à distância + *Keep Awake* + *Touch Lock* | `RF-TRN-009`, `RF-TRN-011`, `RF-TRN-015` | `[SOL][REF]` | **Must Have** (*Lock* = Should) | `ETAPA-04` |
| `US-014` | Efeitos sonoros `.wav` embarcados, vibração háptica e Orientação por Voz Offline (`expo-speech` + fallback) | `RF-TRN-012`, `RF-TRN-014`, `RN-019` | `[SOL][TEC]` | **Must Have** | `ETAPA-04` |
| `US-015` | Coexistência segura com música externa (*Audio Ducking* sem bug de volume preso) | `RF-TRN-013`, `RN-019` | `[SOL][PRO]` | **Must Have** | `ETAPA-04` |
| `US-016` | Operação em segundo plano, tela bloqueada, pausa em chamadas e recuperação de *checkpoint* pós-crash | `RF-TRN-010`, `RF-TRN-017`, `RNF-013`, `CC-001` | `[SOL][TEC]` | **Must Have** | `ETAPA-04` |
| `US-017` | Persistência automática de sessão (`COMPLETED`, `PARTIAL`, `ABORTED`) e tela de resumo pós-treino | `RF-TRN-016`, `RN-008` | `[SOL]` | **Must Have** | `ETAPA-04` |

### EP-04 — Hidratação Científica e Registro Rápido
| ID | História / Capacidade | Requisitos | Origem | MoSCoW | Etapa |
|---|---|---|---|---|---|
| `US-018` | Meta diária manual e Calculadora Científica transparente (EFSA / NAM com desconto alimentar de 20%) | `RF-HID-001`, `RF-HID-002`, `RN-009`, `RN-010` | `[SOL]` | **Must Have** | `ETAPA-02` |
| `US-019` | Gerenciador de recipientes personalizados (nome, ícone, cor, capacidade, ordem) com presets iniciais | `RF-HID-006`, `RN-002` | `[SOL]` | **Must Have** | `ETAPA-02` |
| `US-020` | Painel diário de hidratação, registro de 1 toque + *Undo* e tratamento de consumo acima de 100% | `RF-HID-003`, `RF-HID-004`, `RN-012` | `[SOL][PRO]` | **Must Have** | `ETAPA-02` |
| `US-021` | Edição, exclusão e lançamento retroativo de registros de consumo | `RF-HID-005`, `RN-013` | `[SOL]` | **Must Have** | `ETAPA-02` |
| `US-022` | Tipos de bebida opcionais com fator de hidratação configurável | `RF-HID-007` | `[REF]` | **Could Have** | `ETAPA-08` |

### EP-05 — Motor de Lembretes Locais e Notificações Interativas
| ID | História / Capacidade | Requisitos | Origem | MoSCoW | Etapa |
|---|---|---|---|---|---|
| `US-023` | Agendador de janela deslizante (`<= 48` slots) nos 3 modos (Adaptativo, Intervalo Fixo, Horários Fixos) | `RF-HID-008`, `RF-HID-009`, `RNF-006`, `RN-015`, `RN-016` | `[SOL][TEC]` | **Must Have** | `ETAPA-05` |
| `US-024` | *Quiet Hours*, dias ativos, *Snooze*, pausa temporária e cancelamento automático ao atingir 100% da meta | `RF-HID-010`, `RN-017` | `[SOL]` | **Must Have** | `ETAPA-05` |
| `US-025` | Botões de ação rápida diretamente na notificação (`+Recipiente 1`, `+Recipiente 2`, `Adiar`) em background | `RF-HID-011`, `TEC` | `[SOL][REF][TEC]` | **Should Have** | `ETAPA-05` |

### EP-06 — Sinergia Nativa Treino × Hidratação e Visão Geral ("Hoje")
| ID | História / Capacidade | Requisitos | Origem | MoSCoW | Etapa |
|---|---|---|---|---|---|
| `US-026` | Atalho de água de 1 toque nos descansos do Player + supressão automática de lembretes no esforço | `RF-HID-012`, `RN-018` | `[SOL]` | **Must Have** | `ETAPA-05` |
| `US-027` | Ajuste sugerido/automático de meta hídrica pós-treino (ACSM) + lembretes opcionais pré/pós-treino | `RF-HID-013`, `RF-HID-014`, `RN-011` | `[SOL]` | **Should Have** (`RF-HID-014` = Could) | `ETAPA-05` |
| `US-028` | Tela Inicial consolidada ("Hoje") operável com uma mão + Onboarding inicial curto e pulável | `RF-CFG-001`, `RF-CFG-012`, `RNF-010` | `[SOL]` | **Must Have** | `ETAPA-06` |

### EP-07 — Histórico Unificado, Metas, Calendário e Estatísticas
| ID | História / Capacidade | Requisitos | Origem | MoSCoW | Etapa |
|---|---|---|---|---|---|
| `US-029` | Metas de exercício configuráveis, dias de descanso programado (*Rest Days*) e motor de *Streaks* com snapshots imutáveis | `RF-HIS-001`, `RF-HIS-002`, `RF-HIS-003`, `RN-020`, `RN-022`, `RN-023` | `[SOL][PRO]` | **Must Have** (*Rest Days* = Should) | `ETAPA-06` |
| `US-030` | Calendário Unificado acessível de anel duplo + detalhe cronológico unificado do dia + edição histórica | `RF-HIS-004`, `RF-HIS-005`, `RF-HIS-006`, `RF-HIS-007`, `RF-HIS-010` | `[SOL]` | **Must Have** | `ETAPA-06` |
| `US-031` | Painel de Estatísticas e Gráficos (Semanal, Mensal, Anual) + card analítico de correlação Treino × Água | `RF-HIS-008`, `RF-HIS-009` | `[SOL][PRO]` | **Should Have** (`RF-HIS-009` = Could) | `ETAPA-07` |

### EP-08 — Central de Áudio/Permissões, Backup Offline e Exportação
| ID | História / Capacidade | Requisitos | Origem | MoSCoW | Etapa |
|---|---|---|---|---|---|
| `US-032` | Central de Sons/Voz com prévia, Diagnóstico de Permissões do SO, Backup/Restauração SHA-256, Exportação CSV/JSON e Reset Seguro | `RF-CFG-007` a `RF-CFG-011`, `RNF-008`, `RN-027`, `RN-028` | `[SOL]` | **Must Have** (`CSV` = Should) | `ETAPA-07` / `ETAPA-08` |

---

## 3. Resumo Quantitativo de Cobertura e Priorização

- **Requisitos Funcionais Totais:** `54` (`RF-TRN-001..018`, `RF-HID-001..014`, `RF-CFG-001..012`, `RF-HIS-001..010`).
  - **Must Have:** `39` requisitos (`72%`) — núcleo funcional completo e integrado.
  - **Should Have:** `10` requisitos (`19%`) — polimento essencial previsto na v1.0.
  - **Could Have:** `5` requisitos (`9%`) — melhorias opcionais desacopladas.
  - **Requisitos Solicitados Excluídos Silenciosamente:** **`0` (Zero)**.
