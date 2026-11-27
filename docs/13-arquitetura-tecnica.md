# 13 — Arquitetura Técnica e Decisões de Stack

Este documento define a arquitetura de software **Feature-Sliced Design (FSD)** adaptada ao ecossistema **React Native + Expo Router**, compara e justifica cada biblioteca da stack tecnológica e delimita o que opera em **Expo Go** versus **Development Build**.

---

## 1. Feature-Sliced Design (FSD) Integrado ao Expo Router

### 1.1. Resolução do Conflito Estrutural (`app/` do Expo Router vs. Camada `app` do FSD)
No **Expo Router**, todo arquivo dentro do diretório de rotas `app/` é automaticamente tratado como uma rota navegável pelo Metro Bundler. Se colocássemos `providers/`, `styles/` ou inicializadores do banco dentro da pasta de rotas `app/`, o Expo Router tentaria criar rotas inválidas para esses módulos.

**Solução Arquitetural Adotada (Padrão Oficial FSD v2.1 para File-Based Routers):**
- O diretório **`/app` na raiz do repositório** atua exclusivamente como **adaptador fino de roteamento (*Thin Routing Adapter*)** do Expo Router (lê parâmetros de URL/rota, define `_layout.tsx` de stacks/tabs e renderiza a *Page* correspondente).
- Todo o código da aplicação reside em **`/src`** organizado rigorosamente nas **6 camadas canônicas do FSD**:

```text
HydroTempo/
├── app/                                  # [Expo Router] Apenas arquivos de rota finos (sem regra de negócio)
│   ├── _layout.tsx                       # Delega para @/app/providers/AppRootProvider
│   ├── onboarding.tsx                    # Renderiza <OnboardingPage />
│   ├── (tabs)/
│   │   ├── _layout.tsx                   # Renderiza BottomTabs configuradas
│   │   ├── index.tsx                     # Renderiza <TodayOverviewPage />
│   │   ├── workouts.tsx                  # Renderiza <WorkoutsPage />
│   │   ├── hydration.tsx                 # Renderiza <HydrationPage />
│   │   ├── history.tsx                   # Renderiza <HistoryPage />
│   │   └── settings.tsx                  # Renderiza <SettingsHubPage />
│   ├── workouts/
│   │   ├── editor.tsx                    # Renderiza <WorkoutEditorPage />
│   │   ├── player.tsx                    # Renderiza <WorkoutPlayerPage />
│   │   ├── [id].tsx                      # Renderiza <WorkoutDetailPage />
│   │   └── summary/[sessionId].tsx       # Renderiza <WorkoutSummaryPage />
│   ├── hydration/
│   │   ├── containers.tsx                # Renderiza <ContainersManagePage />
│   │   └── reminders.tsx                 # Renderiza <HydrationRemindersPage />
│   └── settings/
│       ├── profile.tsx
│       ├── appearance.tsx
│       ├── language-units.tsx
│       ├── audio-notifications.tsx
│       ├── goals.tsx
│       └── data.tsx
│
├── src/
│   ├── app/                              # [Camada 1 FSD: App] Inicialização global, Providers, DB Boot, Listeners
│   │   ├── providers/                    # ThemeProvider, I18nProvider, DatabaseProvider
│   │   ├── bootstrap/                    # Reconciliação inicial de lembretes, recuperação de checkpoint
│   │   └── navigation/                   # Configurações visuais de TabBar e Headers
│   │
│   ├── pages/                            # [Camada 2 FSD: Pages] Telas completas compostas por Widgets e Features
│   │   ├── today-overview/
│   │   ├── workouts-list/
│   │   ├── workout-editor/
│   │   ├── workout-player/
│   │   ├── workout-summary/
│   │   ├── hydration-dashboard/
│   │   ├── history-analytics/
│   │   ├── onboarding/
│   │   └── settings-*/
│   │
│   ├── widgets/                          # [Camada 3 FSD: Widgets] Blocos autônomos de UI compostos
│   │   ├── daily-hydration-card/         # Anel de água + barra rápida de recipientes
│   │   ├── active-timer-display/         # Visor gigante + barra de fases + prévia da próxima etapa
│   │   ├── unified-calendar/             # Calendário mensal de arco duplo + legenda
│   │   ├── stats-overview-panel/         # Gráficos e cards comparativos por período
│   │   └── workout-block-list/           # Lista ordenável de blocos no editor
│   │
│   ├── features/                         # [Camada 4 FSD: Features] Ações de valor do usuário e orquestração
│   │   ├── run-workout-session/          # Motor de execução temporal, áudio, TTS e checkpoint
│   │   ├── manage-workout/               # Criar, editar, duplicar, favoritar, reordenar treino
│   │   ├── quick-timer/                  # Configuração e lançamento de timers avulsos
│   │   ├── log-water/                    # Registro 1-toque, undo, retroativo e ação intra-treino
│   │   ├── calculate-hydration-goal/     # Calculadora EFSA/NAM + bônus pós-treino ACSM
│   │   ├── schedule-hydration-reminders/ # Janela deslizante <= 48 slots + categorias interativas
│   │   ├── configure-preferences/        # Idioma, unidades, paleta WCAG e perfil
│   │   └── backup-restore-data/          # Exportação/importação JSON/CSV + validação SHA-256
│   │
│   ├── entities/                         # [Camada 5 FSD: Entities] Modelos de domínio, repositórios SQLite e UI base
│   │   ├── user-profile/                 # Perfil pessoal único e rotina de sono/vigília
│   │   ├── workout/                      # Entidades Treino, Bloco, Compilador de Timeline pura
│   │   ├── workout-session/              # Sessão realizada, cálculos planejado vs. efetivo
│   │   ├── hydration-log/                # Registro de consumo, Recipientes personalizados
│   │   ├── goal/                         # Metas versionadas (água/treino), cálculo de streaks e rest days
│   │   └── app-settings/                 # Store de preferências globais e tokens de usuário
│   │
│   └── shared/                           # [Camada 6 FSD: Shared] Infraestrutura agnóstica de negócio
│       ├── db/                           # Conexão expo-sqlite (WAL), cliente Drizzle e migrator
│       ├── ui/                           # Design System atômico (Button, Card, Ring, Sheet, Typography)
│       ├── theme/                        # Tokens semânticos, paletas e calculadora de contraste WCAG
│       ├── i18n/                         # Instância i18next e dicionários pt-BR, en-US, es-ES
│       ├── audio/                        # Wrapper de baixo nível expo-audio + expo-speech + ducking safe
│       ├── notifications/                # Wrapper de baixo nível expo-notifications e orçamento de 64 slots
│       └── lib/                          # Conversores de unidades, ClockPort, datas lógicas, crypto
│
└── drizzle/                              # Migrações SQL versionadas geradas pelo drizzle-kit
```

