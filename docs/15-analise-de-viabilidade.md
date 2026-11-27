# 15 — Análise de Viabilidade Técnica e Restrições de Sistema Operacional

Conforme exigido nas seções 3, 10 e 12, este documento avalia rigorosamente a viabilidade técnica real de cada requisito sensível no **iOS** e no **Android**, expondo o que os sistemas operacionais permitem, o que eles bloqueiam e a solução arquitetural honesta adotada.

---

## 1. Execução de Temporizadores e Voz em Segundo Plano / Tela Bloqueada

### 1.1. A Realidade Técnica dos Sistemas Operacionais
- **Mito comum em React Native:** acreditar que `setInterval` ou `setTimeout` continuam rodando normalmente quando o usuário minimiza o aplicativo ou bloqueia a tela.
- **Fato técnico:** tanto o **iOS** (em ~5 a 30 segundos após ir para background) quanto o **Android** (via congelamento de processos em cache e *Doze*) **congelam completamente a thread JavaScript** de aplicativos sem uma sessão ativa de segundo plano reconhecida pelo SO.

### 1.2. Arquitetura Dupla Aprovada (Sessão de Áudio + Reconciliação de Timestamps + Notificações de Segurança)
1. **Camada Primária (Áudio Contínuo e TTS com Tela Bloqueada):**
   - Ao iniciar um treino (`RUNNING`) quando sons ou orientação por voz estão ativados, o `AudioEngine` inicializa uma sessão `expo-audio` com `enableBackgroundPlayback: true` (`UIBackgroundModes: ["audio"]` no iOS / Media Session em primeiro plano no Android) mantendo um buffer silencioso ultraleve entre os beeps/falas enquanto o cronômetro está rodando.
   - **Por que é aprovado pelas lojas (App Store Review Guideline 2.5.4 & Google Play)?** Aplicativos de temporizador esportivo guiado por áudio/voz têm uso legítimo e documentado de áudio em segundo plano, exatamente como *Seconds*, *SmartWOD* e *Tabata Timer*, **desde que o áudio em background só fique ativo enquanto o usuário tiver iniciado ativamente um treino** e seja encerrado imediatamente ao pausar/finalizar!
2. **Camada Secundária (Caso o usuário escolha treinar 100% no Mudo / Apenas Notificação):**
   - Se o usuário desativar completamente sons e voz, não faz sentido manter sessão de áudio aberta gastando bateria. Nesse modo, ao minimizar o app, o motor agenda notificações locais (`trn_*`, usando os `16` slots reservados) para os timestamps exatos das próximas mudanças de fase / fim do treino, e reconcilia instantaneamente o relógio via timestamps quando o usuário reabre a tela (`RN-006`).

**Status de Viabilidade:** **Totalmente Viável** em *Expo Development Build* / *Release Build*.

---

## 2. Síntese de Voz Offline (`expo-speech`) e Coexistência com Música

### 2.1. Disponibilidade de Vozes Offline
- **iOS:** inclui nativamente vozes compactas de sistema offline para Português (`pt-BR` — ex.: Luciana), Inglês (`en-US` — ex.: Samantha) e Espanhol (`es-ES` / `es-MX` — ex.: Mónica / Paulina). Vozes *Enhanced/Premium* só aparecem como offline se o próprio usuário já as tiver baixado nos Ajustes do iOS.
- **Android:** utiliza o motor padrão do aparelho (geralmente *Speech Recognition & Synthesis from Google* ou *Samsung TTS*). A maioria dos aparelhos vem com o idioma principal do sistema disponível offline, mas um segundo idioma recém-selecionado (ex.: aparelho em Português e usuário escolhe voz em Espanhol em modo avião) pode não ter o pacote binário de voz instalado no Android.
- **Solução aprovada (`RF-TRN-012` / `RF-CFG-008`):**
  1. Inspeção proativa com `Speech.getAvailableVoicesAsync()`.
  2. Fallback automático instantâneo para **efeitos sonoros tonais embarcados (`.wav`)** caso a síntese falhe ou não haja pacote local, garantindo que nenhum treino fique sem aviso sonoro.
  3. Indicador visual claro em *Ajustes > Voz* informando se o idioma escolhido possui voz offline instalada no aparelho.

