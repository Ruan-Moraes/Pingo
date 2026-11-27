# 16 — Cenários Críticos e Casos de Borda

Este documento mapeia os **22 cenários críticos e casos de borda (`CC-001` a `CC-022`)** exigidos na seção 13, especificando o comportamento determinístico esperado, as restrições reais de Android e iOS e os respectivos critérios de aceitação.

---

## Catálogo de Cenários Críticos

### CC-001 — Aplicativo Encerrado Abruptamente Durante um Treino (*Force Quit / Crash / OOM Kill*)
- **Comportamento Esperado:** Como cada início/pausa/transição grava sincronamente `active_workout_checkpoint`, ao reabrir o aplicativo o inicializador detecta a sessão órfã. Se o tempo total previsto ainda não expirou (ou expirou há `< 30 min`), oferece modal imediato para **Retomar do ponto reconciliado**, **Salvar o tempo efetivamente cumprido (`PARTIAL`)** ou **Descartar**.
- **Restrições Conhecidas:** Se o próprio usuário fechou o app deslizando-o para fora do multitarefa (*Force Quit*), tanto iOS quanto Android cancelam sessões de áudio ativas imediatamente (decisão deliberada do SO respeitando a vontade do usuário); notificações locais previamente agendadas ainda podem disparar dependendo da fabricante Android.
- **Critérios de Aceitação:** `CA-041`.

### CC-002 — Dispositivo Reiniciado (*Reboot*)
- **Comportamento Esperado:** Todos os dados SQLite e configurações permanecem intactos. Caso existisse treino ativo antes do reboot, aplica-se a recuperação de checkpoint do `CC-001`. Para notificações de hidratação: no iOS os agendamentos locais sobrevivem ao reboot; no Android, o plugin `expo-notifications` registra `RECEIVE_BOOT_COMPLETED` para restaurar alarmes agendados e reconcilia novamente na primeira abertura.
- **Restrições Conhecidas:** Em alguns aparelhos Android chineses (MIUI/HyperOS/ColorOS) com *Auto-Start* bloqueado pelo usuário, alarmes pós-boot podem aguardar a primeira abertura do app.
- **Critérios de Aceitação:** `CA-041`, `CA-028`.

### CC-003 — Bateria Descarregada Completamente Durante Uso
- **Comportamento Esperado:** Nenhuma corrupção de banco ocorre graças ao `PRAGMA journal_mode = WAL` do SQLite. O último checkpoint salvo até o último evento antes do desligamento permite registrar como sessão `PARTIAL` os minutos efetivamente realizados antes de o aparelho apagar.
- **Restrições Conhecidas:** Eventos ocorridos nos últimos milissegundos de queda súbita de tensão sem flush de disco revertem para a última transação confirmada no WAL.
- **Critérios de Aceitação:** `CA-041`, `CA-050`.

### CC-004 — Permissão de Notificação Negada pelo Usuário
- **Comportamento Esperado:** O aplicativo funciona 100% normalmente em todas as abas (Treinos, Timer com voz/som em primeiro plano, Registro de Água, Histórico). Na tela de Lembretes e Ajustes, um card informativo discreto avisa *"Notificações desativadas no sistema"* com botão **"Abrir Configurações do Aparelho"**, sem travar fluxos nem repetir popups irritantes a cada abertura.
- **Restrições Conhecidas:** Android 13+ e iOS impedem reexibir o modal nativo de permissão após negação definitiva; o redirecionamento via `Linking.openSettings()` é o único caminho oficial sancionado.
- **Critérios de Aceitação:** `CA-042`.

### CC-005 — Modo de Economia de Bateria Ativado (*Low Power Mode / Battery Saver*)
- **Comportamento Esperado:**
  - Em treino ativo no primeiro plano: `expo-keep-awake` mantém a tela acesa e o timer continua exato via timestamps.
  - Em segundo plano: lembretes de hidratação podem sofrer pequeno agrupamento pelo SO (`1–10 min`), sem perda de dados. Na Central de Permissões (`RF-CFG-008`), o app orienta usuários Android que enfrentem atrasos severos sobre como marcar a bateria do app como *"Sem restrições"*.
- **Restrições Conhecidas:** No *Low Power Mode* do iOS, tarefas oportunistas `BGAppRefreshTask` são suspensas pelo sistema — por isso nossa janela deslizante cobre vários dias à frente (`<= 48` slots) sem depender de refresh diário!
- **Critérios de Aceitação:** `CA-012`, `CA-028`.

