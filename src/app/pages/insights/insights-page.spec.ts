import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BarrierMapStore } from '../../core/barrier-map.store';
import { InsightsPage } from './insights-page';

describe('Insights page', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({ imports: [InsightsPage], providers: [provideRouter([])] }).compileComponents();
  });

  async function render() {
    const fixture = TestBed.createComponent(InsightsPage);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  function seed(): void {
    const store = TestBed.inject(BarrierMapStore);
    store.save(
      {
        lessonId: 'water-cycle',
        lessonTitle: 'The water cycle',
        entries: [
          { sectionId: 'evaporation', sectionTitle: 'Evaporation', barriers: [], status: 'no-barrier' },
          { sectionId: 'condensation', sectionTitle: 'Condensation', barriers: ['VOCABULARY'], status: 'cleared' },
        ],
      },
      1,
    );
    store.save(
      {
        lessonId: 'pasted-ar',
        lessonTitle: 'دورة الماء',
        entries: [
          {
            sectionId: 's1',
            sectionTitle: 'سقوط المطر',
            barriers: ['DENSITY', 'LANGUAGE'],
            status: 'still-hard',
            question: 'لماذا يسقط المطر؟',
          },
        ],
      },
      2,
    );
  }

  it('one h1, three plain lists and the last lesson map; no score, no percentage, no diagnosis', async () => {
    seed();
    const el = await render();
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(el.querySelector('h1')?.textContent).toContain('Insights');
    expect(Array.from(el.querySelectorAll('h2')).map((h) => h.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Hard for you',
      'Understood after another explanation',
      'Questions to revisit',
      'Your last lesson: دورة الماء',
    ]);
    expect(el.textContent).not.toMatch(/%|score|diagnos|level/i);
  });

  it('"Hard for you" lists the still-hard bite with its lesson and the ways tried, each text in its own language', async () => {
    seed();
    const el = await render();
    const row = el.querySelector('[aria-labelledby="hard-title"] .insights__row')!;
    const [title, lesson] = Array.from(row.querySelectorAll<HTMLElement>('.insights__text > span'));
    expect(title.textContent?.trim()).toBe('سقوط المطر');
    expect(title.getAttribute('lang')).toBe('ar');
    expect(title.getAttribute('dir')).toBe('rtl');
    expect(lesson.textContent?.trim()).toBe('دورة الماء');
    expect(row.querySelectorAll('.badge')).toHaveLength(2);
  });

  it('"Understood after another explanation" says what helped; "Questions to revisit" shows the question in its language', async () => {
    seed();
    const el = await render();
    const cleared = el.querySelector('[aria-labelledby="cleared-title"]')!;
    expect(cleared.textContent).toContain('Condensation');
    expect(cleared.textContent).toContain('What helped: Hard words');
    const question = el.querySelector<HTMLElement>('[aria-labelledby="questions-title"] .insights__text > span')!;
    expect(question.textContent?.trim()).toBe('لماذا يسقط المطر؟');
    expect(question.getAttribute('dir')).toBe('rtl');
  });

  it('empty lists say so calmly', async () => {
    TestBed.inject(BarrierMapStore).save({
      lessonId: 'w',
      lessonTitle: 'The water cycle',
      entries: [{ sectionId: 'e', sectionTitle: 'Evaporation', barriers: [], status: 'no-barrier' }],
    });
    const el = await render();
    expect(el.textContent).toContain('Nothing is still hard in your recent lessons.');
    expect(el.textContent).toContain('No question to revisit right now.');
  });

  it('nothing yet: one sentence and one action', async () => {
    const el = await render();
    expect(el.querySelector('.empty-state')?.textContent).toContain('Finish a lesson');
    expect(el.querySelectorAll('.skeuo-amber')).toHaveLength(1);
  });
});
