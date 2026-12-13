# 04 — Requisitos Não Funcionais

Este documento especifica os **Requisitos Não Funcionais (`RNF-001` a `RNF-016`)** do **Pingo**, estabelecendo métricas objetivas e verificáveis de engenharia, além das diferenças arquiteturais obrigatórias entre **Android** e **iOS**.

---

## Catálogo de Requisitos Não Funcionais

### RNF-001 — Operação 100% Offline e Política Zero-Network
- **Título:** Funcionamento integral sem conexão com a internet e ausência absoluta de tráfego externo.
- **Descrição:** O aplicativo deve operar com 100% de suas funcionalidades em modo avião permanente, desde a primeira abertura após a instalação. Nenhuma requisição HTTP, HTTPS, WebSocket, DNS lookup de API ou download dinâmico de fontes/assets/vozes externas deve ser realizada pelo código da aplicação ou por suas dependências.
- **Justificativa:** Premissa obrigatória de produto, privacidade e confiabilidade em ambientes sem sinal (academias subterrâneas, trilhas, viagens).
- **Prioridade:** Must Have.
- **Critérios de Aceitação:** `CA-040`, `CA-041`.
- **Restrições Técnicas:** Fontes tipográficas, ícones SVG, sons `.wav`/`.mp3`, arquivos de tradução JSON e migrações SQL devem ser empacotados estaticamente no binário (*bundle asset*). No Android, a permissão `android.permission.INTERNET` deve ser removida da build de produção (`release`) via `blockedPermissions` no `app.json` (mantida apenas na variante `development` para conexão local ao Metro Bundler).

### RNF-002 — Desempenho de Interface e Tempo de Inicialização
- **Título:** Inicialização rápida (*Cold Start*) e fluidez constante de 60/120 FPS.
- **Descrição:**
  - *Cold Start* até a Tela Inicial interativa (`TTI`): `<= 1.500 ms` em dispositivos intermediários de referência (ex.: Snapdragon 7 Gen 1 / Apple A14 ou superior).
  - Resposta a toques de registro de água e controles de timer: `< 50 ms` de feedback visual/háptico e `< 16 ms` por frame nas animações (`60 FPS` ou `120 FPS` ProMotion, executadas na UI Thread via Reanimated).
  - Consultas SQLite de tela inicial e calendário mensal: `< 15 ms` mesmo com 5 anos de histórico acumulado (~20.000 registros de água e ~2.000 sessões de treino).
- **Justificativa:** Lentidão destrói a percepção de qualidade em utilitários de uso frequente.
- **Prioridade:** Must Have.
- **Critérios de Aceitação:** `CA-023`, `CA-053`.

### RNF-003 — Eficiência Energética e Consumo de Bateria
- **Título:** Minimizar consumo energético durante treinos longos e zerar consumo em repouso.
- **Descrição:**
  - Com o aplicativo fechado/em repouso entre lembretes de hidratação: `0%` de processamento contínuo em segundo plano (uso exclusivo de agendamentos nativos do SO).
  - Durante sessão ativa de treino de 60 minutos em primeiro plano (modo escuro em tela OLED + TTS): consumo estimado `< 5% a 8%` de bateria; com tela bloqueada e áudio em background: `< 3%` por hora.
- **Justificativa:** Reclamação frequente em apps de timer concorrentes como *Seconds* durante treinos longos.
- **Prioridade:** Must Have.
- **Critérios de Aceitação:** `CA-012`.
- **Restrições Técnicas:** Proibido manter `useLiveQuery` ou timers de UI rodando em abas desmontadas/ocultas; a sessão de áudio em background só permanece ativa enquanto houver um treino efetivamente no estado `RUNNING`, sendo encerrada imediatamente em `PAUSED` (após timeout curto) ou `FINISHED`.

### RNF-004 — Consumo e Estabilidade de Memória RAM
- **Título:** Uso contido de memória e ausência de *memory leaks* em sessões prolongadas.
- **Descrição:** O consumo total de RAM residente (*RSS*) não deve ultrapassar `160 MB` em operação normal e deve permanecer estável (variação líquida `< 10 MB` após *garbage collection*) ao longo de uma sessão ininterrupta de treino de `120 minutos` com centenas de efeitos sonoros e avisos de voz.
- **Justificativa:** Evita que o *Low Memory Killer* (LMK) do Android ou o *Jetsam* do iOS encerre o aplicativo durante um treino longo em segundo plano.
- **Prioridade:** Must Have.
- **Critérios de Aceitação:** `CA-012`.
- **Restrições Técnicas:** Instâncias de áudio dos beeps (`expo-audio`) devem ser pré-carregadas em pool reutilizável (singleton do motor de som) em vez de recriadas a cada segundo sem liberação nativa.

