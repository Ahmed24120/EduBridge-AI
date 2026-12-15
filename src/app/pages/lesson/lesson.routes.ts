import { Routes } from '@angular/router';
import { lessonGuard } from './lesson-guard';
import { LessonPage } from './lesson-page';

export const LESSON_ROUTES: Routes = [
  { path: '', component: LessonPage, canActivate: [lessonGuard], title: 'Lesson · EduBridge AI' },
];
