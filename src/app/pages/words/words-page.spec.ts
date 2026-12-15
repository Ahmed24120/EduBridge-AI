import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DAY_MS, NewWord, WordNotebook } from '../../core/word-notebook';
import { WordsPage } from './words-page';

const word = (text: string, extra: Partial<NewWord> = {}): NewWord => ({
  text,
  textLanguage: 'en',
  helpLanguage: 'ar',
  translation: 'التبخر',
  meaning: 'تحوّل الماء من سائل إلى غاز.',
  lessonTitle: 'The water cycle',
  ...extra,
});

describe('Words page', () => {
  let announce: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    localStorage.clear();
    announce = vi.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [WordsPage],
      providers: [provideRouter([]), { provide: LiveAnnouncer, useValue: { announce } }],
    }).compileComponents();
  });

  async function render() {
    const fixture = TestBed.createComponent(WordsPage);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('no words yet: one sentence, one action, no review button', async () => {
    const { el } = await render();
    expect(el.querySelector('h1')?.textContent).toContain('Words');
    expect(el.querySelector('.empty-state')?.textContent).toContain('Choose a word while you read');
    expect(el.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelectorAll('.skeuo-amber')).toHaveLength(1);
    expect(el.textContent).not.toContain('Review my words');
  });

  it('lists each word with its translation and meaning in the right language and direction', async () => {
    const notebook = TestBed.inject(WordNotebook);
    notebook.add(word('evaporation'), Date.now() - 1000);
    const { el } = await render();
    const row = el.querySelector('.words__row')!;
    const spans = row.querySelectorAll<HTMLElement>('.words__text span');
    expect(spans[0].textContent?.trim()).toBe('evaporation');
    expect(spans[0].getAttribute('lang')).toBe('en');
    expect(spans[0].getAttribute('dir')).toBe('ltr');
    expect(spans[1].textContent?.trim()).toBe('التبخر');
    expect(spans[1].getAttribute('lang')).toBe('ar');
    expect(spans[1].getAttribute('dir')).toBe('rtl');
    expect(spans[2].textContent).toContain('تحوّل الماء');
    expect(row.textContent).toContain('Ready to review');
    expect(row.textContent).toContain('The water cycle');
  });

  it('a lesson title keeps its own language and direction (Arabic title next to English words)', async () => {
    TestBed.inject(WordNotebook).add(word('growth', { lessonTitle: 'عملية البناء الضوئي' }), Date.now() - 1000);
    const { el } = await render();
    const title = el.querySelector<HTMLElement>('.words__meta span:last-child')!;
    expect(title.textContent?.trim()).toBe('عملية البناء الضوئي');
    expect(title.getAttribute('lang')).toBe('ar');
    expect(title.getAttribute('dir')).toBe('rtl');
  });

  it('says how many are ready, and has one primary button "Review my words"', async () => {
    const notebook = TestBed.inject(WordNotebook);
    notebook.add(word('evaporation'), Date.now() - 1000);
    notebook.add(word('vapour'), Date.now() - 500);
    const { el } = await render();
    expect(el.querySelector('#words-summary')?.textContent).toContain('2 words. 2 are ready to review.');
    const primary = el.querySelectorAll<HTMLAnchorElement>('.skeuo-amber');
    expect(primary).toHaveLength(1);
    expect(primary[0].textContent?.trim()).toBe('Review my words');
    expect(primary[0].getAttribute('href')).toBe('/words/review');
  });

  it('nothing due: the list still works and says you can practise', async () => {
    const notebook = TestBed.inject(WordNotebook);
    notebook.add(word('evaporation'), Date.now());
    notebook.answer(notebook.words()[0].id, true, Date.now());
    const { el } = await render();
    expect(el.querySelector('#words-summary')?.textContent).toContain('Nothing is due, you can still practise.');
    expect(el.querySelector('.words__row')?.textContent).toContain('Next review in 1 day');
    expect(DAY_MS).toBe(86_400_000);
  });

  it('the remove button has the word in its name, removes it and announces it', async () => {
    const notebook = TestBed.inject(WordNotebook);
    notebook.add(word('evaporation'), Date.now() - 1000);
    const { el, fixture } = await render();
    const remove = el.querySelector<HTMLButtonElement>('.words__remove')!;
    expect(remove.getAttribute('aria-label')).toBe('Remove evaporation');
    remove.click();
    await fixture.whenStable();
    expect(notebook.count()).toBe(0);
    expect(announce).toHaveBeenCalledWith('evaporation removed from your words.');
    expect(el.querySelector('.empty-state')).not.toBeNull();
  });
});