### RNF-005 — Precisão Determinística dos Temporizadores
- **Título:** Cálculo temporal imune a atrasos da thread JavaScript, bloqueio de tela e alterações de relógio.
- **Descrição:** O desvio acumulado do temporizador de treino deve ser `< ±100 ms` por hora de execução. O motor não pode acumular ticks incrementais (`remaining -= 1000`); deve calcular o tempo decorrido a partir de carimbos de tempo monotônicos/reconciliados.
- **Justificativa:** Em protocolos como Tabata (`20s` esforço / `10s` descanso), um atraso de 2–3 segundos compromete completamente o estímulo fisiológico.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-006`.
- **Critérios de Aceitação:** `CA-008`, `CA-043`.
- **Restrições Técnicas:** Em primeiro plano/mesma execução do processo, usa relógio monotônico (`performance.now()`) ancorado ao início da fase para ser imune a ajustes manuais ou NTP do relógio de parede (`Date.now()`); para persistência entre reinícios do processo, grava `Date.now()` + duração já decorrida e aplica detecção de salto anômalo de relógio (`CC-007`).

### RNF-006 — Confiabilidade das Notificações Locais e Limites de Plataforma
- **Título:** Operar de forma resiliente dentro dos limites estritos de agendamento local do iOS e Android.
- **Descrição:** O motor de notificações deve nunca ultrapassar **64 notificações locais pendentes simultâneas** (limite rígido do iOS), dividindo o orçamento de forma determinística (`máx. 48` para janela deslizante de hidratação + `16` reservados para transições/alertas de sessão de treino ativa). No Android, deve configurar canais (`NotificationChannel`) dedicados com importância adequada e tratar graciosamente a ausência ou revogação de permissão de alarmes exatos.
- **Justificativa:** Previne falha silenciosa de notificações no iOS após 3–5 dias e rejeição na Google Play Store por uso indevido de `USE_EXACT_ALARM`.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-016`.
- **Critérios de Aceitação:** `CA-028`, `CA-042`.

### RNF-007 — Privacidade Total *by Design* e Ausência de Telemetria
- **Título:** Zero coleta de dados, zero anúncios, zero analytics de terceiros.
- **Descrição:** Nenhum dado pessoal, biométrico ou comportamental sai do dispositivo do usuário, exceto quando o próprio usuário aciona explicitamente uma exportação/backup local. É terminantemente proibida a inclusão de SDKs como Firebase Analytics, Crashlytics, Sentry remoto, Amplitude, Facebook SDK, AdMob ou Expo Insights/Updates remotos não desativados.
- **Justificativa:** Premissa obrigatória do projeto e diferencial competitivo de confiança junto ao usuário.
- **Prioridade:** Must Have.
- **Critérios de Aceitação:** `CA-040`.

