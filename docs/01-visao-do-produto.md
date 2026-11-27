# 01 — Visão do Produto

## 1. Declaração de Visão

Para praticantes de atividades físicas e pessoas que buscam construir hábitos consistentes de saúde sem abrir mão da privacidade, o **HydroTempo** é um assistente pessoal mobile **100% offline** que une um **temporizador de treinos intervalados de alta precisão** e um **sistema inteligente de acompanhamento de hidratação**. Diferentemente de aplicativos fragmentados, cheios de anúncios invasivos, assinaturas obrigatórias ou dependentes de contas na nuvem, o **HydroTempo** integra ritmo de exercício e reposição hídrica em uma única experiência fluida, personalizável e cientificamente fundamentada.

---

## 2. O Problema

Atualmente, quem treina regularmente (HIIT, Tabata, calistenia, musculação, pular corda, corrida ou alongamento) enfrenta três problemas recorrentes no ecossistema mobile:

1. **Fragmentação de ferramentas e contexto:** o usuário precisa alternar entre um aplicativo de *Interval Timer* e outro de *Drink Water Reminder*. O app de água envia notificações inconvenientes no meio de uma série intensa de treino, não sabe que o usuário acabou de treinar por 60 minutos (aumentando sua perda hídrica por suor) e exige duplicar dados de perfil (peso, idade, rotina) em dois lugares.
2. **Monetização predatória e barreiras artificiais:** os líderes de mercado bloqueiam funções básicas — como salvar mais de um treino personalizado, reutilizar um timer já criado, cadastrar recipientes customizados ou consultar o histórico — atrás de assinaturas recorrentes ou exibem anúncios em tela cheia com áudio logo após finalizar um treino ou registrar um copo d'água.
3. **Fragilidade offline e violação de privacidade:** diversos aplicativos exigem login social, enviam dados biométricos e de rotina para servidores de terceiros, embutem SDKs de rastreamento publicitário e falham em academias no subsolo, parques sem sinal ou modo avião.

---

## 3. A Solução Unificada (Não "Dois Apps em Um")

O **HydroTempo** nasce com arquitetura e design concebidos desde o primeiro dia como **um único produto coeso**:

- **Fonte Única de Verdade do Perfil (`RF-CFG-002`):** peso, sexo biológico, idade, rotina de vigília (acordar/dormir) e nível de atividade são configurados uma única vez e alimentam tanto o cálculo basal de hidratação quanto os ajustes dinâmicos em dias de treino.
- **Consciência Mútua de Contexto (`RF-HID-012`, `RF-HID-013`):**
  - Quando uma sessão de treino entra em execução, os lembretes comuns de água são **automaticamente suprimidos durante as fases de preparação e trabalho**, evitando distrações sonoras ou visuais no meio do esforço.
  - Durante os **intervalos de descanso entre séries ou blocos**, o player de treino oferece um botão discreto de **1 toque para registrar um gole/recipiente de água** sem sair do cronômetro.
  - Ao concluir um treino, o sistema sugere (ou aplica conforme preferência do usuário) um **adicional de reposição hídrica proporcional à duração efetiva da sessão**, fundamentado nas diretrizes do *American College of Sports Medicine (ACSM)*.
- **Identidade Visual, Navegação e Histórico Centralizados (`RF-CFG-005`, `RF-HIS-004`):** um único Design System baseado em tokens semânticos, uma tela inicial consolidada ("Hoje") e um calendário unificado que revela instantaneamente a consistência entre movimento e hidratação.

---

## 4. Princípios Inegociáveis do Produto

1. **100% Offline-First e Zero-Network:** nenhuma requisição HTTP/WebSocket, nenhum servidor, nenhuma conta, nenhum rastreador. Todo processamento, síntese de voz, banco de dados e backup ocorre localmente no dispositivo.
2. **Fricção Mínima nas Ações Diárias:** iniciar um treino favorito ou registrar um copo d'água deve exigir **no máximo 1 a 2 toques** a partir da abertura do app (ou 1 toque direto na notificação para hidratação).
3. **Precisão Determinística:** temporizadores nunca dependem de `setInterval` ingênuos em JavaScript; todo cálculo de tempo baseia-se em timestamps absolutos/monotônicos e reconciliação de estado.
4. **Personalização Profunda com Bons Padrões:** o app funciona imediatamente após 30 segundos de onboarding (ou mesmo pulando todas as etapas), mas oferece controle granular de cores, sons, voz, blocos, recipientes e regras para usuários avançados.
5. **Transparência Científica e Técnica:** fórmulas de hidratação diferenciam claramente *água total (alimentos + líquidos)* de *ingestão de líquidos*, apresentando estimativas configuráveis — nunca prescrições médicas. Limitações impostas pelo iOS e Android são tratadas com engenharia honesta e comunicadas claramente ao usuário.

