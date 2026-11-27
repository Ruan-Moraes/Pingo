# 03 — Requisitos Funcionais

Este documento cataloga todos os **Requisitos Funcionais (`RF-*`)** do **HydroTempo**, padronizados conforme a seção 14.1 e classificados segundo a metodologia **MoSCoW** (`Must Have`, `Should Have`, `Could Have`, `Won't Have nesta versão`) e sua **origem** (`Solicitado`, `Referência`, `Melhoria Proposta`, `Opcional` e/ou `Validação Técnica`).

---

## 1. Módulo de Treinos e Temporizadores (`RF-TRN`)

### RF-TRN-001 — CRUD Completo de Treinos Personalizados
- **Título:** Criar, editar, renomear, duplicar e excluir treinos personalizados.
- **Descrição:** O sistema deve permitir ao usuário cadastrar múltiplos treinos personalizados contendo nome, modalidade/categoria opcional (HIIT, Tabata, Calistenia, Musculação, Corrida, Pular Corda, Alongamento, Funcional, Outros), notas opcionais e lista ordenada de blocos. Deve suportar edição, renomeação rápida, duplicação integral (incluindo blocos filhos) e exclusão lógica segura.
- **Justificativa:** Base essencial do gerenciamento de rotinas físicas recorrentes sem depender de recriação manual a cada sessão.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-004`, `RN-005`, `RN-021`.
- **Dependências:** `RNF-012` (Persistência SQLite).
- **Critérios de Aceitação:** `CA-001`, `CA-002`.
- **Restrições Técnicas:** Exclusão de treino com sessões históricas registradas realiza *soft-delete* (`archived_at`) preservando integridade referencial do histórico.

### RF-TRN-002 — Favoritos, Reordenação Manual e Filtros de Treinos
- **Título:** Favoritar, reordenar manualmente e filtrar treinos por modalidade ou busca textual.
- **Descrição:** O usuário deve poder marcar/desmarcar qualquer treino como favorito, arrastar e soltar (*drag-and-drop*) para definir a ordem personalizada de exibição, e filtrar a lista por favoritos, modalidade esportiva ou busca local instantânea pelo nome.
- **Justificativa:** Reduz o tempo de localização e início de treinos frequentes em usuários com dezenas de rotinas salvas.
- **Origem:** Solicitado explicitamente + Melhoria Proposta (filtro por modalidade).
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-004`.
- **Dependências:** `RF-TRN-001`.
- **Critérios de Aceitação:** `CA-003`.
- **Restrições Técnicas:** Reordenação persiste índice inteiro (`sort_order`) em transação local no SQLite, mantendo fluidez de 60 FPS via `react-native-reanimated` / `react-native-gesture-handler`.

### RF-TRN-003 — Temporizador Rápido Independente (*Quick Timer*)
- **Título:** Executar temporizadores avulsos sem vínculo obrigatório com um treino salvo.
- **Descrição:** O sistema deve oferecer um modo de início rápido onde o usuário configura em segundos um temporizador avulso nos formatos **Intervalado Simples** (Preparo / Trabalho / Descanso / Séries), **Tabata Clássico** (20s/10s × 8), **EMOM** (*Every Minute on the Minute*), **AMRAP** (*As Many Rounds/Reps As Possible* — regressivo contínuo) ou **Cronômetro Livre** (progressivo), podendo iniciá-lo imediatamente e, opcionalmente, salvá-lo como treino ao final.
- **Justificativa:** Atende sessões espontâneas em que o usuário quer apenas treinar em 2 toques (padrão consagrado pelo *SmartWOD*).
- **Origem:** Solicitado explicitamente + Identificado em app de referência (*SmartWOD*).
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-005`, `RN-006`, `RN-008`.
- **Dependências:** `RF-TRN-007`.
- **Critérios de Aceitação:** `CA-004`.
- **Restrições Técnicas:** Sessões avulsas concluídas ou parciais também são gravadas no histórico de sessões com flag `is_quick_timer = 1` e snapshot da configuração utilizada.

### RF-TRN-004 — Treinos Compostos por Múltiplos Blocos Sequenciais
- **Título:** Compor um treino com múltiplos blocos/subtreinos executados em sequência.
- **Descrição:** Um treino deve suportar `1..N` blocos ordenados sequencialmente (ex.: Bloco 1: Pular Corda 30 min; Bloco 2: Calistenia 15 min; Bloco 3: Alongamento 15 min), permitindo adicionar, remover, duplicar e reordenar blocos dentro do treino, bem como configurar intervalo de transição entre blocos.
- **Justificativa:** Viabiliza sessões reais completas (aquecimento + parte principal + cárdio + volta à calma) em uma única execução contínua.
- **Origem:** Solicitado explicitamente + Identificado em app de referência (*Seconds*).
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-005`, `RN-006`.
- **Dependências:** `RF-TRN-001`.
- **Critérios de Aceitação:** `CA-005`.
- **Restrições Técnicas:** O compilador de linha do tempo (*Timeline Compiler*) achata (*flattens*) a árvore `Treino -> Blocos -> Ciclos -> Séries` em um vetor imutável de etapas indexadas ao iniciar a sessão para lookup `O(1)`.

### RF-TRN-005 — Configuração Granular de Bloco, Séries e Ciclos
- **Título:** Configurar parâmetros temporais, repetições, sons, voz e cores por bloco.
- **Descrição:** Cada bloco deve permitir definir: nome, modo (intervalado por séries/ciclos ou duração contínua), tempo de preparação inicial do bloco, lista ou padrão de exercícios/séries (tempo de trabalho, tempo de descanso intra-série, quantidade de séries), quantidade de ciclos (repetições do conjunto de séries), intervalo de descanso entre ciclos/séries, intervalo de transição após o bloco, e sobrescritas (*overrides*) opcionais de sons, orientação por voz e cores das etapas.
- **Justificativa:** Equilibra simplicidade para blocos uniformes (ex.: 30 min contínuos de corda) e expressividade para circuitos HIIT/calistenia.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-001`, `RN-005`, `RN-007`.
- **Dependências:** `RF-TRN-004`, `RF-TRN-011`.
- **Critérios de Aceitação:** `CA-005`, `CA-006`.
- **Restrições Técnicas:** Valores não sobrescritos no bloco (`NULL`) herdam deterministicamente da configuração do Treino e, na ausência desta, da Configuração Global.

### RF-TRN-006 — Biblioteca Inicial de Templates Offline
- **Título:** Disponibilizar templates prontos e editáveis para principais modalidades.
- **Descrição:** No primeiro uso (e via opção de restauração), o sistema disponibiliza localmente templates prontos nos 3 idiomas (ex.: *Tabata Clássico 4m*, *HIIT Corpo Inteiro 20m*, *Treino Completo 60m: Corda + Calistenia + Alongamento*, *EMOM 15m*, *Mobilidade & Alongamento 15m*), que o usuário pode iniciar diretamente, editar ou duplicar.
- **Justificativa:** Elimina o problema da "tela vazia" no primeiro acesso e demonstra imediatamente o poder dos treinos compostos.
- **Origem:** Melhoria Proposta + Identificado em apps de referência.
- **Prioridade:** Should Have.
- **Regras de Negócio:** `RN-005`.
- **Dependências:** `RF-TRN-004`, `RF-CFG-003`.
- **Critérios de Aceitação:** `CA-007`.
- **Restrições Técnicas:** Seeds inseridos localmente na migração inicial do SQLite usando chaves de tradução resolvidas ou textos no idioma selecionado no onboarding.

### RF-TRN-007 — Motor de Execução Determinístico e Controles de Transporte
- **Título:** Controlar a execução do treino (iniciar, pausar, retomar, reiniciar, encerrar, avançar e voltar etapa).
- **Descrição:** Durante a sessão, o usuário deve dispor de controles responsivos para Iniciar, Pausar, Retomar, Reiniciar a etapa atual ou o treino inteiro, Encerrar antecipadamente (com opção de salvar progresso parcial ou descartar), Avançar para a próxima etapa (`Skip Next`) e Retornar à etapa anterior (`Skip Previous`).
- **Justificativa:** Oferece domínio total sobre imprevistos durante o exercício sem corromper a contagem real do treino.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-006`, `RN-008`.
- **Dependências:** `RNF-005`.
- **Critérios de Aceitação:** `CA-008`, `CA-009`.
- **Restrições Técnicas:** Baseado estritamente em `started_at_epoch_ms`, `accumulated_paused_ms` e reconciliação por timestamp, nunca acumulação incremental de `setInterval`.

