import { Routes } from '@angular/router';
import { Home } from './pages/home/home';

// Start, lesson and map screens are loaded on demand (they hold Zod and the demo lessons),
// and preloaded right after the home page (see app.config.ts), so the demo never waits on them.
export const routes: Routes = [
  { path: '', component: Home, title: 'EduBridge AI · Find where the lesson stops making sense' },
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
    path: 'map',
    loadComponent: () => import('./pages/map/map-page').then((m) => m.MapPage),
    title: 'Your barrier map · EduBridge AI',
  },
  {
    path: 'words',
    loadComponent: () => import('./pages/words/words-page').then((m) => m.WordsPage),
    title: 'Words · EduBridge AI',
  },
  {
    path: 'settings',
    loadComponent: () => import('./pages/settings/settings-page').then((m) => m.SettingsPage),
    title: 'Settings · EduBridge AI',
  },
  { path: '**', redirectTo: '' },
];
