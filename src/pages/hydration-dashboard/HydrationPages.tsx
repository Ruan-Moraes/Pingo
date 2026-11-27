import { Redirect } from 'expo-router';
import React from 'react';

/**
 * Hydration module, design system v2.
 * The old "Água" tab was merged into Hoje (ring, records, quick-log bar); its settings moved to
 * Ajustes › Hidratação. The route stays so old links keep working.
 */
export function HydrationPage() {
  return <Redirect href="/" />;
}
export { ContainersManagePage } from './ContainersPage';
export { HydrationSettingsPage as HydrationRemindersPage } from '@/pages/settings/HydrationSettingsPage';