### RF-TRN-008 — Ajuste Dinâmico de Tempo em Execução (`+Time / -Time`)
- **Título:** Adicionar ou reduzir segundos da etapa atual com o treino em andamento ou pausado.
- **Descrição:** Na tela de execução, botões rápidos configuráveis (padrão `-10s`, `+10s`, `+30s`) permitem estender ou encurtar imediatamente a etapa atual sem interromper o fluxo da sessão, recalculando instantaneamente o tempo restante da etapa e do treino total.
- **Justificativa:** Permite adaptar o descanso ou o esforço à fadiga real do dia em tempo real.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-006`, `RN-008`.
- **Dependências:** `RF-TRN-007`, `RF-TRN-010`.
- **Critérios de Aceitação:** `CA-010`.
- **Restrições Técnicas:** Se reduzir o tempo além do restante atual (ex.: restam `6s` e o usuário toca `-10s`), a etapa encerra imediatamente com transição limpa para a próxima etapa e reagendamento imediato dos triggers locais em segundo plano.

### RF-TRN-009 — Interface Visual de Execução de Alto Contraste
- **Título:** Exibir estado atual, cronômetros, progresso, séries/ciclos e próxima etapa com distinção cromática e icônica.
- **Descrição:** O player de treino deve exibir em tipografia tabular (`tabular-nums`) de alta legibilidade: tempo restante da etapa atual, tempo restante do treino completo, barra/anel de progresso da etapa e da sessão geral, nome e ícone da fase atual (`PREPARAÇÃO`, `TRABALHO`, `DESCANSO`, `TRANSIÇÃO DE BLOCO`, `CONCLUÍDO`), contadores de série atual/total, ciclo atual/total, bloco atual/total e prévia clara da **próxima etapa**.
- **Justificativa:** Permite leitura imediata a 2–3 metros de distância, inclusive por pessoas daltônicas (cor + rótulo + ícone).
- **Origem:** Solicitado explicitamente + Identificado em apps de referência (*SmartWOD*, *Interval Timer*).
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-007`, `RN-025`.
- **Dependências:** `RF-CFG-005`, `RNF-009`.
- **Critérios de Aceitação:** `CA-011`.
- **Restrições Técnicas:** Renderização da contagem regressiva isolada em componente folha para evitar re-render da árvore da página a cada frame/tick de `100ms`.

### RF-TRN-010 — Execução em Segundo Plano, Tela Bloqueada e Recuperação de Falhas
- **Título:** Manter precisão temporal e alertas em segundo plano, tela bloqueada, chamadas e encerramento inesperado.
- **Descrição:** O temporizador deve continuar contabilizando o tempo com exatidão quando o app vai para segundo plano, a tela é bloqueada, o usuário alterna de app ou recebe uma chamada telefônica. Caso o processo seja morto pelo SO ou a bateria acabe, o estado persistido da sessão ativa (`active_workout_checkpoint`) permite retomar ou consolidar a sessão exatamente do ponto calculado ao reabrir o app.
- **Justificativa:** Cenário mais crítico em dispositivos móveis reais durante sessões longas (30–90 min).
- **Origem:** Solicitado explicitamente + Dependente de validação técnica (detalhada no doc `15`).
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-006`, `RN-008`.
- **Dependências:** `RNF-005`, `RNF-013`.
- **Critérios de Aceitação:** `CA-012`, `CA-013`, `CA-041`.
- **Restrições Técnicas:** Requer **Development Build** (não Expo Go completo) para reprodução de áudio em background (`UIBackgroundModes: audio` no iOS / Foreground Service ou sessão de mídia + notificações agendadas de transição no Android). Ver `15-analise-de-viabilidade.md`.

### RF-TRN-011 — Personalização Hierárquica de Treinos (Global -> Treino -> Bloco)
- **Título:** Personalizar cores de fases, tempos padrão, alertas, vibração, tela ativa e comportamento de fim de bloco/treino.
- **Descrição:** Permitir configurar globalmente (como padrão) e sobrescrever por treino/bloco: cores de preparação, trabalho, descanso, transição e conclusão; tempos padrão de preparação e descanso; sons de início, mudança de etapa e término; vibração; orientação por voz; manutenção de tela acesa (`keep-awake`); contagem regressiva visual/sonora (`3-2-1`); e comportamento ao concluir um bloco (avanço automático vs. aguardar confirmação manual) e ao concluir o treino.
- **Justificativa:** Garante máxima flexibilidade sem obrigar o usuário a reconfigurar dezenas de campos a cada novo treino.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-007`, `RN-025`.
- **Dependências:** `RF-CFG-005`, `RF-CFG-007`.
- **Critérios de Aceitação:** `CA-014`.
- **Restrições Técnicas:** Controle de volume programático aplica-se ao ganho relativo dos players de áudio internos (`0.0` a `1.0` no `expo-audio`), respeitando o volume mestre de mídia do hardware do SO.