---

## 5. Personas Principais

### Persona 1 — Lucas, 28 anos (Praticante de Treino Híbrido: Calistenia, Corda e HIIT)
- **Rotina:** treina 5x por semana em casa ou no parque (ex.: 30 min de corda + 15 min de calistenia + 15 min de mobilidade), ouvindo música no fone Bluetooth e com o celular apoiado no chão a 2 metros de distância.
- **Necessidades:** precisa enxergar de longe em qual fase está (cores de fundo vibrantes e dígitos gigantes), ouvir avisos por voz que baixem suavemente o volume da música (*audio ducking*) sem travar o player externo, montar treinos compostos por blocos distintos e registrar a água que bebe na garrafa de 750 ml durante os descansos.
- **Frustrações atuais:** apps que travam o Spotify, que apagam a tela no meio do treino ou que cobram assinatura para salvar treinos com múltiplos blocos.

### Persona 2 — Mariana, 34 anos (Profissional em Home Office e Corrida/Funcional)
- **Rotina:** passa o dia trabalhando concentrada, esquece de beber água por horas e faz 30–40 minutos de treino funcional/alongamento no fim da tarde. Dorme à 00:30 e acorda às 07:30.
- **Necessidades:** lembretes de hidratação inteligentes que respeitem seu horário real de sono (inclusive quando passa da meia-noite), atalho rápido na notificação para registrar sua caneca de 300 ml sem abrir o app e um calendário limpo para acompanhar suas metas semanais de saúde.
- **Frustrações atuais:** apps de água com anúncios barulhentos a cada registro, lembretes que continuam tocando depois que ela já bateu 100% da meta e metas calculadas sem explicar de onde veio o número.

### Persona 3 — Roberto, 51 anos (Foco em Saúde Preventiva, Caminhada Intervalada e Mobilidade)
- **Rotina:** realiza sessões diárias de caminhada intervalada e alongamento guiado, prefere interface limpa, letras grandes, alto contraste e sem necessidade de criar conta ou lidar com menus confusos.
- **Necessidades:** onboarding simples, botões grandes operáveis com uma mão, avisos claros por voz em português e backup local simples caso troque de aparelho.

---

## 6. Escopo Estratégico da Versão 1.0 (Resumo)

### Dentro do Escopo (v1.0)
- Gerenciamento completo de treinos personalizados compostos por múltiplos blocos sequenciais, templates offline e temporizador avulso rápido (*Quick Timer*).
- Execução determinística de temporizadores em primeiro plano, segundo plano e tela bloqueada, com orientação por voz offline (TTS), alertas sonoros locais, vibração e *audio ducking*.
- Meta diária de hidratação manual ou calculada cientificamente (EFSA/NAM + ajuste de treino ACSM), recipientes personalizados e registro rápido no app e via ações de notificação.
- Motor local de lembretes de hidratação com janela deslizante segura para iOS/Android, horários silenciosos e integração automática com sessões de treino ativas.
- Histórico unificado, calendário interativo acessível, metas configuráveis com *streaks* e dias de descanso programado, e estatísticas locais.
- Perfil único, suporte completo a **pt-BR, en-US e es-ES**, unidades independentes (`kg`/`lb`, `ml`/`L`/`US fl oz`), temas dinâmicos com paletas e cores customizáveis, e backup/exportação 100% offline.

### Fora do Escopo desta Versão (*Won't Have* em v1.0)
- Contas em nuvem, sincronização automática entre múltiplos dispositivos via servidor ou login social (viola a premissa 100% offline).
- Apps nativos dedicados para smartwatches (Apple Watch `watchOS` independente e Wear OS) — previsto apenas como evolução futura opcional pós-v1.0.
- Integração com Apple Health / Google Health Connect na v1.0 (mantido fora do MVP principal para priorizar estabilidade multiplataforma pura, documentado como evolução futura modular).
- Reconhecimento de exercícios por câmera/IA ou contagem de passos por GPS contínuo.

---

## 7. Indicadores de Qualidade do Produto (Métricas Locais de Sucesso UX/Engenharia)

Como o aplicativo não coleta telemetria externa (`RNF-007`), o sucesso do produto é validado por métricas objetivas de engenharia e usabilidade nos testes de aceitação:

- **Tempo para registrar água:** `<= 2 segundos` (1 toque na Home, na aba Hidratação, no descanso do treino ou na ação da notificação).
- **Tempo para iniciar um treino favorito/recente:** `<= 3 segundos` (1 toque na Home ou lista de Treinos).
- **Precisão temporal do motor de treino:** deriva acumulada `< ±100 ms` em uma sessão contínua de 60 minutos, mesmo alternando entre apps e tela bloqueada.
- **Autonomia e leveza:** cold start `< 1,5 s` em aparelhos intermediários e zero tráfego de rede auditável em modo avião permanente.
