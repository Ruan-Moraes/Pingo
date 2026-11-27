# 21 — Referências Científicas, Técnicas e de Produto

Este documento consolida todas as fontes científicas, diretrizes oficiais de saúde/esporte, documentações técnicas de plataforma e aplicativos de mercado utilizados na fundamentação do **HydroTempo**.

---

## 1. Fontes Científicas e Diretrizes de Hidratação

1. **EFSA — European Food Safety Authority (2010).** *Scientific Opinion on Dietary Reference Values for water.* EFSA Panel on Dietetic Products, Nutrition, and Allergies (NDA). EFSA Journal 2010; 8(3):1459.
   - **Uso no projeto:** Fundamentação da Ingestão Adequada Total de Água (`2,5 L/dia` homens; `2,0 L/dia` mulheres) e da proporção média de **~20% proveniente de alimentos sólidos vs. ~80% proveniente de líquidos** (`RN-009`).
2. **NAM / IOM — Institute of Medicine / National Academy of Medicine (2004).** *Dietary Reference Intakes for Water, Potassium, Sodium, Chloride, and Sulfate.* Washington, DC: The National Academies Press.
   - **Uso no projeto:** Fundamentação complementar das faixas de ingestão total e líquida para adultos (`3,7 L` total / `~3,0 L` líquidos para homens; `2,7 L` total / `~2,2 L` líquidos para mulheres) e variações por faixa etária (`RN-009`).
3. **ACSM — American College of Sports Medicine (2007; reafirmado em diretrizes clínicas subsequentes).** Sawka MN, Burke LM, Eichner ER, Maughan RJ, Montain SJ, Stachenfeld NS. *American College of Sports Medicine Position Stand: Exercise and Fluid Replacement.* Medicine & Science in Sports & Exercise, 39(2), 377–390.
   - **Uso no projeto:** Fundamentação das diretrizes de pré-hidratação (`~500 ml` cerca de 2h antes do exercício), faixas típicas de taxa de sudorese (`0,4 a 1,2+ L/h`), reposição proporcional à duração do exercício (`RN-011`, `RF-HID-013`) e recomendação informativa sobre eletrólitos em atividades contínuas `> 60 minutos`.
4. **WHO — World Health Organization (2020).** *WHO Guidelines on Physical Activity and Sedentary Behaviour.* Geneva: World Health Organization.
   - **Uso no projeto:** Referência para sugestão padrão de meta de tempo semanal de atividade física (`150 a 300 minutos/semana` de atividade aeróbica moderada — `RF-HIS-001`).

---

## 2. Documentações Técnicas Oficiais e Padrões de Arquitetura

1. **Expo Documentation (Expo SDK Oficial):**
   - *Expo Router (File-based routing & Typed Routes):* https://docs.expo.dev/router/introduction/
   - *Expo SQLite (JSI Sync/Async API & WAL):* https://docs.expo.dev/versions/latest/sdk/sqlite/
   - *Expo Audio (`setAudioModeAsync`, `duckOthers`, `enableBackgroundPlayback`):* https://docs.expo.dev/versions/latest/sdk/audio/
   - *Expo Speech (Offline TTS & `getAvailableVoicesAsync`):* https://docs.expo.dev/versions/latest/sdk/speech/
   - *Expo Notifications (Categories, Action Buttons, Channels & Scheduling):* https://docs.expo.dev/versions/latest/sdk/notifications/
   - *Expo Background Task (`BGTaskScheduler` & `WorkManager`):* https://docs.expo.dev/versions/latest/sdk/background-task/
   - *Expo Development Builds & Config Plugins:* https://docs.expo.dev/develop/development-builds/introduction/
2. **Feature-Sliced Design (FSD v2.1 Official Specification):**
   - *Layers, Slices, Segments & Public API:* https://feature-sliced.design/docs/get-started/overview
   - *Integration with App Router / File-based Routing:* https://feature-sliced.design/docs/guides/tech/with-nextjs
3. **Drizzle ORM Documentation:**
   - *Drizzle with Expo SQLite & Bundled Migrations:* https://orm.drizzle.team/docs/get-started-sqlite#expo-sqlite
4. **Apple Developer Documentation (iOS Guidelines & Constraints):**
   - *UNUserNotificationCenter (Limite do sistema de 64 notificações locais pendentes por app):* https://developer.apple.com/documentation/usernotifications/unusernotificationcenter
   - *Configuring Background Execution Modes (`audio`):* https://developer.apple.com/documentation/xcode/configuring-background-execution-modes
   - *Human Interface Guidelines — Accessibility & Touch Targets:* https://developer.apple.com/design/human-interface-guidelines/accessibility
5. **Android Developers Documentation & Google Play Policies:**
   - *Schedule exact alarms & Android 14+ behavior changes (`USE_EXACT_ALARM` / `SCHEDULE_EXACT_ALARM`):* https://developer.android.com/about/versions/14/changes/schedule-exact-alarms
   - *Optimize for Doze and App Standby:* https://developer.android.com/training/monitoring-device-state/doze-standby
   - *Manage Audio Focus on Android:* https://developer.android.com/media/optimize/audio-focus
6. **W3C — Web Content Accessibility Guidelines (WCAG 2.2):**
   - *Contrast (Minimum) 1.4.3, Non-text Contrast 1.4.11, Use of Color 1.4.1 & Target Size 2.5.8:* https://www.w3.org/TR/WCAG22/

---

## 3. Aplicativos de Referência Analisados

### Categoria Interval Timer
- **Interval Timer — HIIT Workouts** *(Dreamspark — Apple App Store / Google Play Store)*
- **Seconds Interval Timer** *(Runloop Ltd — Apple App Store / Google Play Store)*
- **Tabata Timer: Interval Timer Workout Timer HIIT** *(AxiomMobile — Google Play Store / Apple App Store)*
- **SmartWOD Timer — WOD Clock for CrossFit & HIIT** *(SmartWOD — Apple App Store / Google Play Store)*

### Categoria Drink Water Reminder
- **Water Drink Reminder — Hydration & Water Tracker** *(Leap Fitness Group — Google Play Store)*
- **WaterMinder — Water Tracker & Reminder** *(Funn Media — Apple App Store / Google Play Store)*
- **Hydro Coach — Drink Water Reminder** *(Codium App Ideas — Google Play Store / Apple App Store)*
