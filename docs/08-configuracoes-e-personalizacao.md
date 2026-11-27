# 08 — Configurações Gerais e Personalização

As configurações constituem um pilar central do **HydroTempo** (`RF-CFG-001` a `RF-CFG-012`). Este documento define a arquitetura de informação da área de ajustes, a experiência de utilização, a internacionalização, o motor de aparência e a gestão offline de dados.

---

## 1. Arquitetura de Informação das Configurações

Para evitar listas intermináveis e confusas, a tela de **Configurações** é organizada em **6 seções semânticas claras**, cada uma exibindo o resumo do valor atual (*subtitle preview*) antes mesmo de entrar na sub-tela:

1. **Perfil e Rotina (`RF-CFG-002`)**
   - Nome (opcional), Sexo, Peso, Idade/Ano de nascimento, Nível de atividade física basal.
   - Rotina diária: Horário habitual de acordar, Horário habitual de dormir e Regra de virada do dia lógico (`Automática pós-sono` vs. `Meia-noite 00:00`).
2. **Aparência e Cores (`RF-CFG-005`, `RF-CFG-006`)**
   - Modo de Tema (`Automático`, `Claro`, `Escuro`).
   - Paleta do Aplicativo (Paletas predefinidas + Cor principal e Cor de destaque customizadas).
   - Cores das Fases do Temporizador (`Preparação`, `Trabalho`, `Descanso`, `Transição`, `Concluído`) com pré-visualização em tempo real do card do Timer.
   - Cor temática dos Indicadores de Hidratação.
3. **Idioma e Unidades (`RF-CFG-003`, `RF-CFG-004`)**
   - Idioma (`Automático do Sistema`, `Português (Brasil)`, `English`, `Español`).
   - Unidade de Peso (`Quilogramas — kg`, `Libras — lb`).
   - Unidade de Volume (`Mililitros — ml`, `Litros — L`, `Onças Fluidas — US fl oz`).
   - Primeiro dia da semana no calendário (`Domingo` ou `Segunda-feira` — padrão regional automático editável).
4. **Sons, Voz e Notificações (`RF-CFG-007`, `RF-CFG-008`)**
   - Status de Permissões do Sistema e Diagnóstico Offline (Notificações, Alarmes Exatos Android, Voz Offline TTS).
   - Orientação por Voz (Ativar/Desativar, Idioma/Voz local instalada, Velocidade da fala, Eventos falados, Contagem regressiva, Botão *Testar Voz*).
   - Sons de Treino e Coexistência com Música (*Duck Others*, *Mix With Others*, *Só Vibração*, Pré-escuta de pacotes sonoros, Volume relativo).
   - Lembretes e Sons de Hidratação (Estratégia, Frequência, Horários silenciosos, Som com pré-escuta, Botões rápidos da notificação, Parar ao atingir 100%).
5. **Padrões dos Módulos e Integração (`RF-TRN-011`, `RF-HID-012`, `RF-HID-013`, `RF-HIS-001`)**
   - Padrões Globais de Treino (Preparação padrão, Descanso padrão, *Keep Awake*, *Touch Lock*, Comportamento de fim de bloco).
   - Metas de Exercício e Dias de Descanso Programado.
   - Meta de Hidratação, Recipientes Personalizados e Regras de Integração Treino × Água (taxa de reposição ACSM, supressão durante esforço).
   - Restaurar apenas configurações padrão (sem apagar treinos ou histórico).
6. **Dados, Backup e Privacidade (`RF-CFG-009`, `RF-CFG-010`, `RF-CFG-011`)**
   - Criar Backup Completo Local (`.hydrotempo-backup.json`) e indicador da data do último backup manual realizado.
   - Restaurar / Importar Backup Local.
   - Exportar Histórico (`CSV` ou `JSON`).
   - Limpeza Seletiva de Histórico / Limpeza Completa (*Factory Reset*).
   - Selo de Transparência Offline (*"100% Offline • Nenhum dado sai deste aparelho"*), Versão do App e Esquema do Banco.

---

## 2. Internacionalização (`i18n` e `l10n` — `RF-CFG-003`)

