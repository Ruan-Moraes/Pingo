# 07 — Módulo de Hidratação e Sinergia com Exercícios

Este documento detalha o funcionamento do módulo de Hidratação (`RF-HID-001` a `RF-HID-014`), abrangendo a calculadora científica, os recipientes personalizados, a engenharia do agendador de lembretes locais e os pontos de integração nativa com o módulo de Treinos.

---

## 1. Meta Diária de Água: Manual vs. Científica (`RF-HID-001`, `RF-HID-002`)

O usuário pode alternar a qualquer momento entre dois modos de meta basal:

1. **Modo Calculado (Recomendado):**
   - Atualiza automaticamente a sugestão quando o usuário altera peso, idade, sexo ou nível de atividade basal no Perfil Pessoal (`RF-CFG-002`), exibindo modal de confirmação antes de alterar a meta vigente a partir de hoje.
   - Apresenta um card **"Como calculamos sua sugestão?"** detalhando:
     - Necessidade hídrica total estimada (água + alimentos): ex. `2.750 ml`.
     - Desconto estimado de alimentos sólidos (~20% segundo **EFSA / NAM**): `-550 ml`.
     - Ajuste de rotina diária: `+200 ml`.
     - **Meta basal sugerida de líquidos:** `2.400 ml/dia` (com faixa de referência saudável `2.000 ml – 2.800 ml`).
     - Aviso explícito não-prescritivo (`RN-010`).
2. **Modo Manual:**
   - Permite digitar ou ajustar com botões `-50 ml / +50 ml` (ou `-1 fl oz / +1 fl oz`) qualquer valor entre `500 ml` e `10.000 ml`.

---

## 2. Recipientes Personalizados e Ergonomia de Registro (`RF-HID-004` a `RF-HID-007`)

### 2.1. Recipientes Pré-Cadastrados no Primeiro Uso
Se a unidade inicial de volume for métrica (`ml` / `L`):
1. Copo Pequeno — `200 ml`
2. Copo Padrão — `250 ml`
3. Caneca / Copo Grande — `350 ml`
4. Garrafa Compacta — `500 ml`
5. Squeeze de Treino — `750 ml` *(marcado como recipiente padrão intra-treino)*
6. Garrafa Grande — `1.000 ml` (`1 L`)

*(Se o usuário escolher `US fl oz` no onboarding, os presets iniciais nascem em medidas imperiais redondas naturais: `8 fl oz`, `12 fl oz`, `16.9 fl oz`, `24 fl oz`, `32 fl oz`, evitando números quebrados como `8.45 fl oz`).*

### 2.2. Propriedades de Cada Recipiente
- **Nome personalizado:** ex.: *"Minha Stanley"*, *"Copo do Escritório"*, *"Garrafa da Academia"*.
- **Ícone vetorial:** seleção entre 12 ícones consistentes (copo baixo, copo alto, caneca, garrafa pet, squeeze esportivo, garrafa térmica, jarra, xícara, cantil, coqueteleira).
- **Capacidade:** persistida em `ml` + `original_value` / `original_unit` (`RN-002`).
- **Cor personalizada:** token da paleta ou cor customizada.
- **Posição (`sort_order`):** reordenável via *drag-and-drop*; os 4 primeiros aparecem diretamente na fileira de 1 toque da Home e os 2 primeiros alimentam as ações rápidas das notificações (`RF-HID-011`).
- **Tipo de bebida padrão (opcional — `RF-HID-007`):** Água (`100%` padrão).

### 2.3. Fluxo de Interação Mínima (1 Toque)
- **Toque simples em um atalho de recipiente:** registra imediatamente no horário atual (`now`), anima suavemente o anel de hidratação, vibra levemente (`ImpactFeedbackStyle.Light`) e mostra barra flutuante inferior por `5s`: `"Adicionado +250 ml • [Desfazer]"`.
- **Toque no botão `+ Personalizado` (ou pressão longa em um recipiente):** abre *Bottom Sheet* rápido com slider/teclado numérico para registrar fração (ex.: *"bebi metade da garrafa de 750 ml"* -> `375 ml`) ou escolher horário retroativo (ex.: *"Hoje às 10:30"*).

---

## 3. Arquitetura do Motor Local de Lembretes (`RF-HID-008` a `RF-HID-011`)

Como sistemas operacionais modernos (Android 13–16 e iOS 16–19) **proíbem** que aplicativos comuns mantenham código JavaScript rodando continuamente em segundo plano para verificar o relógio a cada minuto, o **HydroTempo** resolve o agendamento inteligente por **Pré-Computação Determinística + Reconciliação Orientada a Eventos**.

