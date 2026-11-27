# 12 — Diretrizes de UX/UI e Design System

Este documento estabelece a identidade visual unificada, o sistema de tokens semânticos, as regras tipográficas, a ergonomia de uso com uma mão e os padrões de acessibilidade do **HydroTempo**.

---

## 1. Conceito Visual Unificado: *"Precision Flow"*

Para impedir que o aplicativo pareça "um app de academia agressivo colado com um app infantil de gotinha d'água", a direção de arte adota o conceito **Precision Flow**:
- **Estética:** minimalismo funcional esportivo inspirado em relógios esportivos modernos e instrumentos de precisão, combinando superfícies neutras limpas, cantos suavemente arredondados, tipografia geométrica nítida com números tabulares perfeitos e acentos cromáticos vibrantes reservados exclusivamente para **progresso, estado ativo e ações primárias**.
- **Consistência entre módulos:** Cards de Treino e Cards de Hidratação compartilham rigorosamente o mesmo raio de borda, espessura de traço dos anéis de progresso, família de ícones (`lucide-react-native` com `strokeWidth = 2`), escala tipográfica e feedback háptico.

---

## 2. Arquitetura de Tokens Semânticos (`RF-CFG-005`, `RF-CFG-006`)

É **proibido** utilizar valores literais de cores (`#FFFFFF`, `rgba(...)`) diretamente em folhas de estilo de componentes de negócio. Todos os componentes consomem exclusivamente **Tokens Semânticos** providos pelo `ThemeProvider`:

### 2.1. Camadas de Tokens
1. **Primitive Tokens:** escalas brutas de cores (`slate.50..950`, `cobalt.50..950`, `emerald.50..950`, `amber.50..950`, `rose.50..950`).
2. **Semantic Surface & Content Tokens:**
   - `bg.canvas` (fundo raiz da tela — ex.: `#F8FAFC` no Claro / `#090D16` no Escuro)
   - `bg.surface` (cards primários — `#FFFFFF` / `#111827`)
   - `bg.surfaceElevated` (bottom sheets e modais — `#FFFFFF` / `#1E293B`)
   - `bg.subtle` (chips e inputs inativos — `#F1F5F9` / `#1E293B`)
   - `text.primary` (`#0F172A` / `#F8FAFC` — contraste `> 14:1`)
   - `text.secondary` (`#475569` / `#94A3B8` — contraste `>= 4.6:1`)
   - `border.subtle`, `border.strong`
3. **Brand & Domain Tokens (Customizáveis pelo Usuário):**
   - `brand.primary`, `brand.onPrimary`, `brand.primarySoft`
   - `brand.accent`, `brand.onAccent`
   - `hydration.fill`, `hydration.track`, `hydration.onFill`
   - `timer.prep.bg`, `timer.prep.fg`
   - `timer.work.bg`, `timer.work.fg`
   - `timer.rest.bg`, `timer.rest.fg`
   - `timer.transition.bg`, `timer.transition.fg`
   - `timer.done.bg`, `timer.done.fg`
   - `status.success`, `status.warning`, `status.danger`

---

## 3. Tipografia e Legibilidade à Distância

- **Família Tipográfica:** **Inter** (empacotada offline para UI geral) + variante/feature OpenType **`tnum` (`fontVariant: ['tabular-nums']`) obrigatória** em absolutamente todos os cronômetros, contadores de ml/L, percentuais e tabelas.
  - *Por quê?* Sem `tabular-nums`, quando o cronômetro muda de `01:20` para `01:11`, os dígitos "dançam" horizontalmente a cada segundo porque o caractere `1` é mais estreito que o `0`, causando desconforto visual severo.
- **Escala Tipográfica Padronizada:**
  - `timerDisplay`: `76pt – 96pt` (`fontWeight: '800'`, `tabular-nums`, auto-ajustável via `adjustsFontSizeToFit` em orientação retrato/paisagem — legível a **3 metros de distância**).
  - `heroMetric`: `36pt` (`700`, `tabular-nums` — total de água do dia na aba Água).
  - `screenTitle`: `24pt` (`700`).
  - `sectionTitle`: `18pt` (`600`).
  - `body`: `16pt` (`400` / `500`, `lineHeight: 24`).
  - `caption`: `13pt` (`500`, `lineHeight: 18` — nunca usar textos informativos menores que `12pt`).

---

## 4. Espaçamento, Grid e Ergonomia com Uma Mão (`RNF-010`)

- **Unidade Base de Espaçamento (`4pt Grid`):** `xs: 4`, `sm: 8`, `md: 12`, `lg: 16`, `xl: 24`, `2xl: 32`, `3xl: 48`.
- **Raios de Borda:** `sm: 8`, `md: 12` (botões e inputs), `lg: 16` (cards padrão), `xl: 24` (modais e cards hero), `full: 9999` (chips e pílulas).
- **Mapeamento de Zonas de Alcance do Polegar (*Thumb-Friendly Design*):**
  - **Zona Superior (Apenas Visualização):** indicadores visuais grandes (cronômetro gigante no Player, anel de hidratação, gráficos, resumo do mês).
  - **Zona Intermediária:** listas roláveis e cards informativos.
  - **Zona Inferior (*Easy Thumb Zone*):** barra de 5 abas inferiores, fileira de atalhos rápidos de água (1 toque), botões de controle do temporizador (`Pausar/Retomar`, `Avançar`, `+10s`, `+Água`) e botões de confirmação em *Bottom Sheets*.

---

## 5. Uso Inteligente de Ícones vs. Rótulos Textuais

- **Comunicação visual limpa:** ações universais recorrentes utilizam ícones consistentes (`Play`, `Pause`, `SkipForward`, `RotateCcw`, `Lock`, `Star`, `Copy`, `Trash2`, `Droplet`, `Plus`).
- **Prevenção de ambiguidade:** ações potencialmente ambíguas ou destrutivas **sempre** exibem ícone + rótulo curto (ex.: diferenciar *"Reiniciar Etapa"* de *"Reiniciar Treino"*; diferenciar *"Limpar Histórico"* de *"Apagar Tudo"*), além de `accessibilityLabel` descritivo completo para leitores de tela.

---

## 6. Microinterações e Feedback Sensorial

Todas as animações rodam exclusivamente na UI Thread (`react-native-reanimated`) respeitando a preferência de acessibilidade do sistema **`Reduce Motion` (`useReducedMotion()`)**:
1. **Registro de Água:** preenchimento elástico suave (`250ms` cubic-bezier) no anel de progresso + pulso sutil no chip tocado + `Haptics.impactAsync(Light)`.
2. **Batimento de 100% da Meta Diária:** celebração elegante discreta no anel (brilho circular + `Haptics.notificationAsync(Success)`), sem fogos de artifício exagerados nem modais bloqueantes.
3. **Transição de Fase no Timer:** *cross-fade* rápido (`180ms`) da cor semântica de fundo + escala sutil no título da nova etapa, permitindo percepção periférica imediata mesmo sem olhar diretamente para os números.
4. **Bloqueio de Toque (*Touch Lock*):** barra circular de progresso ao redor do cadeado preenchendo durante os `1,5s` de pressão para destravar, dando certeza visual do gesto.
