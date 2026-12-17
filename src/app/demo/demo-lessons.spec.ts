import { BARRIER_TYPES, Question, parseLesson } from '../shared/models';
import { DEMO_LESSONS, RAW_DEMO_LESSONS, getDemoLesson } from './demo-lessons';

describe('demo lessons', () => {
  it('every demo file passes the step 3 schema', () => {
    for (const raw of RAW_DEMO_LESSONS) {
      const result = parseLesson(raw);
      expect(result.ok ? 'valid' : result.error).toBe('valid');
    }
    expect(DEMO_LESSONS.length).toBe(RAW_DEMO_LESSONS.length);
  });

  it('has 3 demo lessons (two in English, one in Arabic) with unique ids', () => {
    const ids = DEMO_LESSONS.map((l) => l.id);
    expect(ids).toEqual(['water-cycle', 'adding-fractions', 'photosynthesis-ar']);
    expect(getDemoLesson('photosynthesis-ar')?.language).toBe('ar');
    expect(getDemoLesson('adding-fractions')?.title).toContain('fractions');
    expect(getDemoLesson('unknown')).toBeUndefined();
  });

  for (const lesson of DEMO_LESSONS) {
    describe(lesson.title, () => {
      it('has an adaptation for all 4 barrier types in every section', () => {
        for (const section of lesson.sections) {
          for (const type of BARRIER_TYPES) {
            expect(section.adaptations[type]?.type, `${section.id} ${type}`).toBe(type);
          }
        }
      });

      it('has LANGUAGE translations into the two other languages', () => {
        for (const section of lesson.sections) {
          const langs = section.adaptations.LANGUAGE?.translations.map((t) => t.lang).sort();
          expect(langs, section.id).toEqual(['ar', 'en', 'fr'].filter((l) => l !== lesson.language));
        }
      });

      it('has at least 2 re-check questions per section (one per new strategy)', () => {
        for (const section of lesson.sections) {
          expect(section.recheck.length, section.id).toBeGreaterThanOrEqual(2);
        }
      });

      it('links wrong answers to every barrier type somewhere in the lesson', () => {
        const questions: Question[] = lesson.sections.flatMap((s) => [s.check, ...s.recheck]);
        const used = new Set(questions.flatMap((q) => q.options.map((o) => o.barrier)).filter(Boolean));
        expect([...used].sort()).toEqual([...BARRIER_TYPES].sort());
      });

      it('every glossary word appears in the reworded VOCABULARY text (defined inline)', () => {
        for (const section of lesson.sections) {
          const vocab = section.adaptations.VOCABULARY!;
          const text = vocab.paragraphs.join(' ').toLowerCase();
          for (const entry of vocab.glossary) {
            expect(text, `${section.id}: ${entry.term}`).toContain(entry.term.toLowerCase());
          }
        }
      });

      it('has clickable key terms and a glossary that explains them', () => {
        for (const section of lesson.sections) {
          expect(section.keyTerms.length, section.id).toBeGreaterThan(0);
          const glossary = section.adaptations.VOCABULARY?.glossary.map((g) => g.term.toLowerCase()) ?? [];
          for (const term of section.keyTerms) {
            expect(glossary, `${section.id}: ${term}`).toContain(term.toLowerCase());
          }
        }
      });
    });
  }
});
