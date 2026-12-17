import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { DAY_MS, NewWord, WordNotebook } from '../../core/word-notebook';
import { ReviewPage } from './review-page';

const word = (text: string, translation: string, extra: Partial<NewWord> = {}): NewWord => ({
  text,
  textLanguage: 'en',
  helpLanguage: 'ar',
  translation,
  meaning: 'معنى الكلمة هنا.',
  lessonTitle: 'The water cycle',
  ...extra,
});

describe('Word review', () => {
  let announce: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    localStorage.clear();
    announce = vi.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [ReviewPage],
      providers: [provideRouter([]), { provide: LiveAnnouncer, useValue: { announce } }],
    }).compileComponents();
  });

  function seed(...words: NewWord[]): WordNotebook {
    const notebook = TestBed.inject(WordNotebook);
    words.forEach((w, i) => notebook.add(w, Date.now() - 10_000 + i)); // all due
    return notebook;
  }

  async function render() {
    const fixture = TestBed.createComponent(ReviewPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const click = async (text: string) => {
      Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === text)!.click();
      await new Promise((r) => setTimeout(r));
      await fixture.whenStable();
    };
    return { fixture, el, click };
  }

  it('no words: goes back to the Words page', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await render();
    expect(navigate).toHaveBeenCalledWith(['/words']);
  });

  it('shows the word (own lang/dir), hides the answer, and has one primary button "Show answer"', async () => {
    seed(word('evaporation', 'التبخر'));
    const { el } = await render();
    const h1 = el.querySelector('h1')!;
    expect(h1.textContent?.trim()).toBe('evaporation');
    expect(h1.getAttribute('lang')).toBe('en');
    expect(el.textContent).toContain('Do you remember?');
    expect(el.textContent).not.toContain('التبخر');
    expect(el.textContent).toContain('Card 1 of 1');
    const primary = el.querySelectorAll('.skeuo-amber');
    expect(primary).toHaveLength(1);
    expect(primary[0].textContent?.trim()).toBe('Show answer');
  });

  it('"Show answer": translation and meaning appear (Arabic, RTL), announced, focus on the answer; then Yes / Not yet', async () => {
    seed(word('evaporation', 'التبخر'));
    const { el, click } = await render();
    await click('Show answer');
    const box = el.querySelector<HTMLElement>('.review__answer')!;
    expect(box.textContent).toContain('التبخر');
    expect(box.querySelector('p')?.getAttribute('lang')).toBe('ar');
    expect(box.querySelector('p')?.getAttribute('dir')).toBe('rtl');
    expect(announce).toHaveBeenCalledWith('Answer: التبخر. معنى الكلمة هنا.');
    expect(document.activeElement).toBe(box);
    expect(Array.from(el.querySelectorAll('.action-bar button')).map((b) => b.textContent?.trim())).toEqual([
      'Not yet',
      'Yes, I remember',
    ]);
    // One primary action: « Yes, I remember » is a confirmation (mint), never a second amber button.
    expect(el.querySelectorAll('.skeuo-amber')).toHaveLength(0);
    const confirm = el.querySelectorAll('.btn--confirm');
    expect(Array.from(confirm).map((b) => b.textContent?.trim())).toEqual(['Yes, I remember']);
  });

  it('"Yes" goes to the next card and schedules the word 1 day later', async () => {
    const notebook = seed(word('evaporation', 'التبخر'), word('vapour', 'بخار'));
    const { el, click } = await render();
    const first = el.querySelector('h1')!.textContent!.trim();
    await click('Show answer');
    const before = Date.now();
    await click('Yes, I remember');
    expect(el.querySelector('h1')!.textContent!.trim()).not.toBe(first);
    expect(el.textContent).toContain('Card 2 of 2');
    const saved = notebook.words().find((w) => w.text === first)!;
    expect(saved.streak).toBe(1);
    expect(saved.dueAt - before).toBeGreaterThanOrEqual(DAY_MS - 1000);
    expect(saved.dueAt - before).toBeLessThanOrEqual(DAY_MS + 1000);
  });

  it('"Not yet" brings the word back once at the end, then the summary is honest', async () => {
    const notebook = seed(word('evaporation', 'التبخر'));
    const { el, click } = await render();
    await click('Show answer');
    await click('Not yet');
    expect(notebook.words()[0].streak).toBe(0);
    // The same card again (Card 2 of 2).
    expect(el.querySelector('h1')!.textContent!.trim()).toBe('evaporation');
    expect(el.textContent).toContain('Card 2 of 2');
    await click('Show answer');
    await click('Yes, I remember');

    expect(el.querySelector('h1')!.textContent).toContain('Review done');
    expect(el.textContent).toContain('You remembered 0 of 1 word.');
    expect(el.textContent).toContain('1 will come back tomorrow.');
    expect(el.textContent).toContain('1 day, then 3 days, then 7 days');
    const back = el.querySelector<HTMLAnchorElement>('.action-bar a')!;
    expect(back.getAttribute('href')).toBe('/words');
    expect(announce).toHaveBeenCalledWith('Review finished.');
  });

  it('all remembered: the summary counts them', async () => {
    seed(word('a', 'أ'), word('b', 'ب'));
    const { el, click } = await render();
    for (let i = 0; i < 2; i++) {
      await click('Show answer');
      await click('Yes, I remember');
    }
    expect(el.textContent).toContain('You remembered 2 of 2 words.');
    expect(el.textContent).not.toContain('will come back tomorrow');
  });

  it('nothing due: practice mode with all the words', async () => {
    const notebook = TestBed.inject(WordNotebook);
    notebook.add(word('evaporation', 'التبخر'), Date.now());
    notebook.answer(notebook.words()[0].id, true, Date.now());
    const { el } = await render();
    expect(el.textContent).toContain('Practice: do you remember?');
    expect(el.querySelector('h1')!.textContent!.trim()).toBe('evaporation');
  });

  it('a word without translation (same language) shows only its meaning', async () => {
    seed(word('evaporation', 'x', { translation: null, helpLanguage: 'en', meaning: 'Water turning into gas.' }));
    const { el, click } = await render();
    await click('Show answer');
    expect(el.querySelector('.review__answer')?.textContent).toContain('Water turning into gas.');
    expect(announce).toHaveBeenCalledWith('Answer: Water turning into gas.');
  });
});
