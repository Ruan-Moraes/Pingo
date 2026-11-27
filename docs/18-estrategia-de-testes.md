# 18 — Estratégia de Testes e Validação da Qualidade

Este documento define a pirâmide de testes automatizados e o protocolo de validação em dispositivos físicos Android e iOS, garantindo rastreabilidade direta com as Regras de Negócio (`RN-*`), Cenários Críticos (`CC-*`) e Critérios de Aceitação (`CA-*`).

---

## 1. Pirâmide de Testes Automatizados

```mermaid
flowchart TD
    E2E["Camada 4: Testes E2E Mobile (Maestro YAML em Dev Build)\nFluxos críticos ponta a ponta + Persistência pós-restart"]
    COMP["Camada 3: Testes de Componentes e Telas (Jest + React Native Testing Library)\nAcessibilidade, estados vazios, formulários, i18n e interações 1-toque"]
    INT["Camada 2: Testes de Integração de Repositórios e Transações SQLite\nMigrações Drizzle, integridade FK, snapshots históricos e backup/restore"]
    UNIT["Camada 1: Testes Unitários de Motores Puros (Jest — >= 85% cobertura)\nTimelineCompiler, TimerEngine, HydrationCalculator, ReminderScheduler, Streaks, Units"]
    UNIT --> INT --> COMP --> E2E
```

---

## 2. Escopo Detalhado por Camada de Teste

### 2.1. Camada 1 — Testes Unitários Determinísticos (Sem dependência de UI/Nativo)
Executam em `< 3 segundos` usando relógio injetável (`FakeClockPort`):
1. **`TimelineCompiler.test.ts` (`RN-004`, `RN-005`):**
   - Compilação de bloco contínuo único, bloco Tabata `20s/10s × 8`, treino composto de 3 blocos distintos (60 min), supressão do descanso inútil após a última série do treino e herança em cascata `Bloco ?? Treino ?? Global` (`RN-007`).
2. **`WorkoutTimerEngine.test.ts` (`RN-006`, `RN-008`, `CC-007`):**
   - Simulação de avanço de 60 minutos com pausas intercaladas, `Skip Next`, `Skip Previous` (`< 3s` vs `> 3s`), ajustes `+30s` e `-10s` (incluindo encerramento imediato quando restante `< 10s`) e imunidade a salto de `Date.now()` usando relógio monotônico.
3. **`HydrationCalculator.test.ts` (`RN-009`, `RN-010`, `RN-011`):**
   - Matriz parametrizada cobrindo combinações de sexo, faixas etárias (`12–30`, `31–54`, `55–65`, `66+`), pesos extremos (`20 kg`, `75 kg`, `180 kg` verificando *clamp* seguro `1.200–4.500 ml`), desconto alimentar de 20% e bônus pós-treino ACSM por duração efetiva.
4. **`UnitConverter.test.ts` (`RN-001`, `RN-002`):**
   - Testes de *round-trip* (`8 fl oz -> ml -> fl oz === 8`, `75.5 kg -> lb -> kg === 75.5`) provando zero deriva numérica.
5. **`LogicalDateAndReminderScheduler.test.ts` (`RN-014` a `RN-018`):**
   - Rotinas diurnas (`07:00–23:00`) e rotinas cruzando meia-noite (`08:00–01:30` e `20:00–06:00`), respeito a *Quiet Hours*, dias da semana (bitmask), parada ao bater 100%, supressão durante janela de treino e **prova invariante de que a fila gerada nunca excede 48 slots de hidratação (`<= 64` totais)**.
6. **`StreakAndGoalEngine.test.ts` (`RN-020`, `RN-022`, `RN-023`):**
   - Cálculo de *current streak* e *best streak* com dias de descanso programado (*Rest Days*), metas semanais vs. diárias e preservação de metas históricas quando a meta muda no meio do mês.
7. **`BackupValidator.test.ts` (`RN-027`, `CC-022`):**
   - Rejeição determinística de JSON malformado, `sha256` inválido, versão futura incompatível e tipos fora do schema `Zod`.