### 1.2. Regras Estritas de Dependência e Desacoplamento
1. **Lei Unidirecional de Camadas:** `/app (rotas) -> src/app -> pages -> widgets -> features -> entities -> shared`. É proibido uma camada inferior importar de uma superior.
2. **Isolamento Horizontal entre Slices:** `entities/workout` **não pode** importar diretamente de `entities/hydration-log`. A sinergia entre Treino e Hidratação (ex.: registrar água no descanso ou ajustar meta pós-treino) é orquestrada legitimamente nas camadas superiores (`features/run-workout-session`, `widgets` ou `pages`), mantendo os domínios base 100% desacoplados!
3. **Public API (`index.ts`):** cada *slice* expõe exclusivamente sua interface pública em `index.ts`; importações profundas de pastas internas (`internal imports`) de outros slices são bloqueadas via ESLint.
4. **Separação UI × Domínio × Persistência dentro dos Slices:**
   - `ui/`: componentes React Native puros de apresentação.
   - `model/`: regras de negócio puras, stores Zustand e tipos TypeScript (testáveis em Node/Jest em milissegundos sem renderizar UI).
   - `api/` (ou `repository/`): queries parametrizadas Drizzle/SQLite locais.

---

## 2. Comparação e Justificativa Técnica das Bibliotecas

Todas as decisões abaixo foram avaliadas quanto a **operação 100% offline**, **ausência de telemetria**, **compatibilidade com New Architecture do Expo SDK atual** e **desempenho**:

