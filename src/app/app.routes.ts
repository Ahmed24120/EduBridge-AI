import { Routes } from '@angular/router';

// Every screen is loaded on demand (they hold Zod and the demo lessons),
// and preloaded right after the home page (see app.config.ts), so the demo never waits on them.
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
    title: 'Learn · EduBridge AI',
  },
  {
    path: 'start',
    loadComponent: () => import('./pages/start/start').then((m) => m.Start),
    title: 'Start a lesson · EduBridge AI',
  },
  {
    path: 'lesson',
    loadChildren: () => import('./pages/lesson/lesson.routes').then((m) => m.LESSON_ROUTES),
  },
  {
    path: 'chat',
    loadComponent: () => import('./pages/chat/chat-page').then(m => m.ChatPage),
    title: 'EduBridge AI Chat',
  },
  {
    path: 'insights',
    loadComponent: () => import('./pages/insights/insights-page').then((m) => m.InsightsPage),
    title: 'Insights · EduBridge AI',
  },
  // v2.1: "Map" became "Insights"; old links still work.
  { path: 'map', redirectTo: 'insights' },
  {
    path: 'review',
    loadComponent: () => import('./pages/review/review-hub').then((m) => m.ReviewHub),
    title: 'Review · EduBridge AI',
  },
  {
    path: 'review/questions',
    loadComponent: () => import('./pages/review/practice-page').then((m) => m.PracticePage),
    title: 'Practise my questions · EduBridge AI',
  },
  {
    path: 'words',
    loadComponent: () => import('./pages/words/words-page').then((m) => m.WordsPage),
    title: 'Words · EduBridge AI',
  },
  {
    path: 'words/review',
    loadComponent: () => import('./pages/words/review-page').then((m) => m.ReviewPage),
    title: 'Review my words · EduBridge AI',
  },
  {
    path: 'settings',
    loadComponent: () => import('./pages/settings/settings-page').then((m) => m.SettingsPage),
    title: 'Settings · EduBridge AI',
  },
  { path: '**', redirectTo: '' },
];
