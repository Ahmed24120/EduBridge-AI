import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { BARRIERS } from '../../shared/barriers';
import { BARRIER_TYPES, BarrierType } from '../../shared/models';
import { AdaptationClient } from '../../core/adaptation-client';
import { AiError } from '../../core/ai-api';
import { getDemoLesson } from '../../demo/demo-lessons';
import { singleQuestionLesson } from '../../flow/testing';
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

  it('LANGUAGE: shows "My language" (Arabic by default) first, each column with its lang/dir; switch to French', async () => {
    localStorage.removeItem('edubridge.help-language');
    const { fixture, el } = await renderFor('LANGUAGE');
    const originals = el.querySelectorAll('.pairs__cell:not(.pairs__cell--translation)');
    const translations = () => el.querySelectorAll('.pairs__cell--translation');
    expect(originals.length).toBe(flow.section()!.paragraphs.length);
    expect(translations().length).toBe(originals.length);
    expect(originals[0].getAttribute('lang')).toBe('en');
    expect(originals[0].getAttribute('dir')).toBe('ltr');
    expect(translations()[0].getAttribute('lang')).toBe('ar');
    expect(translations()[0].getAttribute('dir')).toBe('rtl');
    // Only languages other than the text's are offered.
    const buttons = [...el.querySelectorAll('.segmented__btn')].map((b) => b.getAttribute('lang'));
    expect(buttons).toEqual(['fr', 'ar']);

    const french = el.querySelector<HTMLButtonElement>('.segmented__btn[lang="fr"]')!;
    french.click();
    await fixture.whenStable();
    expect(french.getAttribute('aria-pressed')).toBe('true');
    expect(translations()[0].getAttribute('lang')).toBe('fr');
    expect(translations()[0].getAttribute('dir')).toBe('ltr');
  });

  it('LANGUAGE: with "My language" French, French is shown first', async () => {
    localStorage.setItem('edubridge.help-language', 'fr');
    const { el } = await renderFor('LANGUAGE');
    expect(el.querySelector('.pairs__cell--translation')?.getAttribute('lang')).toBe('fr');
    localStorage.removeItem('edubridge.help-language');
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
    flow.start(singleQuestionLesson('water-cycle'));
    flow.startCheck();
    flow.answer(flow.question()!.options.find((o) => o.barrier === 'DENSITY')!.id);
    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.adapt__header')?.textContent).toContain('Not quite');
  });

  describe('pasted lesson (adaptation made by the AI service)', () => {
    async function renderPasted(fetchAdaptation: Mock) {
      await TestBed.configureTestingModule({
        imports: [LessonPage],
        providers: [provideRouter([]), { provide: AdaptationClient, useValue: { fetch: fetchAdaptation } }],
      }).compileComponents();
      flow = TestBed.inject(LessonFlowService);
      const demo = getDemoLesson('water-cycle')!;
      flow.start({ ...demo, source: 'pasted', sections: demo.sections.map((s) => ({ ...s, adaptations: {} })) });
      flow.notUnderstood('DENSITY');
      const fixture = TestBed.createComponent(LessonPage);
      await fixture.whenStable();
      return { fixture, el: fixture.nativeElement as HTMLElement };
    }

    it('shows a calm waiting panel with the badge while the explanation is prepared', async () => {
      const { el } = await renderPasted(vi.fn().mockReturnValue(new Promise(() => undefined)));
      expect(el.querySelector('app-barrier-badge')).not.toBeNull();
      expect(el.querySelector('.adapt__loading')?.textContent).toContain('Preparing another way to explain this part');
      expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
    });

    it('on failure: clear message, "Try again" and "Use a demo lesson", never a raw error', async () => {
      const fetchAdaptation = vi
        .fn()
        .mockRejectedValueOnce(new AiError('busy', 'Too many requests right now. Please wait a minute.'))
        .mockResolvedValueOnce({ type: 'DENSITY', steps: ['First small step.', 'Second small step.'] });
      const { fixture, el } = await renderPasted(fetchAdaptation);
      await fixture.whenStable();
      const card = el.querySelector('.error-card')!;
      expect(card.textContent).toContain('Too many requests right now. Please wait a minute.');
      expect(card.querySelector('a')?.textContent?.trim()).toBe('Use a demo lesson');

      Array.from(card.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Try again')!.click();
      await fixture.whenStable();
      await fixture.whenStable();
      expect(el.querySelector('.error-card')).toBeNull();
      expect(el.textContent).toContain('First small step.');
    });
  });

  describe('"Why not this answer" (v2.1)', () => {
    async function wrongAnswer() {
      await TestBed.configureTestingModule({ imports: [LessonPage], providers: [provideRouter([])] }).compileComponents();
      flow = TestBed.inject(LessonFlowService);
      flow.start(singleQuestionLesson('water-cycle'));
      flow.startCheck();
      const q = flow.question()!;
      const chosen = q.options.find((o) => o.barrier === 'VOCABULARY')!;
      flow.answer(chosen.id);
      const fixture = TestBed.createComponent(LessonPage);
      await fixture.whenStable();
      return { el: fixture.nativeElement as HTMLElement, chosen };
    }

    it('after a wrong answer: the chosen answer and why it is not right, in the lesson language, before the new explanation', async () => {
      const { el, chosen } = await wrongAnswer();
      const box = el.querySelector('.why-not')!;
      expect(box.querySelector('h3')?.textContent).toContain('Why not this answer');
      expect(box.textContent).toContain(chosen.text);
      expect(box.textContent).toContain(chosen.why!);
      expect(box.querySelector('p')?.getAttribute('lang')).toBe('en');
      // It comes before the adapted content.
      const order = Array.from(el.querySelectorAll('.why-not, app-vocabulary-view, app-language-view, app-prerequisite-view, app-density-view'));
      expect(order[0]).toBe(box);
      expect(box.textContent?.toLowerCase()).not.toMatch(/wrong|bad|mistake/);
    });

    it('after "I didn\'t get this" there is no "Why not" box (nothing was answered)', async () => {
      const { el } = await renderFor('VOCABULARY');
      expect(el.querySelector('.why-not')).toBeNull();
    });
  });
});