### RNF-008 — Segurança dos Dados Locais e Integridade de Backups
- **Título:** Isolamento em sandbox nativo e validação estrita de arquivos importados.
- **Descrição:** O banco SQLite deve residir no diretório privado da aplicação no sandbox do iOS/Android, inacessível a outros aplicativos em aparelhos não modificados. Qualquer arquivo externo recebido via importação de backup ou preset de treino é tratado como **entrada não confiável**: tem limite máximo de tamanho (`<= 25 MB`), parsing seguro JSON, validação estrutural completa por schema `Zod`, verificação de checksum `SHA-256` e execução de escrita exclusivamente via *prepared statements* parametrizados (prevenção total contra SQL Injection e corrupção).
- **Justificativa:** Impede que um backup adulterado ou corrompido destrua os dados existentes ou cause crash permanente na inicialização.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-027`.
- **Critérios de Aceitação:** `CA-051`.

### RNF-009 — Acessibilidade Inclusiva (WCAG 2.2 Nível AA)
- **Título:** Contraste validado, leitores de tela, alvos de toque amplos e independência de cor exclusiva.
- **Descrição:**
  - Contraste mínimo `>= 4.5:1` para textos normais e `>= 3.0:1` para elementos gráficos e textos grandes (`>= 18pt` bold / `>= 24pt`), inclusive quando o usuário escolhe cores personalizadas (`RN-025`).
  - Rótulos semânticos (`accessibilityLabel`, `accessibilityRole`, `accessibilityState`, `accessibilityHint`) traduzidos nos 3 idiomas em todos os botões icônicos, células do calendário e controles do timer (VoiceOver no iOS e TalkBack no Android).
  - Alvo mínimo de toque de `48 × 48 dp` (Android) / `44 × 44 pt` (iOS) em todos os controles interativos, e `>= 64 × 64 pt` nos controles primários durante a execução do treino.
  - Nenhum estado (fases do timer ou células do calendário) pode ser comunicado **apenas** por cor: sempre combinar cor + ícone/forma + texto/legenda.
  - Suporte a escalonamento tipográfico do sistema (*Dynamic Type* / *Font Scale*) até `1.35x` nos layouts densos sem truncamento destrutivo de informações críticas.
- **Justificativa:** Garante usabilidade real para pessoas com baixa visão, daltonismo ou em movimento intenso durante o exercício.
- **Prioridade:** Must Have.
- **Critérios de Aceitação:** `CA-011`, `CA-038`, `CA-054`.

### RNF-010 — Responsividade, Ergonomia com Uma Mão e *Safe Areas*
- **Título:** Adaptação fluida de telas compactas a grandes formatos respeitando *Safe Areas* e alcance do polegar.
- **Descrição:** A interface deve adaptar-se sem cortes ou sobreposições desde telas pequenas (`360 × 640 dp` / iPhone SE) até telas grandes (`430 × 932 pt` / Pro Max, dobráveis fechados/abertos e orientação paisagem opcional no Player de Treino), respeitando *notch*, *Dynamic Island*, barras de gesto inferiores e cantos arredondados via `react-native-safe-area-context`. Ações recorrentes (registrar água, iniciar/pausar treino, navegação principal) devem posicionar-se no terço inferior da tela (*Thumb Zone*).
- **Justificativa:** Permite operar o app segurando uma garrafa d'água ou equipamento de treino na outra mão.
- **Prioridade:** Must Have.
- **Critérios de Aceitação:** `CA-053`.

### RNF-011 — Compatibilidade Multiplataforma Honesta (Android & iOS)
- **Título:** Suporte pleno a Android 10+ (API 29+) e iOS 16.0+ respeitando políticas nativas de cada SO.
- **Descrição:** O aplicativo deve utilizar React Native com New Architecture habilitada no Expo SDK atual, mantendo paridade funcional entre Android e iOS e tratando explicitamente divergências de SO sem prometer comportamentos impossíveis (detalhados na matriz da seção 2 abaixo e no doc `15`).
- **Justificativa:** Evita bugs específicos de plataforma e reprovações na App Store Review e Google Play Review.
- **Prioridade:** Must Have.
- **Critérios de Aceitação:** `CA-012`, `CA-042`.

### RNF-012 — Integridade Transacional ACID e Persistência Determinística
- **Título:** Armazenamento relacional íntegro com WAL, chaves estrangeiras e unidades canônicas inteiras.
- **Descrição:** O SQLite local deve operar sempre com `PRAGMA foreign_keys = ON` e `PRAGMA journal_mode = WAL`. Operações que alteram múltiplas tabelas (ex.: salvar treino com N blocos, finalizar sessão + atualizar meta do dia, restaurar backup, excluir registro + atualizar resumo) devem executar dentro de transações atômicas (`BEGIN IMMEDIATE ... COMMIT` / `ROLLBACK`).
- **Justificativa:** Elimina estados órfãos, condições de corrida e inconsistências entre histórico e estatísticas.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-001`, `RN-002`, `RN-028`.
- **Critérios de Aceitação:** `CA-050`, `CA-051`.

### RNF-013 — Recuperação de Falhas (*Crash & Kill Resilience*)
- **Título:** Preservar dados confirmados e recuperar sessões de treino interrompidas abruptamente.
- **Descrição:** Cada mudança de estado relevante de uma sessão de treino ativa (início, pausa, retomada, pulo de etapa, ajuste `+10s/-10s`) grava imediatamente um *checkpoint* leve (< 1 KB) em armazenamento síncrono local. Se o app encerrar inesperadamente ou o aparelho desligar por falta de bateria, na próxima abertura o sistema detecta o *checkpoint* órfão e permite retomar (se ainda dentro da janela temporal da sessão) ou registrar o tempo efetivamente cumprido até a interrupção.
- **Justificativa:** Impede frustração de perder um treino de 50 minutos aos 48 minutos por bateria descarregada.
- **Prioridade:** Must Have.
- **Critérios de Aceitação:** `CA-041`.

