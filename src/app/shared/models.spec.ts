import { BarrierMap, Lesson, parseBarrierMap, parseLesson } from './models';

/** A small but complete valid lesson. Each test copies it and breaks one rule. */
function validLesson(): Lesson {
  return {
    id: 'water-cycle',
    title: 'The water cycle',
    language: 'en',
    source: 'demo',
    sections: [
      {
        id: 's1',
        title: 'Evaporation',
        paragraphs: ['The sun heats water and it turns into vapour.', 'This is called evaporation.'],
        keyTerms: ['vapour', 'evaporation'],
        check: {
          id: 's1-q1',
          prompt: 'What makes water turn into vapour?',
          options: [
            { id: 'a', text: 'Heat from the sun' },
            { id: 'b', text: 'Cold wind', barrier: 'MISSING_PREREQUISITE' },
            { id: 'c', text: 'A kind of rock', barrier: 'VOCABULARY' },
          ],
          correctOptionId: 'a',
        },
        recheck: [
          {
            id: 's1-q2',
            prompt: 'What is evaporation?',
            options: [
              { id: 'a', text: 'Water becoming a gas' },
              { id: 'b', text: 'Water freezing', barrier: 'DENSITY' },
            ],
            correctOptionId: 'a',
          },
        ],
        adaptations: {
          VOCABULARY: {
            type: 'VOCABULARY',
            paragraphs: ['The sun warms water. The water becomes vapour, a gas you cannot see.'],
            glossary: [{ term: 'vapour', definition: 'water in the form of a gas' }],
          },
          LANGUAGE: {
            type: 'LANGUAGE',
            translations: [
              { lang: 'fr', paragraphs: ["Le soleil chauffe l'eau et elle devient vapeur.", "C'est l'évaporation."] },
              { lang: 'ar', paragraphs: ['تسخن الشمس الماء فيتحول إلى بخار.', 'هذا يسمى التبخر.'] },
            ],
          },
          MISSING_PREREQUISITE: {
            type: 'MISSING_PREREQUISITE',
            concept: 'States of matter',
            explanation: 'Water can be solid (ice), liquid (water) or gas (vapour).',
            example: 'Ice in a glass melts into water; a boiling pot makes steam.',
          },
          DENSITY: {
            type: 'DENSITY',
            steps: ['The sun heats the water.', 'Warm water turns into vapour.', 'This change is evaporation.'],
          },
        },
      },
    ],
  };
}

function expectError(data: unknown, fragment: string): void {
  const result = parseLesson(data);
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error).toContain(fragment);
  }
}

describe('lesson schema', () => {
  it('accepts a complete valid lesson', () => {
    const result = parseLesson(validLesson());
    expect(result.ok).toBe(true);
  });

  it('rejects data that is not a lesson', () => {
    expect(parseLesson(null).ok).toBe(false);
    expect(parseLesson('{"title": "x"}').ok).toBe(false);
  });

  it('rejects an unknown barrier type', () => {
    const lesson = validLesson() as unknown as { sections: { check: { options: { barrier?: string }[] } }[] };
    lesson.sections[0].check.options[1].barrier = 'DYSLEXIA';
    expect(parseLesson(lesson).ok).toBe(false);
  });

  it('requires a barrier on every wrong option', () => {
    const lesson = validLesson();
    delete lesson.sections[0].check.options[1].barrier;
    expectError(lesson, 'Each wrong option must name a barrier.');
  });

  it('forbids a barrier on the correct option', () => {
    const lesson = validLesson();
    lesson.sections[0].check.options[0].barrier = 'DENSITY';
    expectError(lesson, 'The correct option has no barrier.');
  });

  it('requires correctOptionId to match an option', () => {
    const lesson = validLesson();
    lesson.sections[0].check.correctOptionId = 'z';
    expectError(lesson, 'correctOptionId must match an option.');
  });

  it('requires unique option ids', () => {
    const lesson = validLesson();
    lesson.sections[0].check.options[2].id = 'b';
    expectError(lesson, 'Option ids must be unique.');
  });

  it('requires at least one re-check question', () => {
    const lesson = validLesson();
    lesson.sections[0].recheck = [];
    expect(parseLesson(lesson).ok).toBe(false);
  });

  it('requires key terms to appear in the section text', () => {
    const lesson = validLesson();
    lesson.sections[0].keyTerms.push('condensation');
    expectError(lesson, 'Key term "condensation" is not in the section text.');
  });

  it('requires one translated paragraph per original paragraph', () => {
    const lesson = validLesson();
    lesson.sections[0].adaptations.LANGUAGE!.translations[0].paragraphs.pop();
    expectError(lesson, 'A translation needs one paragraph per original paragraph.');
  });

  it('forbids a translation into the lesson language', () => {
    const lesson = validLesson();
    lesson.sections[0].adaptations.LANGUAGE!.translations[0].lang = 'en';
    expectError(lesson, 'A translation must be in another language than the lesson.');
  });

  it('rejects an adaptation stored under the wrong barrier key', () => {
    const lesson = validLesson() as unknown as { sections: { adaptations: Record<string, unknown> }[] };
    lesson.sections[0].adaptations['VOCABULARY'] = lesson.sections[0].adaptations['DENSITY'];
    expect(parseLesson(lesson).ok).toBe(false);
  });

  it('requires at least 2 steps for DENSITY', () => {
    const lesson = validLesson();
    lesson.sections[0].adaptations.DENSITY!.steps = ['Only one step.'];
    expect(parseLesson(lesson).ok).toBe(false);
  });

  it('requires unique section ids', () => {
    const lesson = validLesson();
    lesson.sections.push({ ...lesson.sections[0] });
    expectError(lesson, 'Section ids must be unique.');
  });

  it('rejects empty or blank text', () => {
    const lesson = validLesson();
    lesson.sections[0].paragraphs = ['   '];
    expect(parseLesson(lesson).ok).toBe(false);
  });
});

