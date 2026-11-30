# Pingo (antigo HydroTempo) — Documentação de Produto, Requisitos e Arquitetura

> **HydroTempo** (`HydroTempo: Treino & Água` / `HydroTempo: HIIT & Water` / `HydroTempo: HIIT y Agua`) é um aplicativo mobile multiplataforma (Android e iOS), **100% offline-first**, desenvolvido com **React Native, Expo e TypeScript** sob a arquitetura **Feature-Sliced Design (FSD)**. Ele unifica em uma única experiência coesa um **Temporizador Avançado de Treinos Intervalados** e um **Gerenciador Inteligente de Hidratação Diária**.

> **Nome atualizado em 29/11/2026:** o app passou a se chamar **Pingo**, o nome do mascote do módulo Foco. Os documentos abaixo foram escritos com o nome antigo, HydroTempo. Os identificadores técnicos (`com.hydrotempo.app`, esquema `hydrotempo://`, banco `hydrotempo.db`) continuam iguais para não quebrar instalações existentes.

---

## Status do Projeto

- **Fase Atual:** Fase 1 — Planejamento, Pesquisa, Engenharia de Requisitos, UX/UI e Arquitetura de Software (Concluída — Aguardando Aprovação).
- **Diretório do Projeto:** `/Users/ruanmoraes/Documents/Projetos/HydroTempo`
- **Implementação de Código:** Bloqueada intencionalmente nesta fase até aprovação formal desta documentação.

---

## Por que o nome "HydroTempo"?

A escolha do nome **HydroTempo** atende simultaneamente a critérios de **branding**, **memorabilidade internacional** e **SEO / ASO (App Store Optimization)**:

1. **Semântica imediata da proposta de valor única:** combina `Hydro` (hidratação, água, recuperação) + `Tempo` (ritmo de treino, temporizador de intervalos, cadência musical/esportiva).
2. **Trilíngue nativo sem fricção fonética:** funciona com grafia idêntica e pronúncia natural nos três idiomas suportados pelo produto (**Português do Brasil**, **Inglês** e **Espanhol**).
3. **Otimização para lojas de aplicativos (ASO/SEO):** permite títulos compostos dentro do limite de 30 caracteres da Apple App Store e Google Play Store com palavras-chave de alto volume de busca:
   - **PT-BR:** `HydroTempo: Treino & Água` (25 caracteres)
   - **EN-US:** `HydroTempo: HIIT & Water` (24 caracteres)
   - **ES-ES:** `HydroTempo: HIIT y Agua` (23 caracteres)
4. **Ausência de colisão direta:** diferentemente de nomes saturados como *HydroPace*, *AquaPulse* ou *Tabata Timer*, **HydroTempo** possui identidade própria e domínio semântico claro para um produto híbrido.

---

## Mapa da Documentação

A documentação foi estruturada em **21 documentos modulares e complementares**, sem duplicação desnecessária de conteúdo e com **rastreabilidade ponta a ponta** entre Requisitos Funcionais (`RF-*`), Requisitos Não Funcionais (`RNF-*`), Regras de Negócio (`RN-*`), Cenários Críticos (`CC-*`), Critérios de Aceitação (`CA-*`), Épicos/Histórias de Backlog (`EP-*` / `US-*`) e Etapas de Implementação (`ETAPA-*`).

