/** Route entry points of the Focus (Pomodoro) module. */
import { CompanionPage } from '@/pages/focus-companion/CompanionPage';
import { FocusHistoryPage } from '@/pages/focus-history/FocusHistoryPage';
import { FocusStatsPage } from '@/pages/focus-stats/FocusStatsPage';
import { FocusTasksPage } from '@/pages/focus-tasks/FocusTasksPage';
import { FocusSettingsPage } from '@/pages/settings/FocusSettingsPage';
import { FocusPage } from './FocusPage';

export const FocusTabPage = FocusPage;
export const FocusStatsRoute = FocusStatsPage;
export const FocusHistoryRoute = FocusHistoryPage;
export const FocusTasksRoute = FocusTasksPage;
export const FocusCompanionRoute = CompanionPage;
export const FocusSettingsRoute = FocusSettingsPage;
