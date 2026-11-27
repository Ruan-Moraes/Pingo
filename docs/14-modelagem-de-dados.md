# 14 — Persistência e Modelagem de Dados (SQLite)

Este documento especifica a justificativa do banco de dados, o diagrama entidade-relacionamento, o esquema físico relacional em **SQLite** (gerenciado via `expo-sqlite` + `drizzle-orm`), os índices de performance e as políticas de integridade histórica.

---

## 1. Justificativa do SQLite + MMKV (Arquitetura Híbrida Coesa)

1. **SQLite (`expo-sqlite` em modo WAL) como Fonte Principal de Verdade Relacional:**
   - Suporta **transações ACID reais**, chaves estrangeiras (`PRAGMA foreign_keys = ON`) e agregações temporais (`SUM`, `AVG`, `GROUP BY logical_date`, filtros por intervalo de datas) executadas em código nativo C em `< 5 ms`, mesmo após anos de uso diário.
   - Armazena todo o domínio em um único arquivo `.db` compacto e determinístico, facilitando backup, migrações versionadas e auditoria.
2. **MMKV (`react-native-mmkv`) apenas para Estado Efêmero Síncrono de Boot e Checkpoint:**
   - Espelha cache síncrono de boot (`themeMode`, `paletteId`, `locale`, `onboardingCompleted`) para renderizar o primeiro frame instantaneamente sem tela branca, e guarda o `active_workout_checkpoint` de baixa latência durante os ticks da sessão ativa. A fonte canônica durável permanece no SQLite.

---

## 2. Diagrama Entidade-Relacionamento (ERD)

```mermaid
erDiagram
    USER_PROFILE ||--o{ HYDRATION_GOALS : "baseia sugestao"
    APP_SETTINGS ||--|| USER_PROFILE : "complementa"
    WORKOUTS ||--|{ WORKOUT_BLOCKS : "possui 1..N"
    WORKOUT_BLOCKS ||--o{ WORKOUT_BLOCK_EXERCISES : "lista opcional"
    WORKOUTS ||--o{ WORKOUT_SESSIONS : "origina (nullable p/ quick timer)"
    WORKOUT_SESSIONS ||--o{ HYDRATION_LOGS : "registra agua intra-treino"
    HYDRATION_CONTAINERS ||--o{ HYDRATION_LOGS : "referencia opcional"
    DAILY_SUMMARIES ||--o{ WORKOUT_SESSIONS : "consolida por logical_date"
    DAILY_SUMMARIES ||--o{ HYDRATION_LOGS : "consolida por logical_date"
    HYDRATION_GOALS ||--o{ DAILY_SUMMARIES : "snapshot vigente"
    WORKOUT_GOALS ||--o{ DAILY_SUMMARIES : "snapshot vigente"
    SCHEDULED_REST_DAYS }o--|| WORKOUT_GOALS : "protege streak"
```

---

## 3. Esquema Relacional Detalhado (Tabelas e Colunas)

Todas as tabelas adotam chaves primárias `TEXT` (UUID v7 ordenável no tempo gerado localmente) ou `INTEGER` singleton (`id = 1` para tabelas de registro único), unidades canônicas inteiras (`ms`, `ml`, `g` — `RN-001`) e timestamps ISO-8601 UTC.