| # | Arquivo | Responsabilidade Principal |
|---|---|---|
| 01 | [01-visao-do-produto.md](./01-visao-do-produto.md) | Posicionamento, proposta de valor unificada, personas, objetivos, escopo e diferenciais competitivos. |
| 02 | [02-analise-de-aplicativos.md](./02-analise-de-aplicativos.md) | Pesquisa aprofundada dos apps líderes de *Interval Timer* e *Drink Water Reminder*, dores de usuários e oportunidades. |
| 03 | [03-requisitos-funcionais.md](./03-requisitos-funcionais.md) | Catálogo padronizado de todos os Requisitos Funcionais (`RF-TRN`, `RF-HID`, `RF-CFG`, `RF-HIS`) com MoSCoW e origem. |
| 04 | [04-requisitos-nao-funcionais.md](./04-requisitos-nao-funcionais.md) | Catálogo de Requisitos Não Funcionais (`RNF-001` a `RNF-016`): desempenho, bateria, precisão, privacidade, acessibilidade. |
| 05 | [05-regras-de-negocio.md](./05-regras-de-negocio.md) | Fórmulas científicas (EFSA/NAM/ACSM), unidades canônicas, cálculos de janelas de vigília, streaks e snapshots históricos. |
| 06 | [06-modulo-de-treinos.md](./06-modulo-de-treinos.md) | Especificação funcional e técnica detalhada do motor de temporizadores compostos, áudio, TTS offline e segundo plano. |
| 07 | [07-modulo-de-hidratacao.md](./07-modulo-de-hidratacao.md) | Especificação do módulo de hidratação, recipientes, motor de lembretes locais e sinergia intra/pós-treino. |
| 08 | [08-configuracoes-e-personalizacao.md](./08-configuracoes-e-personalizacao.md) | Perfil único, i18n trilíngue, unidades, motor de temas dinâmicos, central de som/permissões e backup/exportação local. |
| 09 | [09-historico-e-metas.md](./09-historico-e-metas.md) | Metas configuráveis, proteção de streaks com dias de descanso, calendário unificado acessível e estatísticas. |
| 10 | [10-fluxos-de-usuario.md](./10-fluxos-de-usuario.md) | Diagramas e jornadas passo a passo (onboarding, execução de treino, registro de água, notificações, backup). |
| 11 | [11-inventario-de-telas.md](./11-inventario-de-telas.md) | Mapa completo de rotas, hierarquia de navegação, modais/bottom sheets, estados de tela e ações primárias. |
| 12 | [12-diretrizes-de-ux-ui.md](./12-diretrizes-de-ux-ui.md) | Design System baseado em tokens semânticos, tipografia, ergonomia com uma mão, microinterações e WCAG 2.2 AA. |
| 13 | [13-arquitetura-tecnica.md](./13-arquitetura-tecnica.md) | Arquitetura Feature-Sliced Design (FSD) integrada ao Expo Router, comparativo justificado de bibliotecas e Development Build. |
| 14 | [14-modelagem-de-dados.md](./14-modelagem-de-dados.md) | Esquema relacional completo em SQLite (DDL, tipos canônicos, chaves estrangeiras, índices, triggers lógicos e migrações). |
| 15 | [15-analise-de-viabilidade.md](./15-analise-de-viabilidade.md) | Avaliação crítica de restrições do iOS e Android (background timers, limite de 64 notificações, TTS offline, audio ducking). |
| 16 | [16-cenarios-criticos.md](./16-cenarios-criticos.md) | Mapeamento de 22 casos de borda (`CC-001` a `CC-022`), comportamentos determinísticos, restrições de SO e mitigação. |
| 17 | [17-criterios-de-aceitacao.md](./17-criterios-de-aceitacao.md) | Critérios de aceitação verificáveis (`CA-001` a `CA-054`) em formato *Given/When/Then* rastreados aos requisitos. |
| 18 | [18-estrategia-de-testes.md](./18-estrategia-de-testes.md) | Pirâmide de testes automatizados (unitários, integração SQLite, componentes, E2E Maestro) e checklist físico Android/iOS. |
| 19 | [19-backlog-do-produto.md](./19-backlog-do-produto.md) | Backlog estruturado em Épicos e User Stories priorizadas com MoSCoW, origem do requisito e estimativa relativa. |
| 20 | [20-plano-de-implementacao.md](./20-plano-de-implementacao.md) | Roteiro incremental em 8 etapas de engenharia com escopo, dependências, riscos, entregáveis e critérios de saída. |
| 21 | [21-referencias.md](./21-referencias.md) | Fontes científicas (EFSA, NAM/IOM, ACSM), documentações oficiais (Expo, React Native, FSD, Apple, Android) e apps analisados. |

---

## Convenção de Identificadores e Rastreabilidade

| Prefixo | Categoria | Documento Fonte |
|---|---|---|
| `RF-TRN-XXX` | Requisito Funcional — Treinos e Temporizadores | `03-requisitos-funcionais.md` |
| `RF-HID-XXX` | Requisito Funcional — Hidratação e Lembretes | `03-requisitos-funcionais.md` |
| `RF-CFG-XXX` | Requisito Funcional — Configurações, Perfil e Dados | `03-requisitos-funcionais.md` |
| `RF-HIS-XXX` | Requisito Funcional — Histórico, Calendário e Metas | `03-requisitos-funcionais.md` |
| `RNF-XXX` | Requisito Não Funcional | `04-requisitos-nao-funcionais.md` |
| `RN-XXX` | Regra de Negócio | `05-regras-de-negocio.md` |
| `CC-XXX` | Cenário Crítico / Caso de Borda | `16-cenarios-criticos.md` |
| `CA-XXX` | Critério de Aceitação Verificável | `17-criterios-de-aceitacao.md` |
| `EP-XX` / `US-XXX` | Épico / História de Usuário do Backlog | `19-backlog-do-produto.md` |
| `ETAPA-XX` | Fase Incremental do Plano de Implementação | `20-plano-de-implementacao.md` |