### RF-TRN-012 — Orientação por Voz Offline (TTS) e Fallback Local
- **Título:** Emitir instruções faladas configuráveis durante o treino sem uso de internet.
- **Descrição:** O sistema deve sintetizar localmente anúncios de voz ("Prepare-se", "Inicie: Pular corda", "Metade do tempo", "Faltam 30 segundos", "Faltam 10 segundos", "5, 4, 3, 2, 1", "Hora de descansar", "Próximo bloco: Calistenia", "Treino concluído"), permitindo configurar ativação, idioma, voz offline instalada no aparelho, velocidade da fala (`0.5x` a `1.5x`), múltiplos marcos de antecedência (ex.: `30s`, `10s`, `5s`), eventos habilitados e contagem regressiva falada. Caso nenhuma voz TTS offline esteja instalada no dispositivo, o sistema aciona automaticamente pacotes locais de *cues* sonoros pré-embarcados e orienta o usuário como baixar a voz offline no SO.
- **Justificativa:** Permite treinar sem olhar para a tela com garantia 100% offline.
- **Origem:** Solicitado explicitamente + Dependente de validação técnica.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-019`.
- **Dependências:** `RF-CFG-003`, `RF-CFG-007`.
- **Critérios de Aceitação:** `CA-015`, `CA-049`.
- **Restrições Técnicas:** `expo-speech` filtra vozes com `networkRequired === false` (Android) / vozes compactas do sistema (iOS). Em segundo plano profundo com tela bloqueada sem sessão de áudio ativa, o SO pode restringir `Speech.speak`; por isso o modo background mantém sessão de áudio ativa silenciosa/baixa quando o usuário habilita *Voz Contínua com Tela Bloqueada* (ver doc `15`).

### RF-TRN-013 — Coexistência com Música Externa (*Audio Ducking* & Mixagem)
- **Título:** Gerenciar comportamento do áudio do treino durante reprodução de músicas em outros apps.
- **Descrição:** O usuário deve poder escolher entre três modos de coexistência com players externos (Spotify, Apple Music, etc.): **Reduzir volume da música temporariamente (*Duck Others* — padrão)**, **Misturar sem reduzir volume (*Mix With Others*)** ou **Apenas Vibração quando houver áudio externo**. Ao finalizar cada aviso falado ou efeito sonoro, o foco de áudio deve ser liberado imediatamente para restaurar o volume normal da música.
- **Justificativa:** Corrige uma das maiores reclamações dos usuários nos aplicativos concorrentes (*permanent ducking* ou pausa abrupta da música).
- **Origem:** Solicitado explicitamente + Melhoria sobre falha recorrente em apps de referência.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-019`.
- **Dependências:** `RF-TRN-012`, `RF-TRN-014`.
- **Critérios de Aceitação:** `CA-016`.
- **Restrições Técnicas:** Exige gerenciamento explícito de `setAudioModeAsync` (`expo-audio`) com restauração garantida em `finally` / `onDone` / `onStopped` / `onError` + *watchdog timeout* local de segurança.

### RF-TRN-014 — Efeitos Sonoros Offline e Feedback Háptico
- **Título:** Reproduzir sinais sonoros embutidos e padrões de vibração por transição de fase.
- **Descrição:** Embarcar efeitos sonoros leves em `.wav`/`.mp3` de baixa latência (apito de academia, gongo de boxe, beep curto de contagem, sino suave para alongamento, fanfarra discreta de conclusão) combinados a padrões distintos de vibração (`expo-haptics` / `Vibration`) para início de trabalho, início de descanso e conclusão.
- **Justificativa:** Funciona em 100% dos aparelhos independentemente de motor TTS e oferece feedback tátil quando o usuário treina no silencioso.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-007`.
- **Dependências:** `RF-CFG-007`.
- **Critérios de Aceitação:** `CA-014`.
- **Restrições Técnicas:** Em iOS, vibração respeita a chave geral de *System Haptics* das configurações do sistema; sons configuram `playsInSilentMode: true` opcionalmente configurável pelo usuário.

### RF-TRN-015 — Bloqueio Contra Toque Acidental (*Touch Lock*) e *Keep Awake*
- **Título:** Manter tela ativa durante o treino e permitir travar controles contra toques acidentais.
- **Descrição:** Manter a tela acesa automaticamente (`expo-keep-awake`) enquanto o treino estiver em execução (configurável) e disponibilizar um botão de cadeado na tela do player que, quando ativado, bloqueia todos os botões de ação até que o usuário mantenha pressionado/deslize o cadeado por `1,5 s`.
- **Justificativa:** Previne interrupções causadas por bloqueio automático de tela ou esbarrões/gotas de suor durante o treino.
- **Origem:** Keep Awake solicitado explicitamente + *Touch Lock* proposto a partir da análise de referência.
- **Prioridade:** Should Have (*Keep Awake* é Must Have; *Touch Lock* é Should Have).
- **Regras de Negócio:** `RN-007`.
- **Dependências:** `RF-TRN-009`.
- **Critérios de Aceitação:** `CA-017`.

### RF-TRN-016 — Registro Automático de Sessão de Treino
- **Título:** Persistir automaticamente métricas planejadas e efetivas ao encerrar ou concluir um treino.
- **Descrição:** Toda execução de treino (concluída integralmente, concluída parcialmente ou interrompida após duração mínima configurável de `>= 30s`) registra no banco local: treino de origem (e snapshot do nome), horários de início e término, duração planejada vs. duração efetiva ativa (descontando pausas), blocos concluídos/totais, séries realizadas/totais e status final (`COMPLETED`, `PARTIAL`, `ABORTED`).
- **Justificativa:** Alimenta metas de treino, calendário unificado, estatísticas e cálculo de reposição hídrica pós-treino.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-008`, `RN-021`, `RN-023`.
- **Dependências:** `RF-HIS-006`, `RF-HID-013`.
- **Critérios de Aceitação:** `CA-018`.

### RF-TRN-017 — Visibilidade de Sessão Ativa na Tela de Bloqueio / Notificação
- **Título:** Exibir notificação local de acompanhamento / transições quando o treino vai para segundo plano.
- **Descrição:** Ao minimizar o app ou bloquear a tela com um treino ativo, exibir notificação prioritária informando a etapa atual/horário previsto de término e disparar notificações locais agendadas para mudanças críticas de fase ou conclusão do treino caso a sessão de áudio em background esteja desativada pelo usuário.
- **Justificativa:** Garante que o usuário saiba o status do treino e receba o alerta de término mesmo sob restrições severas do SO.
- **Origem:** Melhoria Proposta + Solução de Viabilidade Técnica.
- **Prioridade:** Should Have.
- **Regras de Negócio:** `RN-016`.
- **Dependências:** `RF-TRN-010`, `RNF-006`.
- **Critérios de Aceitação:** `CA-012`.
- **Restrições Técnicas:** Reserva até 16 slots do limite de 64 notificações locais do iOS exclusivamente para eventos da sessão de treino ativa; *Live Activities* (iOS Dynamic Island) fica mapeada como extensão nativa opcional em etapa avançada.

### RF-TRN-018 — Compartilhamento Local de Preset de Treino via Arquivo
- **Título:** Exportar e importar um treino individual via arquivo JSON offline.
- **Descrição:** Permitir exportar um treino específico em um arquivo `.hydrotempo-workout.json` pelo menu nativo de compartilhamento local (*AirDrop*, *Quick Share*, arquivos locais) e importar presets compatíveis validados via Zod.
- **Justificativa:** Permite compartilhar treinos entre amigos ou dispositivos próprios sem servidor em nuvem.
- **Origem:** Opcional / Melhoria inspirada no *Seconds*.
- **Prioridade:** Could Have.
- **Regras de Negócio:** `RN-027`.
- **Dependências:** `RF-TRN-001`, `RF-CFG-009`.
- **Critérios de Aceitação:** `CA-019`.

