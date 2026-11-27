# 11 — Inventário de Telas e Arquitetura de Navegação

Este documento avalia alternativas de navegação principal, define a estrutura definitiva de rotas para o **Expo Router** e cataloga todas as telas, modais e *bottom sheets* do aplicativo.

---

## 1. Análise de Alternativas de Navegação Principal

Foram avaliadas três arquiteturas de navegação mobile para atender à unificação de módulos, uso com uma única mão (`RNF-010`) e acesso rápido às configurações:

| Alternativa | Estrutura | Pontos Positivos | Pontos Negativos | Veredito |
|---|---|---|---|---|
| **A — 5 Abas Inferiores (*Bottom Tabs*)** | `Hoje` \| `Treinos` \| `Hidratação` \| `Histórico` \| `Ajustes` | 1 toque direto para todas as 5 áreas pilares; zero ícones escondidos no topo longe do polegar; mental model cristalino. | Exige rótulos curtos nos 3 idiomas para não truncar em telas de 360dp (resolvido com ícones claros + labels concisos de 1 palavra). | **APROVADA (Definitiva)** |
| **B — 4 Abas + Ícone de Engrenagem no Topo** | `Hoje` \| `Treinos` \| `Água` \| `Histórico` (+ `Ajustes` no canto superior direito da Home) | Mais espaço horizontal na barra inferior. | Viola ergonomia com uma mão em telas grandes (`6.7"`): alcançar o canto superior para ir às configurações (pilar central deste produto) exige usar as duas mãos, além de esconder Ajustes quando o usuário está em outras abas. | Descartada |
| **C — Hub Único + Gaveta Lateral (*Drawer*)** | `Dashboard` central com menu hambúrguer lateral | Tela inicial limpa. | Padrão obsoleto no iOS, conflita com gesto nativo de voltar da borda no Android/iOS e aumenta o número de toques para trocar entre Treinos e Hidratação. | Descartada |

### Rótulos Localizados Compactos das 5 Abas Inferiores (Zero Truncamento)
| Aba | Ícone (Lucide) | `pt-BR` | `en-US` | `es-ES` |
|---|---|---|---|---|
| 1 | `LayoutGrid` / `Sun` | **Hoje** | **Today** | **Hoy** |
| 2 | `Timer` | **Treinos** | **Workouts** | **Entrenos** |
| 3 | `Droplets` | **Água** | **Water** | **Agua** |
| 4 | `CalendarDays` | **Histórico** | **History** | **Historial** |
| 5 | `SlidersHorizontal` | **Ajustes** | **Settings** | **Ajustes** |

---

## 2. Mapa de Rotas (Expo Router) e Telas

