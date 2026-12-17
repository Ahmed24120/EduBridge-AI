import addingFractions from '../../assets/demo/adding-fractions.json';
import waterCycle from '../../assets/demo/water-cycle.json';
import photosynthesisAr from '../../assets/demo/photosynthesis-ar.json';
import { Lesson, parseLesson } from '../shared/models';

/**
 * Demo mode: lessons written by the team, bundled into the app (no network needed).
 * They go through the same schema as LLM output, so the UI only ever sees valid lessons.
 */
export const RAW_DEMO_LESSONS: readonly unknown[] = [waterCycle, addingFractions, photosynthesisAr];

export const DEMO_LESSONS: readonly Lesson[] = RAW_DEMO_LESSONS.flatMap((raw) => {
  const result = parseLesson(raw);
  if (result.ok) {
    return [result.value];
  }
  console.error('A demo lesson is invalid and was skipped:', result.error);
  return [];
});

export function getDemoLesson(id: string): Lesson | undefined {
  return DEMO_LESSONS.find((lesson) => lesson.id === id);
}