---

## 2. Módulo de Hidratação (`RF-HID`)

### RF-HID-001 — Definição Manual e Edição da Meta Diária de Água
- **Título:** Definir e alterar manualmente a meta diária de consumo de líquidos a qualquer momento.
- **Descrição:** O usuário deve poder definir livremente sua meta diária de hidratação (na unidade de volume ativa: `ml`, `L` ou `US fl oz`), respeitando limites de segurança e validação, com entrada rápida por teclado numérico ou botões incrementais.
- **Justificativa:** Garante autonomia para usuários que já possuem recomendação nutricional/médica específica.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-002`, `RN-010`, `RN-020`.
- **Dependências:** `RF-CFG-004`.
- **Critérios de Aceitação:** `CA-020`.

### RF-HID-002 — Calculadora Científica de Meta Diária de Hidratação
- **Título:** Calcular sugestão fundamentada de meta de líquidos com base no perfil pessoal e diretrizes científicas.
- **Descrição:** Calcular e sugerir uma meta diária de ingestão **de líquidos** (descontando explicitamente ~20% provenientes da alimentação sólida) considerando peso corporal, sexo biológico, faixa etária e nível de atividade física habitual, fundamentada nas referências da **EFSA** e **NAM (IOM)**. Exibir transparência completa da fórmula utilizada, intervalo de referência e aviso claro de que se trata de estimativa informativa configurável, não prescrição médica.
- **Justificativa:** Evita metas arbitrárias ou infladas comuns no mercado e educa o usuário com base científica real.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-009`, `RN-010`, `RN-011`.
- **Dependências:** `RF-CFG-002`.
- **Critérios de Aceitação:** `CA-021`.

### RF-HID-003 — Painel de Acompanhamento Diário de Hidratação
- **Título:** Visualizar volume consumido, volume restante, percentual atingido e eventual excedente do dia.
- **Descrição:** Apresentar de forma clara e animada na aba de Hidratação e no resumo da Home: volume total ingerido no dia lógico atual, meta vigente do dia (incluindo eventual bônus de treino ativo/concluído), volume restante (limitado a `0` quando superado, exibindo indicador positivo de meta concluída + excedente) e percentual de progresso (`0%` a `100%+`).
- **Justificativa:** Oferece feedback visual imediato e motivador sobre o estado de hidratação do dia.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-002`, `RN-012`, `RN-014`.
- **Dependências:** `RF-HID-001`, `RF-HID-004`.
- **Critérios de Aceitação:** `CA-022`, `CA-047`.

### RF-HID-004 — Registro Rápido de Consumo (1 Toque) e *Undo*
- **Título:** Registrar ingestão de água com um único toque em atalhos de recipientes e opção imediata de desfazer.
- **Descrição:** Exibir barra/grade de recipientes favoritos na Tela Inicial e na tela de Hidratação onde **1 toque** registra instantaneamente o volume correspondente no horário atual, dispara feedback háptico suave, atualiza os indicadores e exibe um *toast* discreto por 5 segundos com botão **Desfazer (*Undo*)**, além de botão para informar volume personalizado avulso.
- **Justificativa:** Cumpre o requisito de menor quantidade possível de interações para a ação mais frequente do aplicativo (6–12 vezes ao dia).
- **Origem:** Solicitado explicitamente + Melhoria UX (*Undo* imediato).
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-002`, `RN-013`, `RN-017`.
- **Dependências:** `RF-HID-006`.
- **Critérios de Aceitação:** `CA-023`.

### RF-HID-005 — Edição, Exclusão e Registro Retroativo de Consumo
- **Título:** Editar volume/horário de registros existentes, excluir lançamentos incorretos e registrar consumos retroativos.
- **Descrição:** Permitir visualizar a linha do tempo de registros do dia atual ou de datas passadas, editar o volume ou horário de um registro específico, excluir registros errados e adicionar consumos retroativos em horários anteriores do dia ou em dias passados.
- **Justificativa:** Usuários frequentemente bebem água longe do celular e precisam lançar ou corrigir o consumo depois sem distorcer o histórico.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-013`, `RN-014`, `RN-020`, `RN-022`.
- **Dependências:** `RF-HIS-010`.
- **Critérios de Aceitação:** `CA-024`, `CA-048`.

### RF-HID-006 — Gerenciamento de Recipientes Personalizados
- **Título:** Criar, editar, reordenar e excluir recipientes personalizados de consumo.
- **Descrição:** Permitir gerenciar atalhos de recipientes (com padrões iniciais pré-cadastrados: Copo 200 ml, Copo 250 ml, Garrafa 500 ml, Garrafa 750 ml, Garrafa 1 L — ou equivalentes em `fl oz` caso selecionado no onboarding), configurando para cada recipiente: nome, ícone vetorial (copo, caneca, garrafa esportiva, squeeze, jarra, cantil), capacidade, cor temática e ordem de exibição nos atalhos.
- **Justificativa:** Adapta o registro rápido aos recipientes reais que o usuário possui em casa, no trabalho e na academia.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-002`, `RN-003`.
- **Dependências:** `RF-CFG-004`.
- **Critérios de Aceitação:** `CA-025`.

### RF-HID-007 — Tipos de Bebida com Fator de Hidratação Opcional
- **Título:** Opcionalmente categorizar bebidas além de água pura (chá, café, isotônico, suco, leite).
- **Descrição:** Quando habilitado nas configurações de hidratação (desativado por padrão para manter registro de 1 toque puro), permitir associar um tipo de bebida ao registro ou recipiente com fator de hidratação líquido configurável (ex.: Água 100%, Chá sem açúcar 100%, Isotônico 100%, Café 90%, Leite 100%), registrando tanto o volume bruto quanto o volume equivalente de hidratação.
- **Justificativa:** Funcionalidade muito valorizada no *WaterMinder* e *Hydro Coach*, oferecida como opção não-intrusiva.
- **Origem:** Identificado em apps de referência / Opcional.
- **Prioridade:** Could Have.
- **Regras de Negócio:** `RN-013`.
- **Dependências:** `RF-HID-004`, `RF-HID-006`.
- **Critérios de Aceitação:** `CA-026`.

