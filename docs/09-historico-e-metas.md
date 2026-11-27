# 09 — Histórico Unificado, Calendário e Metas

Este documento detalha o funcionamento das metas configuráveis, a lógica de sequências (*streaks*), a linguagem visual acessível do Calendário Unificado e os painéis analíticos (`RF-HIS-001` a `RF-HIS-010`).

---

## 1. Sistema de Metas (`RF-HIS-001` a `RF-HIS-003`)

### 1.1. Modalidades de Metas de Exercícios
O usuário escolhe **1 modalidade primária** de acompanhamento (podendo alterá-la quando quiser, com preservação histórica via `RN-020`):

| Modalidade de Meta | Exemplo de Configuração | Como o Progresso é Exibido |
|---|---|---|
| **Frequência Semanal** *(Padrão recomendado)* | `4 treinos por semana` | `3 / 4 treinos nesta semana (75%)` |
| **Tempo Semanal de Atividade** | `150 minutos por semana` (referência OMS) | `110 / 150 min nesta semana (73%)` |
| **Frequência Diária (+ Dias de Descanso)** | `1 treino por dia` (Seg a Sáb; Dom = Descanso) | `1 / 1 treino hoje` |
| **Tempo Diário de Atividade** | `30 minutos por dia` (nos dias ativos) | `22 / 30 min hoje` |
| **Dias Específicos da Semana** | `Seg, Qua, Sex` (`>= 20 min` por sessão) | Indicador de cumprimento nos dias agendados |

### 1.2. Definição do Critério de "Meta de Treino Concluída"
Para evitar rigidez injusta (ex.: encerrar um treino de 60 min aos 57 min e perder a meta inteira), o usuário configura em *Metas de Exercício*:
- **Padrão:** Sessão concluída integralmente **ou** com pelo menos **`80%`** da duração planejada cumprida.
- **Alternativa 1:** Apenas sessões `100%` concluídas.
- **Alternativa 2:** Qualquer sessão com duração efetiva ativa `>= X minutos` (padrão `15 min`).

### 1.3. Indicadores de Metas de Hidratação
Na aba Hidratação e em Histórico, acompanham-se continuamente:
- Meta vigente de hoje (`base + ajuste de treino do dia`), Volume consumido, Volume restante e Percentual atingido.
- **Sequência Atual (*Current Streak*)** e **Maior Sequência Histórica (*Best Streak*)** em dias consecutivos.
- **Taxa de Cumprimento** nos últimos `7`, `30` e `365` dias (ex.: `24 de 30 dias atingidos — 80%`).
- **Média Diária Real** de ingestão líquida no período.

---

## 2. Proposta Visual e Funcional do Calendário Unificado (`RF-HIS-004`)

O desafio central de UX de um calendário que une **dois domínios (Treino + Hidratação)** é evitar células poluídas com textos minúsculos ilegíveis (`"2.1L / 45m"`) e, ao mesmo tempo, não depender apenas de verde/vermelho (inacessível para daltônicos).

### 2.1. Anatomia da Célula Diária: "Anel Duplo Dividido + Ícones de Estado"

Cada dia do calendário mensal apresenta o número do dia ao centro envolto por **dois semiarcos independentes** (ou dois indicadores geométricos inferiores na visão compacta) com codificação dupla (**Cor + Preenchimento/Forma**):

- **Arco Esquerdo (ou Indicador Geométrico Esquerdo — Haltere/Raio): Exercícios**
  - **Arco Sólido Completo + Ponto:** Meta diária de treino atingida (ou treino válido realizado em meta semanal).
  - **Arco Tracejado (50%):** Treino parcial realizado abaixo do critério de meta.
  - **Ícone de Pausa / Folha Discreta (`–`):** Dia de Descanso Programado (*Rest Day*) sem treino.
  - **Arco Vazio Neutro:** Sem treino registrado.
- **Arco Direito (ou Indicador Geométrico Direito — Gota): Hidratação**
  - **Arco Sólido Completo:** Meta de hidratação `>= 100%` atingida.
  - **Arco Tracejado / Meio Preenchido:** Consumo parcial registrado (`1%` a `99%` da meta).
  - **Arco Vazio Neutro:** Sem registro de água.
- **Estado Especial "Dia Perfeito" (Ambas as Metas Atingidas):**
  - Os dois semiarcos se fecham formando um **círculo contínuo luminoso** ao redor do número do dia + micro-selo superior direito (estrela/check de 4pt), permitindo bater o olho no mês e identificar imediatamente os dias de consistência completa!

### 2.2. Legenda Interativa e Filtros Rápidos do Calendário
- Botão compacto `(?) Legenda` no cabeçalho do calendário expande/recolhe uma faixa horizontal autoexplicativa com os símbolos.
- Pílulas de filtro rápido acima do calendário permitem alternar entre: **`Ambos (Unificado)`** (padrão), **`Apenas Treinos`** e **`Apenas Hidratação`**.
- Navegação fluida entre meses passados/atual com botão rápido **"Ir para Hoje"**.

---

## 3. Painel de Detalhes do Dia Selecionado (`RF-HIS-005`)

Ao tocar em qualquer célula de data (ex.: `18 de Novembro`), a metade inferior da tela atualiza instantaneamente exibindo:
1. **Cabeçalho da Data:** data por extenso localizada + badges de status (*Meta de Água: 2.500 / 2.400 ml — 104%* | *Treino: Concluído — 45 min*).
2. **Seção Sessões de Exercício do Dia:** cards de cada treino executado com horário (`18:10 – 18:55`), duração efetiva vs. planejada (`45m / 45m`), blocos (`3/3`), séries (`24/24`), água ingerida durante o treino e menu para ver detalhes ou excluir sessão.
3. **Seção Linha do Tempo de Hidratação do Dia:** lista cronológica dos registros (`08:15 — Copo 250 ml`, `10:40 — Garrafa 500 ml`, ...) com botões rápidos para **Editar**, **Excluir** ou **+ Adicionar Registro Retroativo nesta Data**.

---

## 4. Painel de Estatísticas e Gráficos (`RF-HIS-008`, `RF-HIS-009`)

Organizado por seletor de janela temporal (**Semana — 7d**, **Mês — 30d**, **Ano — 12m**):

1. **Cards de Resumo Executivo com Delta Comparativo:**
   - Consumo médio diário de água (`ex.: 2,35 L/dia • ▲ +8% vs. período anterior`).
   - Tempo total e frequência de treino (`ex.: 4h 20m em 6 sessões • ▲ +35m vs. período anterior`).
   - Sequências (*Streaks*) atuais e recordes históricos.
2. **Gráfico de Evolução de Hidratação:**
   - Gráfico de barras arredondadas por dia (na visão Semana/Mês) ou média mensal (na visão Ano), com **linha horizontal tracejada representando a meta vigente** e destaque visual nas barras que atingiram `>= 100%`. Toque na barra exibe *tooltip* exato.
3. **Gráfico de Atividade Física:**
   - Barras de minutos efetivos de treino por dia/semana empilhadas ou coloridas por status/modalidade, exibindo total planejado vs. realizado.
4. **Card de Sinergia Treino × Hidratação (`RF-HIS-009`):**
   - Compara objetivamente: *"Nos dias com treino, você bebe em média **2.680 ml** (92% das metas batidas) vs. **2.050 ml** (71% das metas batidas) nos dias sem treino."*
