import { describe, expect, it } from 'vitest';
import { bankDraftSchema, ANALYZE_SYSTEM_PROMPT } from './prompt.ts';
import { draftToLesson } from './build-lesson.ts';
import { splitLesson } from './paragraphs.ts';

const question = (prompt: string, sourceParagraph = 0, skill = 'definition') => ({
  prompt,
  sourceParagraph,
  skill,
  objective: 'Trace water',
  difficulty: 'introductory',
  explanation: 'Heat turns liquid water into vapour.',
  options: [
    { text: 'Evaporation', barrier: null, why: null },
    ...['Ice', 'Rain', 'Soil'].map((text) => ({
      text,
      barrier: 'VOCABULARY',
      why: 'This is not a process.',
    })),
  ],
});
function build(more: ReturnType<typeof question>[], extra = false) {
  const raw = {
    sourceLanguage: 'en',
    title: 'Water',
    sections: [
      {
        startParagraph: 0,
        title: 'Water',
        keyTerms: [],
        check: question('What is evaporation?'),
        more,
        recheck: [question('What happens to the puddle?'), ...(extra ? [question('Why does a shirt dry?')] : [])],
      },
    ],
  };
  return draftToLesson(
    bankDraftSchema.parse(raw),
    splitLesson('Water evaporates.\n\nHeat changes water.'),
    'en',
    'water',
  );
}
describe('adaptive banks', () => {
  it('allows short banks, different skills and seven distinct questions', () => {
    expect(build([]).ok).toBe(true);
    expect(build([question('Define water'),question('Define heat')]).ok).toBe(false);
    const result = build(
      Array.from({ length: 6 }, (_, i) =>
        question('Example ' + i, 1, i % 2 ? 'reasoning' : 'application'),
      ),
    );
    expect(result.ok && result.value.sections[0].quiz).toHaveLength(7);
    expect(result.ok && result.value.sections[0].quiz?.[1]).toMatchObject({
      sectionId: 's1',
      sourceParagraph: 1,
      skill: 'application',
    });
    expect(ANALYZE_SYSTEM_PROMPT).toContain('density');
  });
  it('keeps a fresh recheck when the model puts both extra exercises in recheck', () => {
    const result = build([], true);
    expect(result.ok && result.value.sections[0].quiz?.map(q => q.prompt)).toEqual([
      'What is evaporation?', 'What happens to the puddle?',
    ]);
    expect(result.ok && result.value.sections[0].recheck.map(q => q.prompt)).toEqual(['Why does a shirt dry?']);
  });
  it('rejects repeated prompts, missing evidence and ambiguous choices', () => {
    expect(build([question(' WHAT is evaporation !')]).ok).toBe(false);
    expect(build([question('Where?', 2)]).ok).toBe(false);
    const invalid = question('Which?');
    invalid.options[1].text = invalid.options[0].text;
    expect(build([invalid]).ok).toBe(false);
  });
});