### RF-HID-008 — Motor de Lembretes Baseado na Rotina de Vigília
- **Título:** Gerar agenda local de lembretes respeitando horários de acordar e dormir (incluindo virada de meia-noite).
- **Descrição:** Agendar notificações locais apenas dentro da janela ativa de vigília do usuário (definida no perfil ou sobrescrita nas preferências de lembretes), suportando rotinas diurnas convencionais (ex.: `07:00` às `23:00`) e rotinas noturnas que atravessam a meia-noite (ex.: `08:00` às `01:30` ou `20:00` às `06:00`).
- **Justificativa:** Evita acordar o usuário durante o sono e suporta trabalhadores noturnos ou pessoas que dormem após `00:00`.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-014`, `RN-015`, `RN-016`.
- **Dependências:** `RF-CFG-002`, `RNF-006`.
- **Critérios de Aceitação:** `CA-027`, `CA-044`.

### RF-HID-009 — Estratégias de Distribuição e Reconciliação de Lembretes
- **Título:** Suportar lembretes por intervalos fixos, horários personalizados ou distribuição automática adaptativa.
- **Descrição:** Permitir selecionar entre três modos de agendamento:
  1. **Distribuição Automática Inteligente (padrão):** distribui os lembretes ao longo da janela de vigília restante com base na meta pendente e recalcula/reagenda os próximos slots sempre que o usuário registra consumo (no app ou via notificação), adiando o próximo lembrete se o usuário acabou de beber água.
  2. **Intervalos Fixos:** ex.: a cada `60`, `90` ou `120` minutos dentro da janela ativa.
  3. **Horários Fixos Personalizados:** lista manual de horários exatos definidos pelo usuário (ex.: `08:30`, `11:00`, `14:30`, `17:00`, `20:00`).
- **Justificativa:** Atende diferentes perfis de rotina respeitando as restrições reais de background do Android e iOS.
- **Origem:** Solicitado explicitamente + Solução de Viabilidade Técnica.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-015`, `RN-016`, `RN-017`.
- **Dependências:** `RF-HID-008`, `RNF-006`.
- **Critérios de Aceitação:** `CA-028`.
- **Restrições Técnicas:** O recálculo adaptativo ocorre deterministicamente em eventos reais (registro de água no app, clique em ação da notificação, abertura do app e *background task* oportunista do SO), sem presumir execução contínua de daemon em segundo plano.

### RF-HID-010 — Personalização Avançada, Silenciamento, Snooze e Pausa Automática de Lembretes
- **Título:** Configurar dias da semana, som, vibração, mensagem, adiamento, horários silenciosos e parada ao atingir 100%.
- **Descrição:** Permitir configurar: ativação/pausa temporária global (ex.: pausar pelo resto do dia), dias da semana ativos, som específico de hidratação, vibração, texto personalizado ou dinâmico da notificação, intervalos de horários silenciosos (*Quiet Hours*, ex.: horário de almoço ou reunião fixa), opção de adiar (*Snooze* `15m`/`30m`) e **cancelamento automático dos lembretes restantes do dia assim que 100% da meta diária vigente for atingida** (com retomada automática no dia seguinte).
- **Justificativa:** Previne fadiga de notificações, principal motivo de desativação de lembretes ou desinstalação em apps de água.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-016`, `RN-017`.
- **Dependências:** `RF-HID-009`, `RF-CFG-007`.
- **Critérios de Aceitação:** `CA-029`.

### RF-HID-011 — Registro de Água Direto pela Notificação (*Interactive Actions*)
- **Título:** Registrar consumo de água ou adiar lembrete diretamente pelos botões de ação da notificação sem abrir a UI.
- **Descrição:** Cada notificação de hidratação deve incluir botões rápidos de ação nativa (configurados dinamicamente com os 2 principais recipientes do usuário + botão de adiar, ex.: `+250 ml`, `+500 ml`, `Adiar 30 min`), processando a gravação no SQLite e a reconciliação dos próximos lembretes do dia em segundo plano (`opensAppToForeground: false`).
- **Justificativa:** Reduz a fricção de registro a literalmente 1 toque na tela bloqueada ou banner do sistema.
- **Origem:** Solicitado para avaliação + Aprovado na análise de viabilidade.
- **Prioridade:** Should Have.
- **Regras de Negócio:** `RN-013`, `RN-017`.
- **Dependências:** `RF-HID-008`, `RNF-006`.
- **Critérios de Aceitação:** `CA-030`.
- **Restrições Técnicas:** Exige **Development Build** para testes confiáveis em Android/iOS quando o app está encerrado (*killed state*). Ver doc `15`.

### RF-HID-012 — Integração Intra-Treino (Registro no Descanso e Proteção no Esforço)
- **Título:** Integrar o consumo de água e o silenciamento de lembretes à sessão de treino em andamento.
- **Descrição:** Quando uma sessão de treino está em execução:
  1. Notificações regulares de lembrete de água são suprimidas/adiadas durante etapas de `PREPARAÇÃO` e `TRABALHO` (configurável: suprimir sempre no treino, permitir apenas no descanso ou manter normal).
  2. Na interface do temporizador, durante fases de `DESCANSO` ou `TRANSIÇÃO DE BLOCO` (e quando pausado), exibe-se um botão compacto de 1 toque (`+ [Recipiente de Treino] ml`) para registrar hidratação instantaneamente sem pausar nem sair do player, vinculando opcionalmente `workout_session_id` ao registro.
- **Justificativa:** Materializa a unificação real entre os dois módulos no momento exato em que o praticante bebe água (no intervalo entre séries).
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-018`.
- **Dependências:** `RF-TRN-009`, `RF-HID-004`, `RF-HID-010`.
- **Critérios de Aceitação:** `CA-031`, `CA-049`.

### RF-HID-013 — Ajuste Científico de Hidratação em Dias de Exercício (ACSM)
- **Título:** Sugerir ou aplicar acréscimo de reposição hídrica proporcional à atividade física realizada no dia.
- **Descrição:** Ao concluir (ou encerrar parcialmente com tempo relevante) uma sessão de treino, calcular um adicional sugerido de reposição hídrica com base na duração efetiva de exercício e taxa configurável inspirada no **ACSM** (padrão conservador configurável: `+150 ml` a cada `15 minutos` de exercício efetivo — equivalente a `600 ml/hora`, ajustável entre `400` e `1000 ml/h` ou desativável). O usuário pode configurar entre **Aplicar automaticamente à meta do dia**, **Perguntar ao finalizar o treino** (padrão) ou **Não ajustar meta**.
- **Justificativa:** Conecta fisiologicamente o volume de treino executado no dia à meta hídrica daquele dia sem alterar a meta basal dos dias sem treino.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Should Have.
- **Regras de Negócio:** `RN-011`, `RN-020`.
- **Dependências:** `RF-TRN-016`, `RF-HID-002`.
- **Critérios de Aceitação:** `CA-032`.

### RF-HID-014 — Lembretes Contextuais Pré e Pós-Treino
- **Título:** Permitir lembretes opcionais de pré-hidratação e lembrete de reidratação pós-treino.
- **Descrição:** Permitir agendar um lembrete opcional de pré-hidratação para horários habituais de treino configurados pelo usuário (ex.: `~300–500 ml` até 1–2h antes, segundo ACSM) e disparar um lembrete opcional de recuperação hídrica `20–30 min` após encerrar um treino caso nenhum consumo tenha sido registrado durante/após a sessão.
- **Justificativa:** Promove início de treino euhidratado e recuperação pós-esforço sem exigir conexão externa.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Could Have.
- **Regras de Negócio:** `RN-011`, `RN-016`.
- **Dependências:** `RF-HID-008`, `RF-TRN-016`.
- **Critérios de Aceitação:** `CA-033`.

---

## 3. Módulo de Configurações, Perfil, UX Inicial e Dados (`RF-CFG`)