### CC-006 — Modo Não Perturbe (*Do Not Disturb / Focus Mode*) Ativado
- **Comportamento Esperado:** Notificações locais de hidratação respeitam educadamente o Modo Não Perturbe do sistema operacional (entregues silenciosamente na central sem furar o silêncio do usuário). No Player de Treino aberto em primeiro plano por ação direta do usuário, os avisos sonoros seguem a configuração explícita do usuário (`Tocar mesmo no modo silencioso` ligado por padrão para treinos, desligável em Ajustes).
- **Restrições Conhecidas:** Um aplicativo sem permissão especial *Critical Alerts* da Apple (restrita a apps médicos/segurança pública) nunca pode forçar som de notificação quando o iOS Focus está bloqueando notificações.
- **Critérios de Aceitação:** `CA-014`, `CA-029`.

### CC-007 — Alteração Manual ou Automática do Horário do Dispositivo Durante Sessão
- **Comportamento Esperado:** Durante um treino ativo na mesma execução do processo, o motor mede intervalos usando **relógio monotônico (`performance.now()`)**, de modo que adiantar ou atrasar o relógio do celular em 2 horas **não pula nem congela o cronômetro do treino**! Ao encerrar, se detectar divergência `> 5 min` entre delta monotônico e delta de `Date.now()`, calcula `ended_at = started_at + totalElapsedWallMs` consistente e reagenda os lembretes de água para o novo relógio.
- **Restrições Conhecidas:** Se o processo for morto *enquanto* o usuário altera manualmente a hora do sistema em horas para trás, a reconciliação pós-morte detecta delta negativo (`now < lastCheckpointWallTime`) e pausa a sessão com segurança pedindo confirmação ao usuário em vez de gerar tempo negativo.
- **Critérios de Aceitação:** `CA-043`.

### CC-008 — Mudança de Fuso Horário (Viagem)
- **Comportamento Esperado:** Ao detectar alteração da `timeZone` do sistema na abertura/foreground, os lembretes de hidratação futuros são reconstruídos para o horário local do novo fuso (acordar às `07:30` continua sendo `07:30` local). Sessões e registros passados mantêm inalterada a `logical_date` em que foram realizados (`RN-026`).
- **Restrições Conhecidas:** Em dias de voo transoceânico ("dia de 30 horas" ou "dia de 18 horas"), a data lógica segue o calendário local corrente no momento de cada registro.
- **Critérios de Aceitação:** `CA-043`.

### CC-009 — Rotina de Sono que Atravessa a Meia-Noite (ex.: `08:00` às `01:30` ou Turno Noturno)
- **Comportamento Esperado:** O seletor de horários aceita normalmente `sleep_time < wake_time` calculando o arco circular `(sleep - wake + 1440) % 1440`. Com o modo padrão `AUTO_SLEEP` (`RN-014`), beber água às `00:45` antes de dormir às `01:30` soma na meta do ciclo que começou às `08:00` da véspera, e os lembretes disparam normalmente até `00:45` sem cortar à meia-noite.
- **Critérios de Aceitação:** `CA-044`.

### CC-010 — Alteração da Meta Diária Durante o Dia em Andamento
- **Comportamento Esperado:** Atualiza imediatamente o alvo de **Hoje** (`effective_from_date = today`), recalculando o percentual atual e o volume restante de hoje, e reconcilia os lembretes restantes do dia (ex.: se tinha bebido `2.000 ml` e subiu a meta de `2.000` para `2.500 ml`, reativa lembretes para os `500 ml` faltantes; se baixou de `2.500` para `1.800 ml`, marca meta atingida `111%` e cancela os lembretes restantes de hoje). **Nenhum dia anterior a hoje é alterado (`RN-020`).**
- **Critérios de Aceitação:** `CA-046`.

### CC-011 — Alteração das Unidades de Medida (`kg <-> lb`, `ml <-> L <-> US fl oz`)
- **Comportamento Esperado:** Toda a interface, gráficos, metas e recipientes passam a exibir imediatamente os valores na nova unidade escolhida. Os inteiros canônicos (`g`, `ml`) no banco permanecem intocados e voltar à unidade original exibe exatamente o `original_value` sem deriva de casas decimais (`RN-002`).
- **Critérios de Aceitação:** `CA-037`, `CA-045`.

### CC-012 — Alteração do Idioma Durante uma Sessão Ativa ou Pausada
- **Comportamento Esperado:** Caso o usuário pause/minimize ou altere o idioma, textos de UI, fases (`TRABALHO` -> `WORK` -> `TRABAJO`), voz sintetizada nos próximos avisos TTS e notificações futuras mudam imediatamente para o novo idioma sem zerar ou corromper o estado da sessão em andamento (`RN-024`).
- **Critérios de Aceitação:** `CA-045`.

### CC-013 — Exclusão de um Treino que Possui Histórico Existente
- **Comportamento Esperado:** O modal de exclusão informa claramente: *"Este treino será removido da sua lista, mas suas X sessões já realizadas continuarão salvas no seu Histórico."* No banco, preenche `workouts.deleted_at` (*soft-delete*), preservando 100% do histórico, calendário e estatísticas (`RN-021`).
- **Critérios de Aceitação:** `CA-002`.

