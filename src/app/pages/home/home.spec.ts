import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ResumeStore } from '../../core/resume-store';
import { MistakeNotebook } from '../../core/mistake-notebook';
import { WordNotebook } from '../../core/word-notebook';
import { getDemoLesson } from '../../demo/demo-lessons';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { Home } from './home';

describe('Learn screen', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({ imports: [Home], providers: [provideRouter([])] }).compileComponents();
  });

  async function render(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('has one h1 (the hero, under a "Learn" line) and one primary button that links to /start', async () => {
    const el = await render();
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(el.querySelector('h1')?.textContent).toContain('Every lesson, made readable.');
    expect(el.querySelector('.learn__eyebrow')?.textContent).toContain('Learn');
    const primary = el.querySelectorAll<HTMLAnchorElement>('.skeuo-amber');
    expect(primary).toHaveLength(1);
    expect(primary[0].textContent?.trim()).toBe('Start a lesson');
    expect(primary[0].getAttribute('href')).toBe('/start');
  });

  it('a secondary "Try a demo lesson (no AI needed)" sits with "Start a lesson" and leads to the demo list', async () => {
    const el = await render();
    const card = el.querySelector('.learn__start')!;
    const demo = Array.from(card.querySelectorAll<HTMLAnchorElement>('a')).find((a) => a.textContent?.trim() === 'Try a demo lesson (no AI needed)')!;
    expect(demo).toBeTruthy();
    expect(demo.getAttribute('href')).toBe('/#demo-lessons');
    expect(demo.classList).toContain('btn--secondary');
    expect(demo.classList).not.toContain('skeuo-amber');
    expect(el.querySelector('#demo-lessons')).not.toBeNull();
    // Still one primary action on the screen.
    expect(el.querySelectorAll('.skeuo-amber')).toHaveLength(1);
  });

  it('the hero and the "Bring your own lesson" card each say one different thing', async () => {
    const el = await render();
    const hero = el.querySelector('.learn__hero-text p.text-body-lg')!.textContent!.replace(/\s+/g, ' ').trim();
    const card = el.querySelector('.learn__start-text p')!.textContent!.replace(/\s+/g, ' ').trim();
    expect(hero).toBe('EduBridge finds the exact point where a lesson stops making sense and shows that part another way.');
    expect(card).toBe('Use your own course. You can check and edit its text before the questions start.');
    // No sentence is said twice: hero, card and the 3 "How it works" cards are all different.
    const steps = Array.from(el.querySelectorAll('ol.learn__steps li p')).map((p) => p.textContent!.trim());
    for (const text of [hero, ...steps]) expect(text).not.toContain(card);
    for (const text of [card, ...steps]) expect(text).not.toMatch(/stops making sense/);
  });

  it('lists the demo lessons as rows (title, bites, language) and starts one', async () => {
    const el = await render();
    const rows = el.querySelectorAll<HTMLButtonElement>('#demo-lessons .demo-card');
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('The water cycle');
    expect(rows[0].textContent).toContain('4 bites · English');

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    rows[0].click();
    expect(TestBed.inject(LessonFlowService).lesson()?.id).toBe('water-cycle');
    expect(navigate).toHaveBeenCalledWith(['/lesson']);
  });

  it('explains the loop in 3 ordered glass cards (v4)', async () => {
    const el = await render();
    expect(el.querySelector('#how-title')?.textContent).toContain('How it works');
    const titles = Array.from(el.querySelectorAll('ol.learn__steps li.glass h3')).map((h) => h.textContent?.trim());
    expect(titles).toEqual(['Paste or import', 'Check & re-explain', 'Review, even offline']);
  });

  it('the illustration is decorative (hidden from screen readers)', async () => {
    const el = await render();
    expect(el.querySelector('svg.learn__art')?.getAttribute('aria-hidden')).toBe('true');
  });

  describe('Continue where you left off', () => {
    it('nothing to continue: no resume card, and "Start a lesson" is the primary button', async () => {
      const el = await render();
      expect(el.querySelector('.learn__resume')).toBeNull();
      expect(el.querySelectorAll('.skeuo-amber')).toHaveLength(1);
    });

    it('a saved lesson: a calm card with the title, the bite and ONE primary button "Continue"; "Start a lesson" becomes secondary', async () => {
      TestBed.inject(ResumeStore).save(getDemoLesson('water-cycle')!, 0, []);
      const el = await render();
      const card = el.querySelector('.learn__resume')!;
      expect(card.querySelector('h2')?.textContent).toContain('Continue where you left off');
      expect(card.textContent).toContain('The water cycle');
      expect(card.textContent).toContain('Bite 1 of 4 · about 2 min left');
      expect(card.textContent).not.toContain('Last finished'); // nothing finished yet
      // No guilt, no count of days or missed time.
      expect(card.textContent).not.toMatch(/ago|missed|streak|days/i);
      expect(card.querySelector('.learn__resume-title')?.getAttribute('lang')).toBe('en');

      const primary = el.querySelectorAll('.skeuo-amber');
      expect(primary).toHaveLength(1);
      expect(primary[0].textContent?.trim()).toBe('Continue');
      const start = Array.from(el.querySelectorAll('a')).find((a) => a.textContent?.trim() === 'Start a lesson')!;
      expect(start.classList).toContain('btn--secondary');
    });

    it('"Continue" after a reload starts the saved bite and opens the lesson', async () => {
      const lesson = getDemoLesson('adding-fractions')!;
      TestBed.inject(ResumeStore).save(lesson, 0, []);
      const el = await render();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      el.querySelector<HTMLButtonElement>('.learn__resume button')!.click();
      const flow = TestBed.inject(LessonFlowService);
      expect(flow.lesson()?.id).toBe('adding-fractions');
      expect(flow.phase()).toBe('read');
      expect(navigate).toHaveBeenCalledWith(['/lesson']);
    });

    it('in the same visit, "Continue" keeps the lesson exactly where it is', async () => {
      const flow = TestBed.inject(LessonFlowService);
      flow.startDemo('water-cycle');
      flow.startCheck();
      const el = await render();
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      el.querySelector<HTMLButtonElement>('.learn__resume button')!.click();
      expect(flow.phase()).toBe('check');
    });
  
    it('after a finished bite: "Last finished" (own language) and the time left of the remaining bites only', async () => {
      const lesson = getDemoLesson('water-cycle')!;
      TestBed.inject(ResumeStore).save(lesson, 1, [
        { sectionId: lesson.sections[0].id, sectionTitle: lesson.sections[0].title, barriers: [], status: 'no-barrier' },
      ]);
      const el = await render();
      const card = el.querySelector('.learn__resume')!;
      expect(card.textContent).toContain('Bite 2 of 4 · about 1 min left');
      expect(card.textContent).toContain(`Last finished: ${lesson.sections[0].title}`);
      expect(card.querySelector('span[lang]')?.getAttribute('lang')).toBe('en');
    });
  });

  describe('one next action', () => {
    const word = { text: 'evaporation', textLanguage: 'en' as const, helpLanguage: 'ar' as const, translation: 'التبخر', meaning: null, lessonTitle: 'The water cycle' };

    it('no lesson in progress, words due: "Review my words" is THE primary action', async () => {
      TestBed.inject(WordNotebook).add(word, Date.now() - 1000);
      const el = await render();
      const card = el.querySelector('.learn__review')!;
      expect(card.textContent).toContain('1 word is ready to review.');
      const primary = el.querySelectorAll<HTMLAnchorElement>('.skeuo-amber');
      expect(primary).toHaveLength(1);
      expect(primary[0].textContent?.trim()).toBe('Review my words');
      expect(primary[0].getAttribute('href')).toBe('/words/review');
      const start = Array.from(el.querySelectorAll('a')).find((a) => a.textContent?.trim() === 'Start a lesson')!;
      expect(start.classList).toContain('btn--secondary');
    });

    it('a lesson in progress comes first, even with words due', async () => {
      TestBed.inject(WordNotebook).add(word, Date.now() - 1000);
      TestBed.inject(ResumeStore).save(getDemoLesson('water-cycle')!, 0, []);
      const el = await render();
      expect(el.querySelector('.learn__review')).toBeNull();
      expect(Array.from(el.querySelectorAll('.skeuo-amber')).map((b) => b.textContent?.trim())).toEqual(['Continue']);
    });

    it('words saved but none due: no review card, "Start a lesson" is the primary action', async () => {
      const notebook = TestBed.inject(WordNotebook);
      notebook.add(word, Date.now());
      notebook.answer(notebook.words()[0].id, true);
      const el = await render();
      expect(el.querySelector('.learn__review')).toBeNull();
      expect(Array.from(el.querySelectorAll('.skeuo-amber')).map((b) => b.textContent?.trim())).toEqual(['Start a lesson']);
    });
  });

  it('questions to fix are due: "Practise my questions" is the primary action', async () => {
    const lesson = getDemoLesson('water-cycle')!;
    const section = lesson.sections[0];
    TestBed.inject(MistakeNotebook).add({
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      sectionTitle: section.title,
      language: 'en',
      paragraphs: section.paragraphs,
      question: section.check,
      chosenOptionId: section.check.options.find((o) => o.barrier)!.id,
    });
    const el = await render();
    expect(el.querySelector('.learn__review')?.textContent).toContain('1 question is ready to practise');
    const primary = el.querySelectorAll<HTMLAnchorElement>('.skeuo-amber');
    expect(primary).toHaveLength(1);
    expect(primary[0].getAttribute('href')).toBe('/review/questions');
  });
});