### RF-CFG-001 — Onboarding Inicial Curto, Guiado e Pulável
- **Título:** Guiar a configuração inicial essencial em etapas rápidas com opção de pular campos opcionais.
- **Descrição:** Na primeira abertura, apresentar um fluxo de onboarding enxuto (máx. 4 passos rápidos, concluível em `< 45 segundos`): (1) Idioma, Tema e Unidades; (2) Perfil opcional + Cálculo/Definição da Meta de Hidratação; (3) Horário habitual de acordar e dormir; (4) Permissão e ativação de notificações locais. Qualquer etapa não obrigatória pode ser ignorada ("Pular por enquanto") assumindo valores padrão seguros editáveis a qualquer momento em Configurações.
- **Justificativa:** Equilibra personalização desde o primeiro minuto com zero barreira de entrada.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-003`, `RN-010`, `RN-014`.
- **Dependências:** `RF-CFG-002`, `RF-CFG-003`, `RF-CFG-004`, `RF-CFG-005`.
- **Critérios de Aceitação:** `CA-034`.

### RF-CFG-002 — Perfil Pessoal Unificado (Fonte Única de Verdade)
- **Título:** Manter cadastro único de informações pessoais e de rotina compartilhado por todos os módulos.
- **Descrição:** Permitir editar em local único: nome/apelido (opcional), sexo biológico/fisiológico para referência de cálculo (`masculino`, `feminino`, `prefiro não informar`), peso corporal, idade ou ano/data de nascimento, nível de atividade física basal, horário habitual de acordar e horário habitual de dormir.
- **Justificativa:** Evita duplicação ou divergência de dados entre o módulo de treinos e o módulo de hidratação.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-001`, `RN-009`, `RN-014`.
- **Dependências:** `RNF-012`.
- **Critérios de Aceitação:** `CA-035`.

### RF-CFG-003 — Internacionalização Completa Offline (`pt-BR`, `en-US`, `es-ES`)
- **Título:** Suportar Português do Brasil, Inglês e Espanhol em toda a interface, notificações, voz e formatações.
- **Descrição:** Permitir usar o idioma automático do sistema operacional (com fallback seguro para `en-US` ou `pt-BR`) ou fixar manualmente entre **Português (Brasil)**, **English** e **Español**, aplicando imediatamente a troca em toda a UI, mensagens de validação, títulos/corpos de notificações reagendadas, frases de orientação por voz, calendário, datas, horários (`12h`/`24h`) e separadores numéricos regionais.
- **Justificativa:** Garante alcance global e experiência nativa impecável sem strings fixas no código.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-024`.
- **Dependências:** `RF-TRN-012`, `RF-HID-008`.
- **Critérios de Aceitação:** `CA-036`, `CA-045`.

### RF-CFG-004 — Unidades de Medida Independentes e Conversão Não-Destrutiva
- **Título:** Selecionar independentemente unidades de peso (`kg`/`lb`) e volume (`ml`/`L`/`US fl oz`).
- **Descrição:** Permitir alternar a qualquer momento e de forma independente a unidade de peso corporal (`kg` ou `lb`) e a unidade de volume (`ml`, `L` ou `US fl oz`), convertendo instantaneamente todos os valores exibidos na UI, gráficos e atalhos sem alterar ou degradar os valores canônicos persistidos nem corromper registros históricos.
- **Justificativa:** Suporta tanto o sistema métrico quanto o imperial e preferências mistas (ex.: peso em `kg` e água em `L` ou `ml`).
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-001`, `RN-002`, `RN-003`.
- **Dependências:** `RNF-012`.
- **Critérios de Aceitação:** `CA-037`, `CA-045`.

### RF-CFG-005 — Sistema de Temas (Claro, Escuro, Automático) e Tokens Semânticos
- **Título:** Gerenciar tema visual global com tokens semânticos em toda a aplicação.
- **Descrição:** Permitir alternar entre **Tema Claro**, **Tema Escuro** e **Automático (Sistema)** sem reinicializar o aplicativo, governando superfícies, textos, bordas, elevações e estados sem nenhuma cor hexadecimal hardcoded nos componentes visuais.
- **Justificativa:** Essencial para conforto visual diurno/noturno e economia de bateria em telas OLED no modo escuro.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-025`.
- **Dependências:** `RNF-009`.
- **Critérios de Aceitação:** `CA-038`.

### RF-CFG-006 — Paletas Predefinidas, Cores Personalizadas e Validação de Contraste
- **Título:** Personalizar cor principal, cor de destaque, cores das fases do timer e indicadores de hidratação.
- **Descrição:** Oferecer paletas curadas predefinidas (ex.: *Hydro Cobalt*, *Emerald Pulse*, *Sunset HIIT*, *Monochrome High-Contrast*) além de seletor de cores personalizadas HSL/Hex para cor primária, destaque, estados do temporizador (`PREP`, `WORK`, `REST`, `TRANSITION`, `DONE`) e hidratação, calculando automaticamente a cor de texto sobreposta (clara/escura) e validando contraste mínimo WCAG AA (`>= 4.5:1` texto normal / `>= 3:1` dígitos gigantes).
- **Justificativa:** Entrega altíssima personalização visual sem permitir que uma escolha de cor torne o app ilegível.
- **Origem:** Solicitado explicitamente + Melhoria de Acessibilidade.
- **Prioridade:** Should Have (Paletas + Cores do Timer = Must Have; Seletor livre HSL com guardião WCAG = Should Have).
- **Regras de Negócio:** `RN-025`.
- **Dependências:** `RF-CFG-005`, `RNF-009`.
- **Critérios de Aceitação:** `CA-038`.

### RF-CFG-007 — Central Unificada de Sons, Voz e Notificações
- **Título:** Centralizar ajustes, pré-escuta (*preview*) e restauração de áudio, TTS, vibração e horários silenciosos.
- **Descrição:** Disponibilizar tela centralizada para configurar e testar instantaneamente (botão *Ouvir Prévia*) os sons de treino, sons de hidratação, voz TTS (idioma, timbre offline, velocidade), vibração, horários silenciosos globais e restauração dos padrões sonoros.
- **Justificativa:** Evita que o usuário precise iniciar um treino ou esperar uma notificação real para descobrir como um alerta soa.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-019`.
- **Dependências:** `RF-TRN-012`, `RF-TRN-014`, `RF-HID-010`.
- **Critérios de Aceitação:** `CA-039`.