| Categoria | Solução Escolhida | Alternativas Avaliadas | Justificativa Técnica da Escolha |
|---|---|---|---|
| **1. Navegação** | **`expo-router`** (sobre React Navigation nativo) | `@react-navigation/native` manual | Padrão oficial do Expo, tipagem estática de rotas (`typedRoutes`), *deep linking* interno automático (essencial para tocar em uma notificação e abrir a tela certa) e integração limpa como camada fina sobre `src/pages`. |
| **2. Banco de Dados Local** | **`expo-sqlite` + `drizzle-orm`** | WatermelonDB, Realm, SQLite puro sem ORM | `expo-sqlite` moderno usa JSI síncrono/assíncrono ultrarrápido sem bridge antiga; `drizzle-orm` adiciona tipagem TypeScript 100% segura com zero overhead pesado em runtime e gera migrações SQL auditáveis (`drizzle-kit`). Realm foi preterido (descontinuação do Atlas Device Sync / binário pesado). |
| **3. Gerenciamento de Estado** | **`zustand`** | Redux Toolkit, Jotai, Context API puro | Leve (`~1 KB`), seletores atômicos que evitam re-renders desnecessários durante ticks do temporizador, funciona perfeitamente fora da árvore React (ex.: dentro de listeners de notificações em background e máquina de áudio). |
| **4. Persistência Rápida de Configurações / Checkpoint** | **`react-native-mmkv`** (ou `expo-sqlite/kv-store`) | `AsyncStorage` | Leitura/escrita síncrona em C++ via JSI (`~30x` mais rápido que `AsyncStorage`). Permite aplicar tema e idioma no frame `0` do boot sem *flash* de tema errado e gravar checkpoints síncronos do timer ativo. |
| **5. Notificações Locais** | **`expo-notifications`** | `@notifee/react-native` | Mantido oficialmente pelo time do Expo, suporta agendamentos locais (`DATE`, `TIME_INTERVAL`, `DAILY`, `WEEKLY`), canais Android e categorias interativas com botões em background (`opensAppToForeground: false`) sem licenças proprietárias nem conflitos de Config Plugin. |
| **6. Reprodução de Áudio** | **`expo-audio`** | `expo-av` (legado), `react-native-track-player` | `expo-audio` é a API moderna oficial do Expo que substitui o legado `expo-av`, suportando `setAudioModeAsync` (`duckOthers`, `mixWithOthers`, `playsInSilentMode`) e `enableBackgroundPlayback` leve sem o peso excessivo de um player de streaming musical. |
| **7. Síntese de Voz Offline** | **`expo-speech`** | Motores neurais ONNX embarcados | Consome diretamente os motores nativos `AVSpeechSynthesizer` (iOS) e `TextToSpeech` (Android) com zero aumento no tamanho do APK/IPA, listagem de vozes offline instaladas (`getAvailableVoicesAsync`) e controle de `rate`/`pitch`/`language`. |
| **8. Internacionalização (UI)** | **`i18next` + `react-i18next` + `expo-localization`** | `lingui`, `react-intl` | Padrão consolidado com suporte a TypeScript para validação de chaves em tempo de compilação, pluralização offline instantânea usando JSONs estáticos embutidos e detecção imediata do locale do aparelho via `expo-localization`. |
| **9. Datas e Unidades** | **API nativa `Intl` (Hermes) + utilitários puros `date-fns` (seletivo)** | `moment.js` (pesado/obsoleto), `dayjs` | O motor Hermes moderno suporta nativamente `Intl.DateTimeFormat` e `Intl.NumberFormat` offline; funções puras pontuais de `date-fns` (*tree-shakeable*) simplificam aritmética de calendário sem mutabilidade perigosa. |
| **10. Gráficos** | **`react-native-gifted-charts` + `react-native-svg`** | `victory-native` (Skia), `react-native-chart-kit` | Nossos gráficos (7 dias, 30 dias, 12 barras anuais) possuem de `7` a `31` pontos por tela — volume onde `react-native-gifted-charts` entrega animações fluidas, *tooltips* acessíveis, linha tracejada de meta e bundle muito menor sem exigir carregar o motor gráfico C++ do Skia inteiro. |
| **11. Calendário** | **Componente próprio customizado em `widgets/unified-calendar` com `react-native-svg`** | `react-native-calendars` (Wix) | Bibliotecas prontas como `react-native-calendars` são rígidas e lentas para renderizar células com **anéis duplos divididos (Treino + Água)** e tokens dinâmicos de tema. Uma grade mensal própria tem ~150 linhas de código, zero dependências externas, 60 FPS e controle total de acessibilidade WCAG! |
| **12. Formulários** | **`react-hook-form`** | `formik`, estado controlado manual | Performance excelente sem re-renderizar o formulário inteiro de edição de blocos de treino a cada dígito alterado, integração nativa com Zod via `@hookform/resolvers`. |
| **13. Validação de Dados** | **`zod`** | `yup`, `valibot` | Inferência automática de tipos TypeScript (`z.infer`) servindo simultaneamente para validar formulários de UI **e** blindar a importação de arquivos JSON de backup/presets offline (`RN-027`). |
| **14. Animações e Gestos** | **`react-native-reanimated` + `react-native-gesture-handler`** | `Animated` legado | Execução na UI Thread a 60/120 FPS para preenchimento de anéis, transições de cor do timer, *drag-and-drop* de blocos/recipientes e gesto de destravamento do *Touch Lock*. |
| **15. Ícones** | **`lucide-react-native`** | `@expo/vector-icons` | Traço geométrico consistente e moderno (`strokeWidth` ajustável), *tree-shaking* por ícone SVG local e cobertura completa de ícones de fitness, recipientes, áudio e navegação. |
| **16. Tarefas em Segundo Plano e Tela Ativa** | **`expo-keep-awake` + `expo-background-task`** | `expo-background-fetch` (depreciado) | `expo-keep-awake` impede apagamento de tela no treino; `expo-background-task` usa `BGTaskScheduler` (iOS) / `WorkManager` (Android) como reforço oportunista para renovar a janela deslizante de 48 notificações caso o usuário fique dias sem abrir o app. |
| **17. Exportação, Importação e Hash** | **`expo-file-system` + `expo-sharing` + `expo-document-picker` + `expo-crypto`** | `react-native-fs` | Módulos oficiais Expo compatíveis com Config Plugins modernos para leitura/gravação segura no sandbox, cálculo nativo de checksum `SHA-256` (`expo-crypto`) e *Share Sheet* / seletor de documentos 100% offline. |
| **18. Testes Automatizados** | **`jest` + `jest-expo` + `@testing-library/react-native` + `Maestro` (E2E)** | Detox | `Jest` + `RNTL` cobrem motores puros e componentes rapidamente; `Maestro` é declarativo em YAML, estável em Android e iOS para testar fluxos completos em Development Builds reais sem fragilidade de compilação nativa. |