### 2.1. Escopo Completo da Localização
A mudança de idioma (automática via `expo-localization` ou manual no seletor) reflete instantaneamente, sem reiniciar o app, sobre **9 superfícies**:
1. **Textos estáticos e dinâmicos de UI** (chaves tipadas via TypeScript no `i18next`, impedindo chaves inexistentes em tempo de compilação!).
2. **Pluralização gramatical (`one` / `other`):** ex.: `1 série restante` vs. `4 séries restantes` / `1 set left` vs. `4 sets left`.
3. **Notificações locais agendadas:** ao trocar o idioma manualmente, o `ReminderReconciler` reescreve imediatamente os títulos, corpos e rótulos dos botões de ação (`+250 ml`, `Adiar 30m` -> `Snooze 30m` -> `Posponer 30m`) de todas as notificações pendentes!
4. **Orientação por voz (TTS):** seleciona automaticamente a melhor voz local instalada correspondente ao idioma escolhido (`pt-BR`, `en-US`, `es-ES`), permitindo ao usuário sobrescrever caso prefira outra variante (ex.: interface em inglês e voz em português).
5. **Templates iniciais de treino e recipientes:** usam chaves semânticas ou são traduzidos caso não tenham sido renomeados manualmente pelo usuário.
6. **Datas e nomes de meses/dias da semana no Calendário:** formatados via API `Intl.DateTimeFormat` nativa do Hermes.
7. **Formato de horários (`24h` vs `12h AM/PM`):** respeita o padrão do sistema operacional/locale (ou escolha do usuário).
8. **Números e separadores decimais:** ex.: `1,5 L` (`pt-BR` / `es-ES`) vs. `1.5 L` (`en-US`) via `Intl.NumberFormat`.
9. **Arquivos CSV exportados:** cabeçalhos localizados (ou canônicos em inglês com opção), mantendo timestamps ISO padronizados.

---

## 3. Sistema de Aparência, Paletas e Cores (`RF-CFG-005`, `RF-CFG-006`)

### 3.1. Paletas Predefinidas Curadas
Para garantir beleza imediata com 1 toque, o aplicativo inclui **5 paletas harmonizadas** para modos Claro e Escuro:
1. **Hydro Cobalt *(Padrão)*:** Azul oceano energético (`#0284C7` / `#38BDF8`) + Destaque Esmeralda/Ciano — equilibra perfeitamente frescor de água e foco esportivo.
2. **Pulse Emerald:** Verde performance (`#059669` / `#34D399`) + Destaque Azul Ciano.
3. **Kinetic Amber:** Laranja coral atlético (`#EA580C` / `#FB923C`) + Destaque Azul Água.
4. **Violet Flow:** Índigo/Violeta moderno (`#6D28D9` / `#A78BFA`) + Destaque Turquesa.
5. **High-Contrast Pro:** Alto contraste máximo (Preto puro `#000000` / Branco puro `#FFFFFF` com acentos Amarelo Solar e Ciano) — ideal para baixa visão, sol forte ao ar livre e telas OLED.

### 3.2. Cores Padrão dos Estados do Temporizador (Customizáveis)
| Estado do Timer | Cor Semântica Padrão (Modo Escuro / Claro) | Ícone Associado | Significado Visual |
|---|---|---|---|
| **Preparação (`PREP`)** | Âmbar Vibrante (`#D97706` / `#F59E0B`) | Ampulheta / Raio | Atenção, posicione-se |
| **Trabalho (`WORK`)** | Verde Esmeralda Intenso (`#059669` / `#10B981`) ou Coral | Chama / Play | Ação ativa em curso |
| **Descanso (`REST`)** | Azul Hydro Calmo (`#0284C7` / `#0EA5E9`) | Pausa / Gota | Recuperação respiratória e hidratação |
| **Transição de Bloco (`TRANSITION`)** | Roxo / Índigo (`#7C3AED` / `#8B5CF6`) | Setas de Troca | Mudança de equipamento/modalidade |
| **Conclusão (`DONE`)** | Dourado / Turquesa Vitória (`#0D9488`) | Troféu / Check | Sessão cumprida |

---

## 4. Gerenciamento Offline de Dados e Backup (`RF-CFG-009` a `RF-CFG-011`)

### 4.1. Fluxo de Exportação e Importação Sem Internet
- **Exportar Backup Completo:** serializa todas as tabelas SQLite em JSON estruturado, calcula hash `SHA-256` local (`expo-crypto`), grava em diretório temporário do cache com nome legível `hydrotempo-backup-YYYY-MM-DD.json` e invoca o menu nativo do sistema (`expo-sharing` / *Save to Files* no iOS / *Storage Access Framework* no Android) para o usuário salvar na pasta Documentos, pendrive USB-C ou transferir via AirDrop/Quick Share.
- **Importar Backup:** abre seletor nativo (`expo-document-picker` com `copyToCacheDirectory: true`), executa o pipeline de 4 barreiras da `RN-027` (Magic Header -> Versão -> SHA-256 -> Schema Zod), exibe um **Resumo Pré-Restauração** (*"Backup de 25/11/2026: 8 treinos, 6 recipientes, 142 dias de histórico"*) e solicita confirmação antes da transação atômica.
- **Lembrete Gentil de Backup Local:** como o app é 100% offline, a cada `30 dias` de uso ativo sem backup exportado, um card discreto e dispensável dentro da aba Configurações lembra o usuário de salvar uma cópia local de segurança.