### RF-CFG-008 — Diagnóstico de Permissões, Bateria e Vozes Offline
- **Título:** Exibir status real das permissões do SO e atalhos para ajustes nativos de notificações, alarmes e TTS.
- **Descrição:** Informar claramente na central de configurações o status atual de: Permissão de Notificações, Permissão de Alarmes Exatos (Android 12+), Disponibilidade de Pacote de Voz Offline no idioma atual e alertas sobre Economia de Bateria restritiva, oferecendo botão direto para abrir a tela de configurações do sistema operacional (`Linking.openSettings()`) sem bloquear o uso do app caso negado.
- **Justificativa:** Trata de forma transparente as restrições reais do Android e iOS que afetam apps offline de lembretes e timers.
- **Origem:** Solicitado explicitamente + Melhoria de Confiabilidade Técnica.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-016`, `RN-019`.
- **Dependências:** `RNF-006`, `RNF-011`.
- **Critérios de Aceitação:** `CA-042`, `CA-049`.

### RF-CFG-009 — Backup Completo Local e Restauração Validada
- **Título:** Gerar arquivo de backup completo offline e restaurar dados com validação rigorosa de integridade.
- **Descrição:** Permitir exportar todo o estado do aplicativo (perfil, configurações, treinos, blocos, recipientes, metas e histórico completo) em um arquivo local estruturado `.hydrotempo-backup.json` (contendo `schemaVersion`, `createdAt`, `appVersion` e hash/checksum SHA-256 de integridade) salvo via seletor de arquivos/compartilhamento local do dispositivo, e importar/restaurar backups válidos em transação atômica *all-or-nothing* após confirmação explícita do usuário.
- **Justificativa:** Como não há nuvem, o backup local é vital para troca de aparelho ou proteção contra perda do dispositivo.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-027`, `RN-028`.
- **Dependências:** `RNF-008`, `RNF-012`.
- **Critérios de Aceitação:** `CA-040`, `CA-051`.

### RF-CFG-010 — Exportação Local do Histórico em CSV e JSON
- **Título:** Exportar registros históricos de treinos e hidratação em formatos abertos (`CSV` / `JSON`).
- **Descrição:** Permitir ao usuário exportar localmente planilhas `CSV` (compatíveis com Excel/Numbers/LibreOffice) ou `JSON` filtradas por período e módulo (Treinos, Hidratação ou Consolidado) para análise pessoal offline.
- **Justificativa:** Garante portabilidade e propriedade total dos dados pelo usuário (*Data Ownership*).
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Should Have.
- **Regras de Negócio:** `RN-027`.
- **Dependências:** `RF-HIS-006`, `RF-HIS-007`.
- **Critérios de Aceitação:** `CA-040`.

### RF-CFG-011 — Limpeza Seletiva, Limpeza Total e Restauração de Padrões
- **Título:** Apagar seletivamente históricos, redefinir configurações padrão ou limpar todos os dados com confirmação.
- **Descrição:** Oferecer três ações distintas de manutenção com modais de confirmação de segurança em duas etapas: (1) **Restaurar Configurações Padrão** (mantém treinos e histórico); (2) **Limpeza Seletiva de Histórico** (apaga apenas registros de hidratação e/ou sessões de treino anteriores a um período ou todos, mantendo treinos criados e perfil); (3) **Apagar Todos os Dados (*Factory Reset*)** (limpa SQLite, cancela todas as notificações agendadas e retorna ao estado pós-instalação).
- **Justificativa:** Dá controle granular sobre os dados locais prevenindo perda acidental irreversível.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-028`.
- **Dependências:** `RNF-012`.
- **Critérios de Aceitação:** `CA-052`.

### RF-CFG-012 — Tela Inicial Consolidada ("Hoje" / Visão Geral)
- **Título:** Apresentar painel diário unificado com ações rápidas de 1 toque para hidratação e treino.
- **Descrição:** A aba principal ("Hoje") deve reunir de forma limpa e operável com uma mão: saudação contextual opcional, card/anel de progresso da hidratação do dia + barra de atalhos de 1 toque dos recipientes favoritos, card de progresso da meta de treinos + botão de início imediato do próximo treino sugerido/favorito ou *Quick Timer*, indicador de sessão interrompida retomável (se houver) e indicação do próximo lembrete/atividade relevante do dia.
- **Justificativa:** Elimina navegação desnecessária para 90% das interações diárias recorrentes.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-012`, `RN-022`.
- **Dependências:** `RF-TRN-001`, `RF-HID-003`, `RF-HID-004`, `RF-HIS-001`.
- **Critérios de Aceitação:** `CA-053`.

---

## 4. Módulo de Histórico Unificado, Calendário e Metas (`RF-HIS`)

### RF-HIS-001 — Configuração Flexível de Metas de Exercícios
- **Título:** Definir objetivos de treino por frequência diária/semanal, tempo de atividade, dias fixos e critério de conclusão.
- **Descrição:** Permitir ao usuário configurar sua meta principal de exercícios combinando: tipo de meta (**Treinos por semana**, **Treinos por dia**, **Minutos por semana** ou **Minutos por dia**), dias específicos planejados de treino (opcional) e **o que caracteriza uma sessão válida para a meta** (ex.: apenas sessões 100% concluídas, sessões com `>= 80%` da duração planejada concluída ou qualquer sessão com `>= X` minutos efetivos).
- **Justificativa:** Adapta o acompanhamento de metas tanto a quem conta sessões de HIIT quanto a quem contabiliza volume semanal de minutos ativos.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-020`, `RN-022`, `RN-023`.
- **Dependências:** `RF-TRN-016`.
- **Critérios de Aceitação:** `CA-034`, `CA-035`.

### RF-HIS-002 — Acompanhamento de Metas de Hidratação e Exercícios com *Streaks* e Imutabilidade Histórica
- **Título:** Calcular sequências de dias consecutivos (*streaks*), médias e taxas de cumprimento preservando metas históricas.
- **Descrição:** Acompanhar em tempo real os dias consecutivos de cumprimento (*current streak* e *best streak*) para hidratação, para exercícios e para ambos combinados, além da taxa percentual de cumprimento no período. Toda alteração de meta (de água ou de treino) gera uma nova vigência datada (`effective_from_date`), jamais recalculando retroativamente o sucesso ou falha de dias passados.
- **Justificativa:** Protege a fidelidade histórica e estimula consistência sustentável no longo prazo.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-020`, `RN-022`.
- **Dependências:** `RF-HID-001`, `RF-HIS-001`.
- **Critérios de Aceitação:** `CA-046`, `CA-054`.

### RF-HIS-003 — Dias de Descanso Programado (*Scheduled Rest Days*)
- **Título:** Configurar dias de descanso semanal ou avulso que preservam a sequência de metas de treino.
- **Descrição:** Permitir definir dias fixos da semana como descanso muscular/recuperação (ex.: Domingos, ou Terças e Quintas) ou marcar o dia atual como dia de descanso/recuperação. Nesses dias, a meta de hidratação permanece ativa normalmente, mas a ausência de treino é exibida como *Descanso Programado* no calendário e **congela/mantém a sequência consecutiva (*streak*) de treinos sem quebrá-la**.
- **Justificativa:** Evita incentivar *overtraining* apenas para não perder uma sequência numérica no aplicativo.
- **Origem:** Solicitado explicitamente (calendário de dias de descanso) + Melhoria nas regras de *streak*.
- **Prioridade:** Should Have.
- **Regras de Negócio:** `RN-022`.
- **Dependências:** `RF-HIS-001`, `RF-HIS-004`.
- **Critérios de Aceitação:** `CA-054`.

