import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MistakeNotebook } from '../../core/mistake-notebook';
import { WordNotebook } from '../../core/word-notebook';
import { getDemoLesson } from '../../demo/demo-lessons';
import { ReviewHub } from './review-hub';

describe('Review page', () => {
  let announce: ReturnType<typeof vi.fn>;
  beforeEach(async () => {
    localStorage.clear();
    announce = vi.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [ReviewHub],
      providers: [provideRouter([]), { provide: LiveAnnouncer, useValue: { announce } }],
    }).compileComponents();
  });

  async function render() {
    const fixture = TestBed.createComponent(ReviewHub);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function addMistake(): void {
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
  }

  it('nothing yet: one sentence and one action', async () => {
    const { el } = await render();
    expect(el.querySelector('h1')?.textContent).toContain('Review');
    expect(el.querySelector('.empty-state')?.textContent).toContain('Nothing to review yet');
    expect(el.querySelectorAll('.skeuo-amber')).toHaveLength(1);
  });

  it('questions to fix come first: "Practise my questions" is THE primary button; words are secondary', async () => {
    addMistake();
    TestBed.inject(WordNotebook).add({ text: 'vapour', textLanguage: 'en', helpLanguage: 'ar', translation: 'بخار', meaning: null, lessonTitle: 'x' });
    const { el } = await render();
    const primary = el.querySelectorAll<HTMLAnchorElement>('.skeuo-amber');
    expect(primary).toHaveLength(1);
    expect(primary[0].textContent?.trim()).toBe('Practise my questions');
    expect(primary[0].getAttribute('href')).toBe('/review/questions');
    expect(el.textContent).toContain('1 question · 1 ready to practise now.');
    const words = Array.from(el.querySelectorAll('a')).find((a) => a.textContent?.trim() === 'Review my words')!;
    expect(words.classList).toContain('btn--secondary');
    expect(Array.from(el.querySelectorAll('a')).some((a) => a.getAttribute('href') === '/words')).toBe(true);
  });

  it('reopens an individual corrected question with its original reasoning', async () => {
    addMistake();
    const store = TestBed.inject(MistakeNotebook);
    const original = store.mistakes()[0];
    store.answer(original.id, true);
    const {el} = await render();
    expect(el.textContent).toContain('Successfully corrected');
    expect(el.querySelector('details')?.textContent).toContain(original.question.explanation);
    expect(el.querySelector('a[href*="item="]')?.getAttribute('href')).toContain(encodeURIComponent(original.id));
  });

  it('each question is listed in its language, with a remove button named after it', async () => {
    addMistake();
    const { fixture, el } = await render();
    const row = el.querySelector('.review-hub__row')!;
    expect(row.querySelector('span[lang="en"]')?.textContent).toContain('What makes water evaporate?');
    const remove = row.querySelector<HTMLButtonElement>('.review-hub__remove')!;
    expect(remove.getAttribute('aria-label')).toBe('Remove this question: What makes water evaporate?');
    remove.click();
    await fixture.whenStable();
    expect(TestBed.inject(MistakeNotebook).count()).toBe(0);
    expect(announce).toHaveBeenCalledWith('Question removed from your review.');
  });
});