### 2.2. Camada 2 — Testes de Integração SQLite + Drizzle
Utilizando instância SQLite em memória/arquivo temporário real com `PRAGMA foreign_keys = ON`:
- Execução sequencial de todas as migrações SQL desde a versão `0000` até a atual (`CA-050`).
- Verificação de *soft-delete* de treino preservando `workout_sessions` históricas (`CA-002`).
- Verificação de transação atômica ao inserir/excluir `hydration_log` atualizando `daily_summaries` simultaneamente (`CA-048`).
- Restauração atômica de backup completo e *rollback* completo quando forçado erro na última linha da importação (`CA-050`, `CA-051`).
- Teste de volume (*Stress Seed*): inserção de **20.000 registros de água e 2.000 sessões de treino (5 anos)** verificando que as queries da Home, Calendário mensal e Estatísticas respondem em `< 15 ms` (`RNF-002`).

### 2.3. Camada 3 — Testes de Componentes, Acessibilidade e i18n (RNTL)
- Verificação estática automatizada de dicionários: script/teste unitário que garante paridade de **100% das chaves JSON** entre `pt-BR.json`, `en-US.json` e `es-ES.json` (`CA-036`).
- Verificação de contraste WCAG (`RN-025`) sobre todas as paletas predefinidas (Claro e Escuro) e sobre entradas extremas (`#FFFFFF`, `#000000`, `#FFFF00`) no seletor de cor customizada (`CA-038`).
- Renderização da Home, Player de Treino e Calendário validando `accessibilityLabel` e `accessibilityRole` em todos os controles icônicos (`RNF-009`).

### 2.4. Camada 4 — Testes End-to-End (`Maestro`)
Suíte de fluxos YAML executáveis em simulador/emulador com *Development Build*:
1. `01-onboarding-and-quick-water.yaml`: conclui onboarding, registra copo de `250 ml` em 1 toque na Home, testa botão *Desfazer*, registra novamente, reinicia o app e valida persistência (`CA-023`, `CA-034`).
2. `02-compound-workout-and-hydration.yaml`: cria treino com 2 blocos curtos (`5s work / 5s rest`), inicia execução, registra água na fase de descanso, conclui treino, aceita ajuste de água no resumo e verifica presença no Calendário Unificado (`CA-005`, `CA-031`, `CA-054`).
3. `03-settings-i18n-units-backup.yaml`: troca idioma para `English` e unidade para `fl oz`, exporta backup local, aciona *Factory Reset* confirmado, importa o backup salvo e verifica restauração completa (`CA-036`, `CA-037`, `CA-040`, `CA-052`).

---

## 3. Protocolo Obrigatório de Validação em Dispositivos Físicos (Android & iOS)

Certos comportamentos de hardware e sistema operacional **não podem** ser confiavelmente validados apenas em simuladores e exigem checklist de homologação em aparelho físico Android e iPhone real em **Modo Avião**:

| ID Teste Físico | Procedimento no Aparelho Real | Critério de Aprovação |
|---|---|---|
| **PHY-01 (Modo Avião Puro)** | Ativar Modo Avião + desligar Wi-Fi; instalar e usar todas as funções por 1 sessão completa. | Zero erros, zero alertas de rede, TTS e backup funcionando (`CA-040`). |
| **PHY-02 (Música Externa + Ducking)** | Abrir Spotify/Apple Music tocando música offline em fone Bluetooth; iniciar treino Tabata com TTS + beeps. | Música reduz suavemente na fala e **volta a 100% imediatamente** após cada aviso, sem *permanent ducking* (`CA-016`). |
| **PHY-03 (Tela Bloqueada 15 min)** | Iniciar treino de 15 min, bloquear a tela no botão físico e guardar no bolso. | Avisos de voz/som tocam nos tempos certos; ao desbloquear aos 12 min, cronômetro mostra exatamente `03:00` restantes (`CA-012`). |
| **PHY-04 (Ação Rápida na Notificação)** | Fechar o app; aguardar disparo de lembrete de água; tocar em `+250 ml` direto na notificação da tela bloqueada. | Notificação fecha sem abrir UI; ao abrir o app depois, os `+250 ml` estão contabilizados no dia (`CA-030`). |
| **PHY-05 (Chave Silenciosa iOS & DND)** | No iPhone, virar chave física *Silent* para ligado durante um treino ativo. | Voz/beeps do treino continuam audíveis enquanto `playsInSilentMode` estiver habilitado pelo usuário; vibração háptica responde (`CA-014`). |
| **PHY-06 (Legibilidade a 2,5 metros)** | Apoiar o celular no chão a 2,5 m de distância sob iluminação ambiente forte durante o Player de Treino. | Fase atual (cor + ícone) e tempo restante da etapa perfeitamente legíveis em pé (`CA-011`). |