### 3.1. `user_profile` (Singleton: `id = 1`)
| Coluna | Tipo SQLite | Nulo? | Descrição |
|---|---|---|---|
| `id` | `INTEGER PK CHECK (id = 1)` | Não | Garante existência de uma única fonte de verdade de perfil. |
| `display_name` | `TEXT` | Sim | Nome opcional do usuário. |
| `biological_sex` | `TEXT` | Sim | `'MALE' \| 'FEMALE' \| 'UNSPECIFIED'`. |
| `weight_g` | `INTEGER` | Sim | Peso canônico em gramas (`75500` = 75,5 kg). |
| `weight_original_val` | `REAL` | Sim | Valor exato digitado pelo usuário (`RN-002`). |
| `weight_original_unit` | `TEXT` | Sim | `'kg' \| 'lb'`. |
| `birth_year` | `INTEGER` | Sim | Ano de nascimento (ou data `birth_date TEXT`) para cálculo etário. |
| `activity_level` | `TEXT` | Não | `'SEDENTARY' \| 'LIGHT' \| 'MODERATE' \| 'VERY_ACTIVE'` (default `'LIGHT'`). |
| `wake_time_min` | `INTEGER` | Não | Minutos desde `00:00` (`0..1439`, default `420` = `07:00`). |
| `sleep_time_min` | `INTEGER` | Não | Minutos desde `00:00` (`0..1439`, default `1380` = `23:00`). |
| `day_rollover_mode` | `TEXT` | Não | `'AUTO_SLEEP' \| 'MIDNIGHT'` (`RN-014`). |
| `updated_at` | `TEXT` | Não | Timestamp ISO UTC da última atualização. |

### 3.2. `app_settings` (Singleton: `id = 1`)
Centraliza preferências globais compartilhadas (evitando dezenas de linhas soltas sem tipagem):
- **Idioma e Unidades:** `locale_mode` (`'SYSTEM' | 'pt-BR' | 'en-US' | 'es-ES'`), `weight_unit` (`'kg' | 'lb'`), `volume_unit` (`'ml' | 'L' | 'fl_oz'`), `first_day_of_week` (`0 | 1`).
- **Aparência:** `theme_mode` (`'SYSTEM' | 'LIGHT' | 'DARK'`), `palette_id`, `custom_primary_hex`, `custom_accent_hex`, `custom_hydration_hex`, `timer_prep_hex`, `timer_work_hex`, `timer_rest_hex`, `timer_transition_hex`, `timer_done_hex`.
- **Padrões Globais de Treino e Áudio:** `default_prep_ms` (`10000`), `default_rest_ms` (`15000`), `sound_pack_id`, `alert_volume` (`0.0..1.0`), `vibration_enabled` (`0|1`), `keep_awake_enabled` (`0|1`), `countdown_seconds` (`0|3|5|10`), `block_end_behavior` (`'AUTO' | 'MANUAL_CONFIRM'`), `music_coexistence_mode` (`'DUCK' | 'MIX' | 'VIBRATE_ONLY'`).
- **Orientação por Voz (TTS):** `tts_enabled` (`0|1`), `tts_voice_identifier`, `tts_language_override`, `tts_speech_rate` (`0.5..1.5`), `tts_warn_marks_json` (`"[30,10]"`), `tts_countdown_spoken` (`0|1`), `tts_events_mask_json`.
- **Preferências de Lembretes e Integração:** `reminders_enabled` (`0|1`), `reminders_paused_until` (`TEXT` nullable), `reminder_strategy` (`'ADAPTIVE' | 'FIXED_INTERVAL' | 'CUSTOM_TIMES'`), `reminder_interval_min` (`90`), `reminder_custom_times_json`, `reminder_active_days_mask` (`127` bitmask Dom-Sáb), `quiet_hours_json`, `stop_when_goal_met` (`1`), `reminder_sound_id`, `reminder_custom_message`, `workout_hydration_mode` (`'SUPPRESS_WORK' | 'ALLOW_ALL'`), `post_workout_bonus_mode` (`'ASK' | 'AUTO' | 'OFF'`), `sweat_rate_ml_per_hour` (`600`), `beverage_types_enabled` (`0|1`), `onboarding_completed` (`0|1`), `last_backup_at` (`TEXT`).