### RNF-014 — Manutenibilidade e Governança Arquitetural (FSD)
- **Título:** Cumprimento estrito das fronteiras de camadas do Feature-Sliced Design e tipagem estrita TypeScript.
- **Descrição:** Todo código deve compilar com `strict: true`, `noUncheckedIndexedAccess: true` e zero uso de `any` implícito/explícito injustificado. As regras de importação unidirecional entre camadas do FSD (`app -> pages -> widgets -> features -> entities -> shared`) e proibição de importação cruzada direta entre *slices* da mesma camada devem ser validadas automaticamente por linter (`eslint-plugin-boundaries` / Steiger).
- **Justificativa:** Permite evolução escalável e implementação paralela ou sequencial por diferentes desenvolvedores/agentes sem acoplamento espaguete.
- **Prioridade:** Must Have.

### RNF-015 — Testabilidade Automatizada
- **Título:** Arquitetura desacoplada de UI com alta cobertura automatizada nos motores de domínio.
- **Descrição:** Toda lógica crítica (compilador de blocos de treino, motor temporal de timestamps, calculadora científica de água, agendador de janelas de lembretes, cálculo de *streaks* e conversores de unidades) deve ser escrita como funções/classes puras em TypeScript com injeção de relógio (`ClockPort`), atingindo **cobertura de testes unitários `>= 85%`** nessas camadas, complementada por testes de integração SQLite e fluxos E2E.
- **Justificativa:** Permite validar instantaneamente anos de histórico, viradas de meia-noite e mudanças de fuso sem depender apenas de testes manuais demorados.
- **Prioridade:** Must Have.

### RNF-016 — Evolução Segura de Esquema e Atualizações sem Perda de Dados
- **Título:** Migrações de banco de dados versionadas, idempotentes e testadas em upgrades de versão.
- **Descrição:** Toda alteração futura no banco SQLite deve ser aplicada via migrações SQL incrementais numeradas embutidas no app (`drizzle-kit` + migrator local), com backup automático local do arquivo `.db` antes de rodar uma migração de versão maior, garantindo zero perda de dados ao atualizar o aplicativo pela loja.
- **Justificativa:** Sem nuvem, os dados locais no aparelho são insubstituíveis durante updates do app.
- **Prioridade:** Must Have.
- **Critérios de Aceitação:** `CA-050`.

---

## Matriz Resumo de Diferenças Críticas entre Android e iOS

| Capacidade | Comportamento e Restrições no **iOS** | Comportamento e Restrições no **Android** | Estratégia Adotada no **Pingo** |
|---|---|---|---|
| **Limite de Notificações Locais** | Limite rígido do sistema de **64 notificações agendadas pendentes** por app. | Sem limite rígido baixo (tipicamente 500 por app), mas sujeito a *Doze Mode*. | Orçamento fixo unificado: máx. `48` slots para hidratação (janela deslizante) + `16` slots para treino ativo. |
| **Precisão de Horário de Notificação** | Pontual no horário agendado (`calendar` / `date` trigger), exceto se silenciado por *Focus Modes*. | A partir do Android 12, alarmes exatos dependem de acesso concedido pelo usuário; sem acesso, o sistema pode atrasar os avisos, especialmente em *Doze Mode*. | Usa `SCHEDULE_EXACT_ALARM` (opcional) e bloqueia `USE_EXACT_ALARM`. Sem acesso, a biblioteca agenda notificações aproximadas. O relógio do timer e os avisos de áudio de treino em primeiro plano não dependem dessa permissão. |
| **Execução de Timer e Voz com Tela Bloqueada** | Suspende JS em segundos a menos que `UIBackgroundModes: ["audio"]` esteja ativo com sessão de áudio rodando. | Suspende JS agressivamente em fabricantes OEM (Samsung/Xiaomi/Motorola) sem sessão de mídia ativa / Foreground Service. | Sessão de áudio de background ativa durante treinos em estado `RUNNING` + reconciliação por timestamps + notificações agendadas de backup. |
| **Vozes TTS Offline** | Vozes compactas padrão do sistema iOS já vêm instaladas offline para idiomas principais; chave física *Silent* silencia som se `playsInSilentMode` não for ativado. | Depende do motor TTS do aparelho (Google Speech Services / Samsung TTS) ter o pacote offline do idioma baixado. | Configura `playsInSilentMode: true` no treino, verifica vozes locais disponíveis e faz fallback automático para efeitos sonoros locais se TTS falhar. |
| **Modo Não Perturbe / Foco** | Bloqueia banners e sons de notificações comuns a menos que o usuário coloque o app na lista de exceções do *Focus*. | Respeita o filtro de *Não Perturbe* dos canais de notificação (`NotificationChannel`). | Canais separados no Android (`Treino Ativo` vs. `Lembretes de Hidratação`) para o usuário controlar prioridades independentemente no SO. |
