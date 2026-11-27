# Redesign v2 — mapa protótipo → app

Fonte visual: `docs/redesign/prototype/` (abrir `index.html` num servidor local). Tokens em `src/shared/theme/tokens.ts` (`tokens.c`) e escala em `src/shared/theme/scale.ts`. Componentes em `src/shared/ui/kit/`.

| Tela (protótipo) | Função no protótipo | Arquivo no app |
|---|---|---|
| Hoje | `SCREENS.today`, folhas `custom`, `bev`, `rem` | `src/pages/today-overview/*` |
| Treinos | `SCREENS.workouts`, folha `quick` | `src/pages/workouts-list/WorkoutsListPage.tsx`, `QuickTimerSheet.tsx` |
| Detalhe / Editor | `SCREENS.workout`, `SCREENS.editor` | `WorkoutDetailPage.tsx`, `WorkoutEditorPage.tsx` |
| Player / Resumo | `SCREENS.player`, folha `pend`, `SCREENS.summary` | `src/pages/workout-player/*` |
| Histórico | `SCREENS.history`, `calView`, `trendView`, folha `retro` | `src/pages/history-analytics/*` |
| Ajustes | `SCREENS.settings`, `settings.js` | `src/pages/settings/*` |
| Recipientes | `SCREENS.containers`, folha `cedit` | `src/pages/hydration-dashboard/ContainersPage.tsx` |

Decisões:
- 4 abas (Hoje, Treinos, Histórico, Ajustes). A rota `/(tabs)/hydration` redireciona para Hoje; lembretes e recipientes ficam em Ajustes › Hidratação.
- Notificações do app usam a "ilha" (`IslandProvider` + `IslandHost`); o player monta o próprio host por ser modal nativo.
- Meta "Automática" acompanha o perfil: salvar o perfil recalcula a meta quando o modo é CALCULATED.
- Previsão do tempo: adiada (termos da MET Norway pedem proxy para apps móveis).
