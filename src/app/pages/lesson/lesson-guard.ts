import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';

/** /lesson needs a lesson in progress; otherwise go to the start screen. */
export const lessonGuard: CanActivateFn = () =>
  inject(LessonFlowService).lesson() ? true : inject(Router).parseUrl('/start');