### 3.3. `workouts`, `workout_blocks` e `workout_block_exercises`
- **`workouts`**:
  - `id` (`TEXT PK`), `name` (`TEXT NOT NULL`), `category` (`TEXT NOT NULL`), `notes` (`TEXT`), `is_favorite` (`INTEGER NOT NULL DEFAULT 0`), `is_template` (`INTEGER NOT NULL DEFAULT 0`), `sort_order` (`INTEGER NOT NULL`), `cached_total_duration_ms` (`INTEGER NOT NULL`), `overrides_json` (`TEXT` — JSON tipado contendo apenas as propriedades de cor/som/voz/comportamento sobrescritas pelo treino; `NULL` = herda global), `created_at` (`TEXT`), `updated_at` (`TEXT`), `deleted_at` (`TEXT` nullable — *soft-delete* quando há histórico!).
- **`workout_blocks`**:
  - `id` (`TEXT PK`), `workout_id` (`TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE`), `sort_order` (`INTEGER NOT NULL`), `name` (`TEXT NOT NULL`), `block_mode` (`'CONTINUOUS' | 'INTERVAL' | 'CIRCUIT'`), `prep_duration_ms` (`INTEGER NOT NULL DEFAULT 0`), `work_duration_ms` (`INTEGER NOT NULL`), `rest_duration_ms` (`INTEGER NOT NULL DEFAULT 0`), `sets_count` (`INTEGER NOT NULL DEFAULT 1`), `cycles_count` (`INTEGER NOT NULL DEFAULT 1`), `cycle_rest_duration_ms` (`INTEGER NOT NULL DEFAULT 0`), `block_rest_duration_ms` (`INTEGER NOT NULL DEFAULT 0`), `overrides_json` (`TEXT` nullable).
- **`workout_block_exercises`** *(usada quando `block_mode = 'CIRCUIT'` para nomear/ajustar cada série do ciclo)*:
  - `id` (`TEXT PK`), `block_id` (`TEXT NOT NULL REFERENCES workout_blocks(id) ON DELETE CASCADE`), `set_order` (`INTEGER NOT NULL`), `exercise_name` (`TEXT NOT NULL`), `custom_work_duration_ms` (`INTEGER` nullable).

### 3.4. `workout_sessions` (Histórico Imutável de Execuções)
| Coluna | Tipo SQLite | Descrição |
|---|---|---|
| `id` | `TEXT PK` | Identificador único da sessão executada. |
| `workout_id` | `TEXT NULL REFERENCES workouts(id) ON DELETE SET NULL` | Referência opcional ao treino de origem (`NULL` para *Quick Timers*). |
| `is_quick_timer` | `INTEGER NOT NULL` | `1` se executado via Temporizador Rápido avulso, `0` se treino cadastrado. |
| `quick_timer_mode` | `TEXT NULL` | `'INTERVAL' \| 'TABATA' \| 'EMOM' \| 'AMRAP' \| 'STOPWATCH'`. |
| `workout_name_snapshot` | `TEXT NOT NULL` | Congela o nome do treino na época da execução (`RN-021`). |
| `category_snapshot` | `TEXT NOT NULL` | Congela a modalidade na época da execução. |
| `structure_snapshot_json` | `TEXT NOT NULL` | Snapshot compacto dos blocos executados (preserva detalhes mesmo se o treino for editado depois). |
| `logical_date` | `TEXT NOT NULL` | Data lógica `YYYY-MM-DD` da sessão (`RN-014`). |
| `started_at` | `TEXT NOT NULL` | Timestamp ISO UTC de início. |
| `ended_at` | `TEXT NOT NULL` | Timestamp ISO UTC de encerramento. |
| `timezone_offset_min` | `INTEGER NOT NULL` | Fuso local no momento do registro. |
| `planned_duration_ms` | `INTEGER NOT NULL` | Duração total originalmente planejada (`0` no cronômetro progressivo livre). |
| `effective_active_ms` | `INTEGER NOT NULL` | Tempo efetivo em atividade (excluindo tempo pausado e etapas puladas). |
| `total_paused_ms` | `INTEGER NOT NULL` | Tempo total em pausa durante a sessão. |
| `completed_blocks` / `total_blocks` | `INTEGER NOT NULL` | Contagem de blocos cumpridos vs. planejados. |
| `completed_sets` / `total_sets` | `INTEGER NOT NULL` | Contagem de séries cumpridas vs. planejadas. |
| `status` | `TEXT NOT NULL` | `'COMPLETED' \| 'PARTIAL' \| 'ABORTED'`. |
| `counted_for_goal` | `INTEGER NOT NULL` | `1` se cumpriu o critério de meta vigente na data (`RN-023`). |

