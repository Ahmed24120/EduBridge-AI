import { Routes } from '@angular/router';
import { Home } from './pages/home/home';
import { lessonGuard } from './pages/lesson/lesson-guard';
import { LessonPage } from './pages/lesson/lesson-page';
import { Start } from './pages/start/start';

export const routes: Routes = [
  { path: '', component: Home, title: 'EduBridge AI · Find where the lesson stops making sense' },
  { path: 'start', component: Start, title: 'Start a lesson · EduBridge AI' },
  { path: 'lesson', component: LessonPage, canActivate: [lessonGuard], title: 'Lesson · EduBridge AI' },
  { path: '**', redirectTo: '' },
];