describe('barrier map schema', () => {
  function validMap(): BarrierMap {
    return {
      lessonId: 'water-cycle',
      lessonTitle: 'The water cycle',
      entries: [
        { sectionId: 's1', sectionTitle: 'Evaporation', barriers: [], status: 'no-barrier' },
        { sectionId: 's2', sectionTitle: 'Condensation', barriers: ['VOCABULARY'], status: 'cleared' },
        { sectionId: 's3', sectionTitle: 'Rain', barriers: ['DENSITY', 'LANGUAGE'], status: 'still-hard' },
      ],
    };
  }

  it('accepts a valid map', () => {
    expect(parseBarrierMap(validMap()).ok).toBe(true);
  });

  it('rejects "cleared" with no barrier tried', () => {
    const map = validMap();
    map.entries[1].barriers = [];
    expect(parseBarrierMap(map).ok).toBe(false);
  });

  it('rejects "no-barrier" with a barrier', () => {
    const map = validMap();
    map.entries[0].barriers = ['LANGUAGE'];
    expect(parseBarrierMap(map).ok).toBe(false);
  });

  it('accepts "still-hard" when no strategy could be tried', () => {
    const map = validMap();
    map.entries[2].barriers = [];
    expect(parseBarrierMap(map).ok).toBe(true);
  });

  it('rejects corrupted storage data', () => {
    expect(parseBarrierMap({ lessonId: 'x' }).ok).toBe(false);
    expect(parseBarrierMap(undefined).ok).toBe(false);
  });

  it('v2.1: a hint and a "why" on wrong options are optional, and a lesson without them is still valid', () => {
    const lesson = validLesson();
    expect(parseLesson(lesson).ok).toBe(true);
    const q = lesson.sections[0].check;
    q.hint = 'Look at the first sentence.';
    q.options.filter((o) => o.id !== q.correctOptionId).forEach((o) => (o.why = 'Not what the text says.'));
    expect(parseLesson(lesson).ok).toBe(true);
  });

  it('v2.1: the correct option never has a "why"', () => {
    const lesson = validLesson();
    const q = lesson.sections[0].check;
    q.options.find((o) => o.id === q.correctOptionId)!.why = 'This one is right.';
    expect(parseLesson(lesson).ok).toBe(false);
  });

  it('v2.2: a quiz is optional; its first question must be the check, ids unique and different from re-checks', () => {
    const lesson = validLesson();
    const s = lesson.sections[0];
    s.quiz = [s.check, { ...s.check, id: 'q2' }];
    expect(parseLesson(lesson).ok).toBe(true);
    s.quiz = [{ ...s.check, id: 'other' }];
    expect(parseLesson(lesson).ok).toBe(false);
    s.quiz = [s.check, { ...s.check, id: s.recheck[0].id }];
    expect(parseLesson(lesson).ok).toBe(false);
  });
});