---

## 3. Matriz de Execução: Expo Go vs. Development Build vs. Código Nativo

Para total transparência no fluxo de desenvolvimento, a tabela abaixo identifica o que roda diretamente no **Expo Go** e o que exige **Expo Development Build (`npx expo run:android` / `npx expo run:ios`)**:

| Funcionalidade | Funciona no **Expo Go**? | Exige **Development Build**? | Precisa escrever Swift/Kotlin manual? |
|---|---|---|---|
| UI, Temas, Navegação, Animações, Calendário e Gráficos | **Sim (100%)** | Não | Não |
| Banco SQLite (`expo-sqlite` + Drizzle), i18n, Exportação/Importação JSON/CSV | **Sim (100%)** | Não | Não |
| Temporizador em primeiro plano + TTS (`expo-speech`) + Beeps + Keep Awake | **Sim (100%)** | Não | Não |
| Persistência ultrarrápida `react-native-mmkv` | Não (usa JSI nativo próprio; fallback em dev caso use Expo Go) | **Sim** | **Não** (Config Plugin automático) |
| Áudio/Voz contínuos em **segundo plano / tela bloqueada** (`enableBackgroundPlayback`) | Limitado pelo manifesto fixo do Expo Go | **Sim (Obrigatório)** | **Não** (Configurado via `app.json` plugin `expo-audio`) |
| Botões interativos de notificação com app encerrado (*killed state*) e canais customizados Android | Parcial / Instável no Expo Go Android | **Sim (Obrigatório)** | **Não** (Configurado via `expo-notifications` plugin) |
| Remoção da permissão `INTERNET` na build final Android (`blockedPermissions`) | Não aplicável | **Sim (Build Release/Dev)** | **Não** (Configurado via `app.json`) |
| *Evolução Futura Opcional (Pós-v1.0):* Live Activities na Dynamic Island do iOS | Não | Sim | Sim (Widget Extension em SwiftUI) |

> **Conclusão Arquitetural:** **100% do escopo da v1.0 é atendido por Managed Workflow com Expo Development Builds (CNG — Continuous Native Generation / Prebuild)**, sem necessidade de manter código nativo imperativo manual em Swift ou Kotlin para as funcionalidades obrigatórias!
