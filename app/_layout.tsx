// Must load first: defines the background task that handles reminder buttons with the app closed.
import '@/app/bootstrap/notificationTask';
import React from 'react';
import { AppRootProvider } from '@/app/providers/AppRootProvider';

export default function RootLayout() {
  return <AppRootProvider />;
}
