// Test helpers only (imported by *.spec.ts files, never by the app).
import { getDemoLesson } from '../demo/demo-lessons';
import { BarrierType, Lesson } from '../shared/models';
import { LessonFlowService } from './lesson-flow.service';

/**
 * Answers the whole quiz of the current bite (v2.2), or its single check question for a lesson
 * without quizzes. With `wrongFirst`, the first answer is a wrong one (with that barrier if given).
 */
export function answerQuiz(flow: LessonFlowService, wrongFirst?: true | BarrierType): void {
  let first = true;
  for (let i = 0; i < 20 && (flow.phase() === 'check' || flow.phase() === 'answered'); i++) {
    if (flow.phase() === 'answered') {
      flow.nextQuestion();
      continue;
    }
    const q = flow.question()!;
    if (first && wrongFirst) {
      const wanted = q.options.find((o) => o.barrier && (wrongFirst === true || o.barrier === wrongFirst));
      flow.answer((wanted ?? q.options.find((o) => o.barrier)!).id);
    } else {
      flow.answer(q.correctOptionId);
    }
    first = false;
  }
}

/** Reads, answers the whole quiz right, and goes to the next bite. */
export function passBite(flow: LessonFlowService): void {
  flow.startCheck();
  answerQuiz(flow);
  flow.next();
}

/** A demo lesson without quizzes: the loop as before v2.2 (one question per bite). Still supported. */
export function singleQuestionLesson(id: string): Lesson {
  const lesson = getDemoLesson(id)!;
  return {
    ...lesson,
    sections: lesson.sections.map((section) => {
      const copy = { ...section };
      delete copy.quiz;
      return copy;
    }),
  };
}