### 3.5. `hydration_containers` e `hydration_logs`
- **`hydration_containers`**:
  - `id` (`TEXT PK`), `name` (`TEXT NOT NULL`), `icon_key` (`TEXT NOT NULL`), `color_hex` (`TEXT NOT NULL`), `capacity_ml` (`INTEGER NOT NULL`), `original_value` (`REAL NOT NULL`), `original_unit` (`TEXT NOT NULL`), `default_beverage_type` (`TEXT NOT NULL DEFAULT 'WATER'`), `hydration_factor` (`REAL NOT NULL DEFAULT 1.0`), `is_workout_default` (`INTEGER NOT NULL DEFAULT 0`), `sort_order` (`INTEGER NOT NULL`), `archived_at` (`TEXT` nullable).
- **`hydration_logs`**:
  - `id` (`TEXT PK`), `logical_date` (`TEXT NOT NULL`), `logged_at` (`TEXT NOT NULL`), `timezone_offset_min` (`INTEGER NOT NULL`), `container_id` (`TEXT NULL REFERENCES hydration_containers(id) ON DELETE SET NULL`), `container_name_snapshot` (`TEXT`), `workout_session_id` (`TEXT NULL REFERENCES workout_sessions(id) ON DELETE SET NULL`), `beverage_type` (`TEXT NOT NULL DEFAULT 'WATER'`), `volume_ml` (`INTEGER NOT NULL`), `hydration_factor` (`REAL NOT NULL DEFAULT 1.0`), `effective_ml` (`INTEGER NOT NULL`), `original_value` (`REAL NOT NULL`), `original_unit` (`TEXT NOT NULL`), `source` (`'APP_QUICK' | 'APP_CUSTOM' | 'RETROACTIVE' | 'NOTIFICATION_ACTION' | 'IN_WORKOUT'`).

### 3.6. `hydration_goals`, `workout_goals`, `scheduled_rest_days` e `daily_summaries`
- **`hydration_goals`** *(Histórico versionado de metas — `RN-020`)*:
  - `id` (`TEXT PK`), `effective_from_date` (`TEXT NOT NULL UNIQUE` — `YYYY-MM-DD`), `base_goal_ml` (`INTEGER NOT NULL`), `goal_mode` (`'CALCULATED' | 'MANUAL'`), `original_value` (`REAL NOT NULL`), `original_unit` (`TEXT NOT NULL`), `created_at` (`TEXT NOT NULL`).
- **`workout_goals`** *(Histórico versionado de metas de exercício)*:
  - `id` (`TEXT PK`), `effective_from_date` (`TEXT NOT NULL UNIQUE`), `goal_type` (`'WEEKLY_SESSIONS' | 'DAILY_SESSIONS' | 'WEEKLY_MINUTES' | 'DAILY_MINUTES' | 'SPECIFIC_DAYS'`), `target_value` (`INTEGER NOT NULL`), `planned_days_mask` (`INTEGER` nullable), `completion_criteria` (`'STRICT_100' | 'PCT_80' | 'MIN_MINUTES'`), `min_valid_minutes` (`INTEGER NOT NULL DEFAULT 15`), `rest_days_mask` (`INTEGER NOT NULL DEFAULT 0`), `created_at` (`TEXT NOT NULL`).