### CC-014 — Edição de um Treino Já Executado Anteriormente
- **Comportamento Esperado:** As alterações aplicam-se exclusivamente às próximas execuções. Todas as sessões anteriores preservam `planned_duration_ms`, `workout_name_snapshot` e `structure_snapshot_json` originais da época em que ocorreram (`RN-021`).
- **Critérios de Aceitação:** `CA-002`.

### CC-015 — Interrupção Manual ou por Chamada Telefônica de uma Sessão
- **Comportamento Esperado:**
  - **Chamada telefônica:** pausa automaticamente o cronômetro e o áudio no exato milissegundo da interrupção; ao retornar, exibe botão claro para retomar.
  - **Toque em Encerrar antes do fim:** se `< 30s` ativos, pergunta apenas se deseja sair/descartar; se `>= 30s` ativos, oferece **[Continuar Treino]**, **[Salvar Progresso Parcial]** (`PARTIAL`) ou **[Descartar sem Salvar]**.
- **Critérios de Aceitação:** `CA-009`, `CA-013`.

### CC-016 — Consumo de Água Superior à Meta Diária (`> 100%`)
- **Comportamento Esperado:** Permite continuar registrando normalmente (`105%`, `130%`, etc.). O indicador de "Restante" trava em `0 ml` (nunca exibe `-300 ml restantes`), mostra selo de meta concluída (`+300 ml além da meta`), preenche o anel em `100%` sem quebrar layout SVG e, caso o consumo total do dia ultrapasse `5.000 ml`, exibe aviso discreto de saúde sobre hidratação excessiva (`RN-003`, `RN-012`).
- **Critérios de Aceitação:** `CA-047`.

### CC-017 — Exclusão de um Registro de Hidratação (Atual ou Passado)
- **Comportamento Esperado:** Em transação atômica, remove o registro, recalcula `daily_summaries` da data correspondente, atualiza *streaks* e, se for do dia atual e o progresso cair de `>= 100%` para `< 100%`, **reativa automaticamente os lembretes restantes da janela de vigília de hoje**!
- **Critérios de Aceitação:** `CA-048`.

### CC-018 — Lembrete de Hidratação Agendado Durante um Treino em Execução
- **Comportamento Esperado:** Com a integração padrão ativa (`RN-018`), ao iniciar o treino os lembretes `hid_*` que cairiam dentro da janela do treino são suprimidos/adiados para depois do treino, evitando notificação intrusiva no meio de uma série de esforço, enquanto o botão rápido de água fica disponível nos intervalos de `REST`.
- **Critérios de Aceitação:** `CA-049`.

### CC-019 — Motor ou Pacote de Voz Offline (TTS) Indisponível no Dispositivo
- **Comportamento Esperado:** O motor detecta ausência de voz local ou erro no `Speech.speak` e executa instantaneamente o fallback para os sinais sonoros `.wav` embarcados da fase correspondente, sem lançar erro fatal e informando a situação no painel de Diagnóstico de Voz (`RN-019`).
- **Critérios de Aceitação:** `CA-049`.

### CC-020 — Falha na Persistência de Dados (ex.: Armazenamento do Dispositivo 100% Cheio — `SQLITE_FULL`)
- **Comportamento Esperado:** Toda escrita no SQLite passa por camada de repositório com captura estruturada de exceções; em caso de falha de I/O ou disco cheio, a transação sofre `ROLLBACK` limpo (evitando estado meio-gravado), o estado otimista de UI não mente que salvou e um alerta claro orienta o usuário a liberar espaço no aparelho.
- **Critérios de Aceitação:** `CA-050`.

### CC-021 — Atualização de Versão do Aplicativo (*App Upgrade*)
- **Comportamento Esperado:** Antes de montar as rotas principais, o `DatabaseProvider` verifica a tabela `__drizzle_migrations`. Se houver novas migrações SQL pendentes, cria cópia preventiva local do arquivo `.db`, executa as migrações em transação, revalida a janela de notificações locais e preserva 100% dos treinos, configurações e histórico existentes (`RNF-016`).
- **Critérios de Aceitação:** `CA-050`.

### CC-022 — Importação de um Arquivo de Backup Incompatível, Adulterado ou Corrompido
- **Comportamento Esperado:** Se o usuário selecionar uma imagem renomeada para `.json`, um JSON truncado, um arquivo com checksum `SHA-256` divergente, campos fora do schema `Zod` ou `formatVersion` superior à suportada pelo app, a validação falha **antes de abrir transação de escrita no SQLite**, mantendo 100% dos dados atuais intactos e exibindo mensagem específica e compreensível na língua ativa (`RN-027`).
- **Critérios de Aceitação:** `CA-051`.
