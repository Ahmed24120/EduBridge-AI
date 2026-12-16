import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ResumeStore } from '../../core/resume-store';
import { LessonFlowService } from '../../flow/lesson-flow.service';

/** /lesson needs a lesson in progress; otherwise go to the start screen. */
export const lessonGuard: CanActivateFn = () => {
  const flow=inject(LessonFlowService);
  if (flow.lesson()) return true;
  const point=inject(ResumeStore).load();
  if (!point) return inject(Router).parseUrl('/start');
  flow.resume(point);
  return true;
};
