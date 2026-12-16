import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AI_FETCH } from '../../core/ai-api';
import { BarrierMapStore } from '../../core/barrier-map.store';
import { LessonParts } from '../../core/lesson-parts';
import { WordNotebook } from '../../core/word-notebook';
import { answerQuiz } from '../../flow/testing';
import { getDemoLesson } from '../../demo/demo-lessons';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { InsightsPage } from '../insights/insights-page';
import { LessonPage } from './lesson-page';

/** Plays the fractions demo: section 1 right, section 2 cleared after one adaptation, section 3 still hard. */
function playFractions(flow: LessonFlowService): void {
  flow.startDemo('adding-fractions');
  playThrough(flow);
}

/** Same answers as playFractions, on a lesson already started (the fractions content). */
function playThrough(flow: LessonFlowService): void {
  // Bite 1: all right.
  flow.startCheck();
  answerQuiz(flow);
  flow.next();
  // Bite 2: one wrong answer, adaptation, then the re-check is right.
  flow.startCheck();
  answerQuiz(flow, true);
  flow.tryAgain();
  flow.answer(flow.question()!.correctOptionId);
  flow.next();
  // Bite 3: "too much at once", then two failed re-checks.
  flow.notUnderstood('DENSITY');
  for (let i = 0; i < 2; i++) {
    flow.tryAgain();
    flow.answer(flow.question()!.options.find((o) => o.barrier)!.id);
  }
  flow.next();
}

describe('Barrier map', () => {
  beforeEach(() => localStorage.clear());

  it('end of lesson: one list item per section with badge or "No barrier" and a status', async () => {
    await TestBed.configureTestingModule({ imports: [LessonPage], providers: [provideRouter([])] }).compileComponents();
    const flow = TestBed.inject(LessonFlowService);
    playFractions(flow);
    expect(flow.phase()).toBe('map');

    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('#map-title')?.textContent).toContain('Your barrier map');
    expect(el.querySelector('[role="progressbar"]')).toBeNull();
    const items = Array.from(el.querySelectorAll('.map-list > li'));
    expect(items.length).toBe(3);
    expect(items[0].textContent).toContain('No barrier');
    expect(items[0].textContent).toContain('Understood first time');
    expect(items[1].querySelector('.badge')).not.toBeNull();
    expect(items[1].textContent).toContain('Cleared');
    expect(items[2].querySelectorAll('.badge').length).toBe(2);
    expect(items[2].textContent).toContain('Still hard');
    expect(el.textContent).toContain('You understood 2 of 3 bites. 1 barrier was cleared along the way. 1 bite is still hard.');
  });

  it('is saved in localStorage after each section, and Insights shows it (with the question of the hard bite)', async () => {
    await TestBed.configureTestingModule({ imports: [InsightsPage], providers: [provideRouter([])] }).compileComponents();
    playFractions(TestBed.inject(LessonFlowService));
    const saved = TestBed.inject(BarrierMapStore).load();
    expect(saved?.lessonId).toBe('adding-fractions');
    expect(saved?.entries.map((e) => e.status)).toEqual(['no-barrier', 'cleared', 'still-hard']);
    // Only the bite that is still hard keeps its question.
    expect(saved?.entries.map((e) => Boolean(e.question))).toEqual([false, false, true]);

    const fixture = TestBed.createComponent(InsightsPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Adding fractions with different denominators');
    expect(el.querySelectorAll('.map-list > li').length).toBe(3);
  });

  it('Insights without any lesson explains what to do', async () => {
    await TestBed.configureTestingModule({ imports: [InsightsPage], providers: [provideRouter([])] }).compileComponents();
    const fixture = TestBed.createComponent(InsightsPage);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Finish a lesson to see here what was hard');
  });
});

