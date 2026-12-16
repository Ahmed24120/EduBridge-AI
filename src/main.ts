import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { resetOffline, resetOfflineRequested } from './app/core/reset-offline';

// Emergency exit of the offline mode: handled before the app starts (see reset-offline.ts).
if (resetOfflineRequested(location.search)) {
  void resetOffline().finally(() => location.replace('/'));
} else {
  bootstrapApplication(App, appConfig).catch((err) => console.error(err));
}
