import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { BARRIERS } from '../../shared/barriers';
import { BARRIER_TYPES, BarrierType } from '../../shared/models';
import { LessonPage } from './lesson-page';

describe('Adaptation screens', () => {
  let flow: LessonFlowService;

  async function renderFor(reason: BarrierType) {
    await TestBed.configureTestingModule({ imports: [LessonPage], providers: [provideRouter([])] }).compileComponents();
    flow = TestBed.inject(LessonFlowService);
    flow.startDemo('water-cycle');
    flow.notUnderstood(reason);
    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  for (const type of BARRIER_TYPES) {
    it(`${type}: shows its badge (icon + label) and the honest hypothesis`, async () => {
      const { el } = await renderFor(type);
      expect(flow.phase()).toBe('adapt');
      const badge = el.querySelector('app-barrier-badge .badge')!;
      expect(badge.textContent?.trim()).toBe(BARRIERS[type].label);
      expect(badge.getAttribute('data-barrier')).toBe(type);
      expect(badge.querySelector('svg')).not.toBeNull();
      expect(el.querySelector('.adapt__header')?.textContent).toContain(BARRIERS[type].hypothesis);
    });
  }

  it('never uses the word "diagnosis" and says where the idea comes from', async () => {
    const { el } = await renderFor('DENSITY');
    expect(el.textContent?.toLowerCase()).not.toContain('diagnos');
    expect(el.querySelector('.adapt__header')?.textContent).toContain('Thanks for telling us.');
  });

  it('VOCABULARY: hard words are <dfn> with their definition inline', async () => {
    const { el } = await renderFor('VOCABULARY');
    const terms = Array.from(el.querySelectorAll('dfn')).map((d) => d.textContent?.trim());
    expect(terms).toContain('water vapour');
    const dfn = Array.from(el.querySelectorAll('dfn')).find((d) => d.textContent?.trim() === 'water vapour')!;
    expect(dfn.nextElementSibling?.textContent).toContain('water in the form of a gas');
  });

  it('LANGUAGE: original and translation paired, each with lang/dir; switch to Arabic', async () => {
    const { fixture, el } = await renderFor('LANGUAGE');
    const originals = el.querySelectorAll('.pairs__cell:not(.pairs__cell--translation)');
    const translations = () => el.querySelectorAll('.pairs__cell--translation');
    expect(originals.length).toBe(flow.section()!.paragraphs.length);
    expect(translations().length).toBe(originals.length);
    expect(originals[0].getAttribute('lang')).toBe('en');
    expect(translations()[0].getAttribute('lang')).toBe('fr');

    const arabic = el.querySelector<HTMLButtonElement>('.segmented__btn[lang="ar"]')!;
    arabic.click();
    await fixture.whenStable();
    expect(arabic.getAttribute('aria-pressed')).toBe('true');
    expect(translations()[0].getAttribute('lang')).toBe('ar');
    expect(translations()[0].getAttribute('dir')).toBe('rtl');
  });

  it('MISSING_PREREQUISITE: a quick step back with an example, then the section again', async () => {
    const { el } = await renderFor('MISSING_PREREQUISITE');
    const box = el.querySelector('.step-back')!;
    expect(box.textContent).toContain('First, a quick step back');
    expect(box.textContent).toContain('The three states of water');
    expect(box.textContent).toContain('For example');
    expect(el.querySelector('.section-text')?.textContent).toContain(flow.section()!.paragraphs[0]);
  });

  it('DENSITY: steps appear one at a time with "Next step"', async () => {
    const { fixture, el } = await renderFor('DENSITY');
    const total = flow.adaptation()!.type === 'DENSITY' ? (flow.adaptation() as { steps: string[] }).steps.length : 0;
    expect(el.querySelector('#step-count')?.textContent).toContain(`Step 1 of ${total}`);
    expect(el.querySelectorAll('.steps__item').length).toBe(1);

    for (let i = 1; i < total; i++) {
      Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Next step'))!.click();
      await fixture.whenStable();
    }
    expect(el.querySelectorAll('.steps__item').length).toBe(total);
    expect(el.textContent).toContain("That's every step.");
  });

  it('without speech support, says so instead of failing silently', async () => {
    const { el } = await renderFor('DENSITY');
    expect(el.querySelector('.read-aloud__problem')?.textContent).toContain('Reading aloud is not available in this browser.');
  });

  it('"Try again" opens the re-check question', async () => {
    const { el } = await renderFor('VOCABULARY');
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Try again')!.click();
    expect(flow.phase()).toBe('recheck');
  });

  it('after a wrong answer the header says "Not quite"', async () => {
    await TestBed.configureTestingModule({ imports: [LessonPage], providers: [provideRouter([])] }).compileComponents();
    flow = TestBed.inject(LessonFlowService);
    flow.startDemo('water-cycle');
    flow.startCheck();
    flow.answer(flow.question()!.options.find((o) => o.barrier === 'DENSITY')!.id);
    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.adapt__header')?.textContent).toContain('Not quite');
  });
});