- **`daily_summaries`** *(Projeção diária materializada por transação para leitura `O(1)` no Calendário)*:
  - `logical_date` (`TEXT PK` — `YYYY-MM-DD`), `hydration_base_goal_ml` (`INTEGER NOT NULL`), `hydration_workout_bonus_ml` (`INTEGER NOT NULL DEFAULT 0`), `hydration_consumed_ml` (`INTEGER NOT NULL DEFAULT 0`), `hydration_goal_met` (`INTEGER NOT NULL DEFAULT 0`), `workout_sessions_count` (`INTEGER NOT NULL DEFAULT 0`), `workout_valid_sessions_count` (`INTEGER NOT NULL DEFAULT 0`), `workout_active_ms` (`INTEGER NOT NULL DEFAULT 0`), `workout_goal_snapshot_json` (`TEXT NOT NULL`), `workout_day_status` (`'NONE' | 'PARTIAL' | 'MET' | 'REST_DAY'`), `is_manual_rest_day` (`INTEGER NOT NULL DEFAULT 0`), `updated_at` (`TEXT NOT NULL`).

> **Por que `daily_summaries` não viola a regra contra redundância indevida?** Porque em bancos orientados a calendário, congelar o *snapshot* da meta vigente do dia (`hydration_base_goal_ml`, `hydration_workout_bonus_ml`) na linha do dia **é a própria garantia estrutural de imutabilidade histórica (`RN-020`)**, além de permitir carregar 12 meses inteiros do calendário lendo apenas 365 linhas minúsculas em `< 2 ms`, sempre mantida sincronizada na mesma transação SQLite de escrita dos logs!

---

## 4. Índices Obrigatórios de Performance

```sql
CREATE INDEX idx_workouts_active_order ON workouts (deleted_at, is_favorite DESC, sort_order ASC);
CREATE INDEX idx_workout_blocks_workout_order ON workout_blocks (workout_id, sort_order ASC);
CREATE INDEX idx_workout_sessions_logical_date ON workout_sessions (logical_date DESC, started_at DESC);
CREATE INDEX idx_workout_sessions_workout_id ON workout_sessions (workout_id, started_at DESC);
CREATE INDEX idx_hydration_logs_logical_date ON hydration_logs (logical_date DESC, logged_at DESC);
CREATE INDEX idx_hydration_logs_session ON hydration_logs (workout_session_id) WHERE workout_session_id IS NOT NULL;
CREATE INDEX idx_hydration_goals_effective ON hydration_goals (effective_from_date DESC);
CREATE INDEX idx_workout_goals_effective ON workout_goals (effective_from_date DESC);
```

---

## 5. Efeitos de Alterações sobre Dados Existentes (Matriz de Integridade)

| Ação do Usuário | Impacto em Dados Passados (`< Hoje`) | Impacto no Dia Atual (`Hoje`) e Futuro |
|---|---|---|
| **Alterar meta diária de água** | **Zero impacto.** Dias passados preservam seu `hydration_base_goal_ml` e status `hydration_goal_met`. | Faz *upsert* em `hydration_goals` para `Hoje`, recalcula `%` de hoje e reconcilia lembretes restantes do dia. |
| **Alterar unidade de medida (`ml` -> `fl oz`, `kg` -> `lb`)** | **Zero mutação no banco.** Apenas a formatação de exibição converte os valores canônicos dinamicamente. | Novos registros salvam a nova unidade como `original_unit`. |
| **Editar blocos/tempos de um treino salvo** | **Zero impacto.** Sessões já executadas preservam `planned_duration_ms` e `structure_snapshot_json` originais. | Próxima execução compila a nova árvore de blocos. |
| **Excluir um treino com sessões antigas** | Seta `workouts.deleted_at`; sessões históricas continuam exibindo `workout_name_snapshot` normalmente. | O treino desaparece da lista ativa e dos favoritos. |
| **Excluir um recipiente personalizado** | Seta `archived_at` (ou `ON DELETE SET NULL` mantendo `container_name_snapshot` nos logs antigos). | Remove dos atalhos rápidos e reatualiza os botões da categoria de notificação. |
| **Inserir/excluir água retroativa em data passada `D`** | Recalcula `daily_summaries` de `D` (usando a meta que estava vigente em `D`!) e atualiza *streaks* em transação. | Não dispara nem cancela notificações do dia atual. |
