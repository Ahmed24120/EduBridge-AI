import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { WordNotebook } from '../../core/word-notebook';
import { WordBubbleService } from '../../shared/words/word-bubble.service';
import { lessonGuard } from './lesson-guard';
import { LessonPage } from './lesson-page';

describe('Lesson page: reading a section', () => {
  let flow: LessonFlowService;

  async function render() {
    await TestBed.configureTestingModule({ imports: [LessonPage], providers: [provideRouter([])] }).compileComponents();
    flow = TestBed.inject(LessonFlowService);
    flow.startDemo('water-cycle');
    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows progress as text and as an accessible progressbar', async () => {
    const { el } = await render();
    expect(el.querySelector('h1')?.textContent).toContain('The water cycle');
    const bar = el.querySelector('[role="progressbar"]')!;
    expect(el.querySelector('#bites-label')?.textContent).toContain('Bite 1 of 4 · about 1 min');
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('4');
    expect(bar.getAttribute('aria-valuetext')).toBe('Bite 1 of 4 · about 1 min');
  });

  it('renders the section text unchanged, with lang and dir', async () => {
    const { el } = await render();
    const text = el.querySelector('.reader__text')!;
    expect(text.getAttribute('lang')).toBe('en');
    expect(text.getAttribute('dir')).toBe('ltr');
    const paragraphs = Array.from(text.querySelectorAll('p')).map((p) => p.textContent);
    expect(paragraphs).toEqual(flow.section()!.paragraphs);
  });

  describe('every word can be chosen (word bubble)', () => {
    const words = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('.reader__text .w')];
    const bubble = () => document.querySelector<HTMLElement>('.cdk-overlay-container .bubble');
    const key = (target: HTMLElement, k: string) =>
      target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

    beforeEach(() => {
      localStorage.removeItem('edubridge.help-language');
      localStorage.removeItem('edubridge.words');
    });
    afterEach(() => TestBed.inject(WordBubbleService).close(false));

    it('one Tab stop per paragraph, then arrows move from word to word (not a button per word)', async () => {
      const { el } = await render();
      const paragraphs = el.querySelectorAll('.reader__text p').length;
      expect(el.querySelectorAll('.reader__text .w[tabindex="0"]').length).toBe(paragraphs);
      expect(el.querySelectorAll('.reader__text button').length).toBe(0);
      const first = el.querySelector<HTMLElement>('.reader__text p .w[tabindex="0"]')!;
      first.focus();
      key(first, 'ArrowRight');
      expect(document.activeElement?.textContent).toBe(words(el)[1].textContent);
      key(document.activeElement as HTMLElement, 'End');
      const p = first.closest('p')!;
      expect(document.activeElement).toBe([...p.querySelectorAll('.w')].at(-1));
      // Key terms stay visible (dotted underline).
      expect(el.querySelector('.seg--key')?.textContent).toBe('invisible');
    });

    it('Enter opens the bubble: translation in "My language" (Arabic), offline for demo words; Escape returns to the word', async () => {
      const { fixture, el } = await render();
      const word = words(el).find((w) => w.textContent === 'evaporation')!;
      word.focus();
      key(word, 'Enter');
      await fixture.whenStable();
      expect(bubble()?.getAttribute('role')).toBe('dialog');
      expect(bubble()?.textContent).toContain('التبخر');
      expect(flow.state()?.lookups).toEqual([{ term: 'evaporation', kind: 'translation' }]);
      expect(word.classList).toContain('w--looked');

      // The word goes to "Words" with its translation and meaning, on this device.
      const saved = TestBed.inject(WordNotebook).words();
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({
        text: 'evaporation',
        textLanguage: 'en',
        helpLanguage: 'ar',
        translation: 'التبخر',
        lessonTitle: 'The water cycle',
      });
      expect(saved[0].meaning).toContain('تحوّل الماء من سائل إلى غاز');

      // The meaning is shown on demand: a separate signal (VOCABULARY).
      [...bubble()!.querySelectorAll('button')].find((b) => b.textContent?.includes('What it means here'))!.click();
      await fixture.whenStable();
      expect(bubble()?.textContent).toContain('تحوّل الماء من سائل إلى غاز');
      expect(flow.state()?.lookups.map((l) => l.kind)).toEqual(['translation', 'meaning']);

      key(bubble()!, 'Escape');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();
      expect(bubble()).toBeNull();
      expect(document.activeElement).toBe(word);
    });

    it('words inside the bubble can be chosen too, with "Back"; "Explain this sentence" is offered', async () => {
      const { fixture, el } = await render();
      words(el).find((w) => w.textContent === 'evaporation')!.click();
      await fixture.whenStable();
      expect([...bubble()!.querySelectorAll('button')].map((b) => b.textContent?.trim())).toContain('Explain this sentence');
      const inner = bubble()!.querySelector<HTMLElement>('.bubble__text .w')!;
      expect(inner.closest('[lang]')?.getAttribute('lang')).toBe('ar');
      inner.click();
      await fixture.whenStable();
      const back = [...bubble()!.querySelectorAll('button')].find((b) => b.textContent?.includes('Back'))!;
      expect(back).toBeTruthy();
      back.click();
      await fixture.whenStable();
      expect(bubble()?.textContent).toContain('evaporation');
    });
  });

  it('"I didn\'t get this" opens 4 reasons; a reason starts the adaptation', async () => {
    const { fixture, el } = await render();
    const toggle = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes("I didn't get this"))!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('#reasons')).toBeNull();

    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const chips = Array.from(el.querySelectorAll<HTMLButtonElement>('#reasons .chip'));
    expect(chips.map((c) => c.textContent?.trim())).toEqual([
      'Hard words',
      'Language',
      "I'm missing something",
      'Too much at once',
    ]);

    chips[3].click();
    expect(flow.phase()).toBe('adapt');
    expect(flow.barrier()).toBe('DENSITY');
  });

  it('"Check my understanding" moves to the CHECK phase', async () => {
    const { el } = await render();
    el.querySelector<HTMLButtonElement>('.skeuo-amber')!.click();
    expect(flow.phase()).toBe('check');
  });
});

describe('lessonGuard', () => {
  it('sends to /start when no lesson is in progress', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const result = TestBed.runInInjectionContext(() => lessonGuard({} as never, {} as never));
    expect(result instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/start');
  });

  it('lets the page open when a lesson is in progress', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(LessonFlowService).startDemo('adding-fractions');
    expect(TestBed.runInInjectionContext(() => lessonGuard({} as never, {} as never))).toBe(true);
  });
});