describe('End of lesson: "This lesson in 3 lines"', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({ imports: [LessonPage], providers: [provideRouter([])] }).compileComponents();
  });

  async function finish() {
    const flow = TestBed.inject(LessonFlowService);
    playFractions(flow);
    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    return { el: fixture.nativeElement as HTMLElement, flow };
  }

  it('says what the lesson covered, which barriers were passed and what is still hard (no claim about learning)', async () => {
    const { el, flow } = await finish();
    const lines = Array.from(el.querySelectorAll('.summary__lines li')).map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(el.querySelector('#summary-title')?.textContent).toContain('This lesson in 3 lines');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('You understood:');
    expect(lines[0]).toContain(flow.lesson()!.sections[0].title);
    expect(lines[0]).toContain(flow.lesson()!.sections[1].title);
    expect(lines[0]).not.toContain(flow.lesson()!.sections[2].title);
    expect(lines[1]).toContain('Another explanation helped:');
    expect(lines[1]).toContain(`Still hard: ${flow.lesson()!.sections[2].title}.`);
    expect(lines[1]).toContain('It is in Insights');
    expect(lines[2]).toContain('You did not look up any word');
    expect(el.querySelector('.summary')?.textContent).not.toMatch(/learned|mastered|score|%/i);
    expect(el.querySelector('.summary__review')).toBeNull();
  });

  it('with words kept from this lesson: counts them and offers "Review my words" (secondary)', async () => {
    const flow = TestBed.inject(LessonFlowService);
    playFractions(flow);
    TestBed.inject(WordNotebook).add({
      text: 'denominator',
      textLanguage: 'en',
      helpLanguage: 'ar',
      translation: 'المقام',
      meaning: 'الرقم الذي تحت الخط.',
      lessonTitle: flow.lesson()!.title,
    });
    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.summary__lines li')[2].textContent).toContain('1 word from this lesson is in Words.');
    const review = el.querySelector<HTMLAnchorElement>('.summary__review')!;
    expect(review.getAttribute('href')).toBe('/words/review');
    expect(review.classList).toContain('btn--secondary');
    expect(el.querySelectorAll('.skeuo-amber')).toHaveLength(1); // still one primary button
  });

  it('a lesson without any barrier says so, calmly', async () => {
    const flow = TestBed.inject(LessonFlowService);
    flow.startDemo('adding-fractions');
    for (let i = 0; i < 3; i++) {
      flow.startCheck();
      answerQuiz(flow);
      flow.next();
    }
    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.summary__lines li')[1].textContent).toContain(
      'No barrier this time: you understood every bite first time.',
    );
  });
});

describe('Long text studied in parts', () => {
  let fetchMock: Mock<typeof fetch>;
  const LONG = 'Fractions are parts of a whole. '.repeat(400);
  const answer = (id: string, source: string, index: number) =>
    new Response(
      JSON.stringify({ lesson: { ...getDemoLesson(source)!, id, source: 'pasted' }, cached: false, part: { index, count: 2 } }),
      { status: 200 },
    );

  beforeEach(async () => {
    localStorage.clear();
    fetchMock = vi.fn<typeof fetch>();
    await TestBed.configureTestingModule({
      imports: [LessonPage],
      providers: [provideRouter([]), { provide: AI_FETCH, useValue: ((i, init) => fetchMock(i, init)) as typeof fetch }],
    }).compileComponents();
  });

  async function finishPartOne() {
    fetchMock.mockResolvedValueOnce(answer('pasted-part-1', 'adding-fractions', 0));
    await TestBed.inject(LessonParts).start(LONG, 'en');
    const flow = TestBed.inject(LessonFlowService);
    playThrough(flow);
    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    return { flow, fixture, el: fixture.nativeElement as HTMLElement };
  }

  const settle = async (fixture: { whenStable(): Promise<unknown> }) => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  };

  it('shows "Part 1 of 2", then "Continue with part 2 of 2" prepares and starts the next part (one AI call)', async () => {
    const { flow, fixture, el } = await finishPartOne();
    expect(JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string).part).toBe(0);
    expect(el.querySelector('.lesson__part')?.textContent).toContain('Part 1 of 2');
    expect(el.textContent).toContain('You finished part 1 of 2 of this text.');
    const next = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Continue with part 2 of 2'));
    expect(next?.classList).toContain('skeuo-amber');

    fetchMock.mockResolvedValueOnce(answer('pasted-part-2', 'water-cycle', 1));
    next!.click();
    await settle(fixture);
    const body = JSON.parse((fetchMock.mock.calls[1] as [string, RequestInit])[1].body as string);
    expect(body).toEqual({ bankVersion: 5, text: LONG.trim(), language: 'en', part: 1 });
    expect(flow.lesson()?.id).toBe('pasted-part-2');
    expect(flow.phase()).toBe('read');
    expect(el.querySelector('.lesson__part')?.textContent).toContain('Part 2 of 2');
  });

  it('the last part has no "Continue" button', async () => {
    const { flow, fixture, el } = await finishPartOne();
    fetchMock.mockResolvedValueOnce(answer('pasted-part-2', 'adding-fractions', 1));
    await TestBed.inject(LessonParts).next();
    playThrough(flow);
    await settle(fixture);
    expect(flow.phase()).toBe('map');
    expect(el.textContent).not.toContain('Continue with part');
    expect(el.textContent).toContain('You finished part 2 of 2');
  });

  it('next part fails: simple message, the map stays', async () => {
    const { fixture, el } = await finishPartOne();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Continue with part'))!.click();
    await settle(fixture);
    expect(el.querySelector('#next-error')?.textContent).toContain("We couldn't reach the AI. Your text is safe.");
    expect(el.querySelector('#map-title')).not.toBeNull();
  });

  it('a demo lesson never shows parts', async () => {
    const flow = TestBed.inject(LessonFlowService);
    playFractions(flow);
    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.lesson__part')).toBeNull();
    expect(TestBed.inject(LessonParts).current()).toBeNull();
  });
});