```mermaid
flowchart LR
    E1["Evento: Registro de Água (App ou Ação da Notificação)"] --> R["ReminderReconciler"]
    E2["Evento: App abre / volta ao Foreground"] --> R
    E3["Evento: Início ou Fim de Treino"] --> R
    E4["Evento: Mudança de Meta / Rotina / Fuso"] --> R
    E5["Evento: Background Task oportunista do SO"] --> R
    R --> C["Cancela hid_* obsoletos"]
    C --> G["Calcula próximos <= 48 horários válidos"]
    G --> S["Agenda no expo-notifications com Category Interactive"]
```

### 3.1. Comparativo das 3 Estratégias Disponíveis ao Usuário

| Estratégia | Como os Horários são Calculados | Quando Reconcilia |
|---|---|---|
| **1. Automática / Adaptativa (Padrão)** | Divide o tempo restante da janela de vigília pelo número de porções faltantes para atingir `100%` da meta do dia (respeitando intervalo mínimo de `45m` e máximo de `180m`). Para os dias futuros na janela deslizante (`D+1..D+6`), agenda distribuição uniforme sobre a meta basal. | Sempre que o usuário bebe água (desloca o próximo lembrete para `agora + intervalo` e cancela todos os restantes do dia ao atingir `>= 100%`). |
| **2. Intervalos Fixos** | Gera gatilhos espaçados exatamente por `X` minutos (`45m`, `60m`, `90m`, `120m`, `180m`) a partir de `wake_time + offset`, pulando *Quiet Hours*. | Ao atingir `100%` da meta (se parada automática ativa) ou ao iniciar/encerrar treino. |
| **3. Horários Personalizados** | Dispara exatamente na lista de horários escolhida pelo usuário (ex.: `08:00`, `10:30`, `13:30`, `16:00`, `19:00`, `21:30`) nos dias da semana habilitados. | Ao atingir `100%` da meta no dia atual ou editar a grade de horários. |

### 3.2. Ações Interativas Diretas na Notificação (`RF-HID-011`)
Cada notificação `hid_*` utiliza a categoria nativa `HYDRATION_REMINDER` contendo 3 botões de ação com `opensAppToForeground: false`:
1. **`+[Recipiente 1]`** (ex.: `+250 ml`): grava o consumo no SQLite em background, recalcula o progresso do dia (cancelando os próximos lembretes do dia se bateu `100%`!) e dispensa a notificação.
2. **`+[Recipiente 2]`** (ex.: `+500 ml`): idem para o segundo recipiente favorito.
3. **`Adiar 30 min` (*Snooze*):** agenda um lembrete pontual para `now + 30 min` (desde que antes do horário de dormir) e dispensa o banner atual.

---

## 4. Integração Profunda entre Hidratação e Exercícios (`RF-HID-012` a `RF-HID-014`)

A integração foi desenhada sob duas regras de ouro: **zero atrito durante o esforço** e **independência funcional completa** (quem usar só o Timer ou só a Hidratação nunca verá telas quebradas ou obrigações cruzadas).

| Momento | Funcionalidade Integrada | Configuração pelo Usuário |
|---|---|---|
| **Antes do Treino** | Lembrete opcional de pré-hidratação (`~400–500 ml` 90–120 min antes do horário habitual de treino nos dias planejados). | Desativado por padrão; ativável em *Configurações > Hidratação e Treino*. |
| **Durante `PREP` e `WORK`** | Supressão inteligente: notificações agendadas de água não tocam nem cobrem o cronômetro durante uma série ativa. | Ativado por padrão (`Suprimir durante esforço`, `Permitir sempre` ou `Apenas vibrar`). |
| **Durante `REST` e `TRANSITION`** | **Pílula de Hidratação Rápida** no rodapé do Player de Treino: exibe ícone de gota + `+250 ml` / `+Squeeze` (1 toque registra água e soma ao contador de hidratação daquela sessão). | Ativado por padrão; pode ser ocultado nas opções visuais do Player. |
| **Ao Concluir o Treino** | Na tela de Resumo da Sessão, card contextual: *"Você treinou por 45 min ativos. Deseja adicionar +450 ml à sua meta de hidratação de hoje (recomendação ACSM)?"* (ou aplicado automaticamente). Exibe também total de água já ingerido durante a sessão. | Modos: `Perguntar no fim do treino` (padrão), `Adicionar automaticamente` ou `Desativado`. |
| **Após o Treino (`+25 min`)** | Caso o usuário não tenha registrado água nem durante o treino nem nos 25 min seguintes, um lembrete único contextual lembra de reidratar. | Opcional (ativável nas preferências de lembretes). |
| **No Histórico Diário** | A linha do tempo do dia mostra os registros de água que ocorreram intra-treino agrupados/identificados junto à sessão correspondente. | Nativo no Histórico Unificado (`RF-HIS-005`). |