| ID | Rota Expo Router (`/app/...`) | Tipo de Apresentação | Objetivo e Conteúdo Principal | Ações Primárias |
|---|---|---|---|---|
| **SCR-01** | `/onboarding` | Stack Fullscreen (apenas 1º acesso) | Stepper de 4 passos rápidos (Idioma/Tema/Unidades, Perfil/Meta de Água, Rotina/Meta de Treino, Permissões) com indicador de progresso. | Continuar, Voltar, Pular |
| **SCR-02** | `/(tabs)/index` | Tab 1 — **Hoje** | Dashboard consolidado do dia: saudação opcional, Anel de Hidratação + chips de 1 toque de recipientes, Card de Meta de Treino + Treino Favorito/Sugerido + atalho *Quick Timer*, banner de retomada de sessão (se houver) e próximo lembrete previsto. | `+Recipiente` (1 toque), `Iniciar Treino` (1 toque), `Timer Rápido` |
| **SCR-03** | `/(tabs)/workouts` | Tab 2 — **Treinos** | Barra superior de *Quick Timers* (Intervalo, Tabata, EMOM, AMRAP, Livre), filtro por Favoritos/Modalidade, busca local e lista reordenável de treinos salvos + Templates. | `Iniciar` (1 toque no card), `+ Novo Treino`, Favoritar, Reordenar |
| **SCR-04** | `/workouts/editor` (`?id=...`) | Stack / Modal Fullscreen | Criador/Editor de Treino Composto: nome, modalidade, lista reordenável de Blocos (Contínuo, Intervalado ou Circuito Nomeado), duração total calculada ao vivo e aba/seção de personalização específica do treino (cores, som, voz). | `Salvar Treino`, `+ Adicionar Bloco`, `Duplicar Bloco`, `Testar` |
| **SCR-05** | `/workouts/[id]` | Stack Screen | Detalhe de um treino salvo: estrutura completa dos blocos, tempo total estimado, configurações efetivas e mini-histórico específico de execuções daquele treino (`RF-TRN-001`). | `Iniciar Agora`, `Editar`, `Duplicar`, `Exportar Preset`, `Excluir` |
| **SCR-06** | `/workouts/player` | Fullscreen Modal Imersivo (`gestureEnabled: false`) | **Player de Execução de Treino:** fundo dinâmico de alto contraste por fase, tempo restante da etapa gigante (`tabular-nums`), progresso geral e tempo total restante, bloco/ciclo/série atual, próxima etapa, controles de transporte, `+10s/-10s`, *Touch Lock* e pílula de água no descanso. | `Pausar/Retomar`, `Próx/Ant`, `+10s/-10s`, `+Água`, `Travar Tela`, `Encerrar` |
| **SCR-07** | `/workouts/summary/[sessionId]` | Modal / Stack Pós-Treino | Resumo celebratório e objetivo da sessão encerrada: tempo planejado vs. efetivo, blocos/séries cumpridos, água ingerida no treino, opção de salvar *Quick Timer* como treino e card de bônus hídrico ACSM. | `Concluir`, `Aplicar +Xml à Meta de Hoje`, `Salvar como Treino` |
| **SCR-08** | `/(tabs)/hydration` | Tab 3 — **Água** | Painel dedicado de Hidratação: medidor visual principal (consumido, restante, `%`, bônus de treino do dia), grade completa de Recipientes Personalizados (1 toque), botão de volume customizado/retroativo, status do próximo lembrete (com pausa rápida) e registros de hoje. | `Toque no Recipiente`, `+ Personalizado`, `Gerenciar Recipientes`, `Editar Meta` |
| **SCR-09** | `/hydration/containers` | Stack Screen | Gerenciador de Recipientes Personalizados: lista *drag-and-drop*, criação/edição de nome, capacidade, ícone vetorial, cor e marcação de recipiente padrão de treino. | `+ Novo Recipiente`, `Reordenar`, `Editar`, `Excluir` |
| **SCR-10** | `/hydration/reminders` | Stack Screen | Configuração detalhada de Lembretes de Hidratação: estratégia (Adaptativa, Intervalo Fixo, Horários Fixos), janela de vigília, dias da semana, *Quiet Hours*, som, mensagem, ações da notificação e regras com treino. | `Ativar/Pausar`, `Testar Notificação`, `Salvar` |
| **SCR-11** | `/(tabs)/history` | Tab 4 — **Histórico** | Segmented Control superior alternando entre **`Calendário`** (Calendário Unificado de anel duplo + detalhe cronológico do dia selecionado) e **`Estatísticas`** (Gráficos Semanal/Mensal/Anual de água, treinos, *streaks* e sinergia). | Selecionar data, Filtrar módulo, Trocar período (`7d`/`30d`/`12m`), Editar/Excluir log |
| **SCR-12** | `/(tabs)/settings` | Tab 5 — **Ajustes** | Hub organizado nas 6 seções de configuração com *subtitles* de status atual. | Navegar para sub-telas de ajuste |
| **SCR-13** | `/settings/profile` | Stack Screen | Edição do Perfil Pessoal Único (nome, sexo, peso, idade, atividade basal, horário de acordar/dormir) + recálculo opcional da sugestão científica de água. | `Salvar Perfil`, `Atualizar Meta Sugerida` |
| **SCR-14** | `/settings/appearance` | Stack Screen | Tema (`Claro`/`Escuro`/`Auto`), seletor de Paletas Predefinidas, customizador HSL/Hex com validador WCAG ao vivo e cores globais das fases do temporizador. | Selecionar paleta/cor, `Restaurar Cores Padrão` |
| **SCR-15** | `/settings/language-units` | Stack Screen | Seletor de Idioma (`Auto`, `pt-BR`, `en-US`, `es-ES`), Unidade de Peso (`kg`/`lb`), Unidade de Volume (`ml`/`L`/`US fl oz`) e início da semana. | Seleção imediata reativa |
| **SCR-16** | `/settings/audio-notifications` | Stack Screen | Central de Sons, Orientação por Voz Offline (seletor de voz local, velocidade, marcos de aviso, coexistência musical), vibração e Painel de Diagnóstico de Permissões do SO. | `Ouvir Prévia`, `Testar Voz`, `Abrir Ajustes do Sistema` |
| **SCR-17** | `/settings/goals` | Stack Screen | Configuração centralizada de Metas de Exercício (modalidade, alvo, critério de conclusão, dias de descanso programado) e Meta Basal de Hidratação (Calculadora EFSA/NAM vs. Manual). | `Salvar Metas` |
| **SCR-18** | `/settings/data` | Stack Screen | Gerenciamento Offline de Dados: Backup Completo JSON, Restauração Validada, Exportação CSV/JSON, Limpeza Seletiva, *Factory Reset* e Restauração de Padrões. | `Exportar Backup`, `Importar Backup`, `Exportar CSV`, `Limpar Dados` |

---

## 3. Bottom Sheets e Modais Contextuais Reutilizáveis

1. **BS-01 — Quick Water Custom / Retroactive Sheet:** slider rápido + input numérico + seletor de horário/data + tipo de bebida opcional (quando habilitado).
2. **BS-02 — Quick Timer Config Sheet:** configuração instantânea de Tabata / EMOM / AMRAP / Intervalo antes de abrir o `SCR-06`.
3. **BS-03 — Block Editor Sheet:** edição focada de um bloco dentro do `SCR-04` (alterna suavemente entre modo Contínuo, Intervalado e Circuito Nomeado).
4. **BS-04 — Scientific Hydration Breakdown Sheet:** explicação transparente das diretrizes EFSA, NAM (IOM) e ACSM com os números exatos do perfil do usuário.
5. **BS-05 — Destructive Confirmation Modal:** diálogo padronizado de confirmação com contagem de itens afetados e atalho de backup prévio (`RN-028`).

---

## 4. Estados Obrigatórios em Todas as Telas de Dados

Cada tela listada acima deve implementar explicitamente **4 estados visuais**:
1. **Carregamento Inicial Rápido:** *skeleton* sutil sem *layout shift* (apenas caso alguma agregação anual leve `> 50ms`; telas normais carregam sincronamente via SQLite/MMKV).
2. **Estado Vazio Educativo (*Empty State*):** ícone limpo + frase concisa + CTA direto (ex.: no Histórico no 1º dia: *"Seus treinos e registros de água aparecerão aqui no calendário"*).
3. **Estado Populado Normal** e **Estado de Meta Superada (`>= 100%`)**.
4. **Estado de Restrição / Degradação Graciosa:** ex.: banner discreto não-intrusivo em Lembretes caso a permissão de notificação do SO esteja negada, com ação de 1 toque para corrigir.