### RF-HIS-004 — Calendário Unificado Interativo e Acessível
- **Título:** Exibir calendário mensal/semanal com indicadores gráficos duplos para treinos e hidratação sem poluição textual.
- **Descrição:** Apresentar calendário interativo onde cada célula de dia utiliza indicadores gráficos concisos (ex.: meio-anel/arco esquerdo ou ponto geométrico para Treino + meio-anel/arco direito ou gota para Hidratação, mais selo central/borda destacada quando **ambas** as metas foram atingidas, traço tracejado para meta parcial, ícone de lua/pausa para descanso programado e célula neutra para dias sem registro), acompanhado de legenda expansível sob demanda e distinção por forma/preenchimento além da cor.
- **Justificativa:** Permite leitura panorâmica de um mês inteiro em segundos sem textos repetitivos nem exclusão de usuários daltônicos.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-022`, `RN-025`.
- **Dependências:** `RNF-009`.
- **Critérios de Aceitação:** `CA-054`.

### RF-HIS-005 — Detalhamento Diário Unificado ao Selecionar Data
- **Título:** Exibir resumo consolidado e linha do tempo cronológica de treinos e água da data selecionada.
- **Descrição:** Ao tocar em qualquer dia no calendário, exibir no painel inferior/tela de detalhe da data: metas vigentes naquela data específica, percentual atingido de hidratação e de treino, lista de sessões de treino realizadas (com status, horários e duração) e lista cronológica de registros de água daquele dia (com opção de editar/adicionar/excluir registros).
- **Justificativa:** Conecta a visão macro do calendário à auditoria e edição micro de qualquer data.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-020`, `RN-021`.
- **Dependências:** `RF-HIS-004`, `RF-HIS-006`, `RF-HIS-007`.
- **Critérios de Aceitação:** `CA-054`.

### RF-HIS-006 — Histórico Detalhado de Sessões de Exercícios
- **Título:** Consultar histórico completo de execuções de treinos com métricas planejado vs. efetivo.
- **Descrição:** Apresentar lista filtrável (por treino específico, modalidade, status ou período) contendo para cada sessão: nome do treino, data, horário de início e término, duração planejada vs. duração efetiva, blocos concluídos/totais, séries realizadas/totais e status (`Concluído`, `Parcial`, `Interrompido`), além de visão acumulada de tempo total e frequência por treino (acessível também direto pelo detalhe de um treino salvo).
- **Justificativa:** Permite acompanhar aderência e consistência real nas rotinas físicas.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-008`, `RN-021`, `RN-023`.
- **Dependências:** `RF-TRN-016`.
- **Critérios de Aceitação:** `CA-018`.

### RF-HIS-007 — Histórico Detalhado de Hidratação
- **Título:** Consultar histórico diário e temporal de consumo de líquidos, registros individuais e evolução.
- **Descrição:** Exibir histórico de hidratação com consumo total diário, meta vigente na data, percentual de cumprimento, horários e recipientes/quantidades de cada lançamento, média diária no período selecionado e evolução agregada semanal, mensal e anual.
- **Justificativa:** Evidencia padrões de hidratação (ex.: queda nos fins de semana ou horários do dia com menor ingestão).
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-002`, `RN-020`.
- **Dependências:** `RF-HID-004`, `RF-HID-005`.
- **Critérios de Aceitação:** `CA-022`, `CA-024`.

### RF-HIS-008 — Estatísticas, Gráficos e Comparativos entre Períodos
- **Título:** Renderizar gráficos locais de evolução, frequência, volume total e comparação entre períodos.
- **Descrição:** Disponibilizar aba/visão de Estatísticas calculadas 100% sobre o SQLite local nas janelas **7 dias (Semanal)**, **30 dias / Mês (Mensal)** e **12 meses (Anual)**, apresentando: gráfico de barras/linha de evolução do consumo de água com linha de meta, gráfico de frequência e minutos totais de treino, taxa de cumprimento de metas, recordes de *streak* e indicador comparativo com o período imediatamente anterior (ex.: `+12% de consumo médio vs. semana anterior`, `+45 min de treino vs. mês anterior`).
- **Justificativa:** Transforma registros brutos em percepção clara de progresso pessoal sem depender de processamento externo.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Should Have.
- **Regras de Negócio:** `RN-001`, `RN-002`, `RN-020`.
- **Dependências:** `RF-HIS-006`, `RF-HIS-007`.
- **Critérios de Aceitação:** `CA-055`.

### RF-HIS-009 — Indicador Analítico de Correlação Treino × Hidratação
- **Título:** Exibir comparativo local de ingestão média de água em dias com treino vs. dias sem treino.
- **Descrição:** Na tela de Estatísticas, calcular e exibir um card comparativo objetivo mostrando a média de consumo de líquidos e taxa de batimento de meta nos dias em que houve treino realizado versus nos dias sem treino no período selecionado.
- **Justificativa:** Reforça a proposta única do **HydroTempo** mostrando ao usuário se ele está repondo adequadamente a água nos dias em que treina.
- **Origem:** Melhoria Proposta.
- **Prioridade:** Could Have.
- **Regras de Negócio:** `RN-011`.
- **Dependências:** `RF-HIS-008`.
- **Critérios de Aceitação:** `CA-055`.

### RF-HIS-010 — Exclusão e Reconciliação de Registros no Histórico
- **Título:** Permitir excluir sessões de treino ou registros de água do histórico com recálculo imediato de métricas.
- **Descrição:** Ao excluir uma sessão de treino lançada por engano ou editar/excluir um registro de água histórico, recalcular em transação atômica o resumo daquele dia, o status no calendário, as médias estatísticas e as sequências (*streaks*) afetadas.
- **Justificativa:** Mantém consistência matemática absoluta entre registros atômicos e visões agregadas.
- **Origem:** Solicitado explicitamente.
- **Prioridade:** Must Have.
- **Regras de Negócio:** `RN-022`, `RN-028`.
- **Dependências:** `RNF-012`.
- **Critérios de Aceitação:** `CA-048`.

---

## 5. Funcionalidades Explicitamente Fora desta Versão (*Won't Have* em v1.0)

Para transparência de escopo (MoSCoW — *Won't Have nesta versão*), registram-se abaixo funcionalidades observadas no mercado que **não** integrarão a v1.0:

1. **WH-001 — Sincronização em nuvem, login social e contas remotas:** excluído permanentemente por premissa obrigatória (`RNF-001`, `RNF-007`). Substituído por Backup/Importação local (`RF-CFG-009`).
2. **WH-002 — Aplicativos nativos dedicados para Apple Watch (`watchOS`) e Wear OS:** fora da v1.0 devido ao escopo nativo separado em Swift/Kotlin; arquitetura local deixa portas abertas para futura extensão.
3. **WH-003 — Ajuste automático de hidratação por clima/meteorologia em tempo real:** em apps concorrentes isso exige GPS + API externa de clima (violando a regra zero-network). Se desejado pelo usuário em dias quentes, ele ajusta manualmente a meta ou ativa um multiplicador manual offline de "Dia Quente / Intenso" no perfil.
4. **WH-004 — Sincronização bidirecional com Apple Health / Google Health Connect na v1.0:** adiado para pós-v1.0 a fim de manter foco na perfeição dos módulos core e evitar conflitos de duplicidade de registros.