### 2.2. Controle de Volume e *Audio Ducking*
- **Limitação Real de SO:** nem iOS nem Android permitem (ou recomendam nas diretrizes de UX) que um app altere arbitrariamente o volume mestre de hardware do sistema sem ação nos botões físicos do usuário, especialmente no iOS (`MPVolumeView`).
- **Solução honesta (`RF-TRN-011`):** a configuração de "Volume dos Alertas" controla o **ganho relativo (`0.1` a `1.0`) dos players internos do HydroTempo** em relação ao volume de mídia atual do aparelho (ex.: música do Spotify em `100%` e apito do timer ajustado para `70%` para não assustar nos fones de ouvido!).
- **Prevenção de *Permanent Ducking* (`RN-019`):** uso explícito de `setAudioModeAsync({ interruptionMode: 'duckOthers' })` milissegundos antes do cue e retorno garantido a `mixWithOthers` nos handlers `onDone`, `onStopped`, `onError` e em um *watchdog* de `6s`.

**Status de Viabilidade:** **Totalmente Viável** com as salvaguardas documentadas.

---

## 3. Agendamento de Lembretes de Hidratação e Ações na Notificação

### 3.1. Restrições Críticas de Plataforma
1. **Impossibilidade de "Recálculo Contínuo Invisível em Background":** o iOS (`BGAppRefreshTask`) e o Android (`WorkManager`) **não garantem** execução em horários previsíveis se o usuário não interagir com o app. Portanto, nunca se deve depender de código JS acordando às `00:01` toda noite para agendar os lembretes daquele dia!
2. **Limite Rígido de 64 Notificações no iOS:** agendar mais de 64 notificações locais descarta agendamentos silenciosamente.
3. **Política `USE_EXACT_ALARM` / `SCHEDULE_EXACT_ALARM` no Android 12–16:**
   - Para o **Temporizador de Treinos**, alarmes exatos são justificados pela categoria *Timer*.
   - Para **Lembretes de Hidratação**, caso o usuário revogue a permissão de alarmes exatos ou ative Economia Extrema de Bateria no Android, o sistema operacional pode agrupar notificações em janelas de manutenção do *Doze Mode* (atraso típico de `1 a 10 minutos`, que é perfeitamente aceitável para lembrar de beber água, mas nunca para um Tabata!).

### 3.2. Viabilidade do Registro de Água Direto na Notificação (`RF-HID-011`)
- **Viabilidade:** **Aprovada via `expo-notifications` (`setNotificationCategoryAsync`)**.
- **Comportamento real por plataforma:**
  - **Android:** exibe até 3 botões diretamente abaixo do texto da notificação expandida (`+250 ml`, `+500 ml`, `Adiar 30m`). Ao tocar com `opensAppToForeground: false`, o listener headless/background grava no SQLite e dispensa a notificação.
  - **iOS:** os botões aparecem ao pressionar e segurar (*long-press* / puxar para baixo) o banner na Tela Bloqueada ou Central de Notificações (comportamento nativo padrão de todas as notificações interativas do iOS, idêntico ao *WaterMinder* e *Apple Reminders*). O iOS concede alguns segundos de execução em background para o callback `addNotificationResponseReceivedListener` gravar no SQLite e atualizar os slots `hid_*` restantes!

---

## 4. Resumo Consolidado de Decisões Técnicas e Alternativas Questionadas

| Ponto Questionado / Risco | Por que a Abordagem Ingênua Falharia | Decisão Fundamentada no HydroTempo |
|---|---|---|
| Contar tempo do treino com `setInterval(() => setSec(s => s - 1), 1000)` | Deriva de `3s a 15s` por hora em primeiro plano e **congela completamente** ao bloquear a tela. | Motor baseado em timestamps monotônicos/absolutos (`RN-006`) + reconciliação `AppState`. |
| Agendar lembretes infinitos repetitivos (`repeats: true` a cada 90 min) | Toca de madrugada enquanto o usuário dorme e continua tocando após bater 100% da meta do dia! | Pré-computação determinística de **janela deslizante de até 48 timestamps exatos** respeitando vigília, *Quiet Hours* e meta atingida (`RN-015`, `RN-016`). |
| Fórmula popular simples `Peso × 35 ml` direto como água pura | Ignora os ~20% de água dos alimentos e gera metas exageradas em pesos altos. | Calculadora fundamentada em **EFSA / NAM (IOM)** descontando 20% alimentar + bônus separado de exercício **ACSM** + *clamp* seguro (`RN-009`–`RN-011`). |
| Salvar valores convertidos ao trocar `ml <-> fl oz` | Acumula erro de arredondamento a cada troca (`250 ml -> 8.5 oz -> 251 ml`). | Persistência canônica inteira (`ml`, `g`, `ms`) + preservação de `original_value` e `original_unit` (`RN-001`, `RN-002`). |
| Colocar camadas FSD dentro de `/app` do Expo Router | Expo Router tenta transformar `model.ts` e `providers.tsx` em páginas de rota. | `/app` exclusivo para rotas finas na raiz e `/src/{app,pages,widgets,features,entities,shared}` para o FSD puro. |
