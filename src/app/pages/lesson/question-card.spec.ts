import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { singleQuestionLesson } from '../../flow/testing';
import { LessonPage } from './lesson-page';

describe('Question screen', () => {
  let flow: LessonFlowService;
  let announce: ReturnType<typeof vi.fn>;

  async function render(demo = 'water-cycle') {
    announce = vi.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [LessonPage],
      providers: [provideRouter([]), { provide: LiveAnnouncer, useValue: { announce } }],
    }).compileComponents();
    flow = TestBed.inject(LessonFlowService);
    // The one-question loop (lessons without a quiz); the v2.2 quiz has its own tests below.
    flow.start(singleQuestionLesson(demo));
    flow.startCheck();
    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el };
  }

  function pick(el: HTMLElement, optionId: string): void {
    const radio = el.querySelector<HTMLInputElement>(`input[type="radio"][value="${optionId}"]`)!;
    radio.click();
  }

  it('shows the question as a fieldset with legend and one radio per option', async () => {
    const { el } = await render();
    const q = flow.question()!;
    expect(el.querySelector('h2')?.textContent).toContain('Check your understanding');
    expect(el.querySelector('fieldset legend')?.textContent?.trim()).toBe(q.prompt);
    const radios = el.querySelectorAll<HTMLInputElement>('fieldset input[type="radio"]');
    expect(radios.length).toBe(q.options.length);
    radios.forEach((r) => expect(r.closest('label')).not.toBeNull());
    expect(el.querySelector('fieldset')?.getAttribute('lang')).toBe('en');
  });

  it('submit without an answer shows an inline error linked to the fieldset', async () => {
    const { fixture, el } = await render();
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(el.querySelector('#answer-error')?.textContent).toContain('Choose an answer first.');
    expect(el.querySelector('fieldset')?.getAttribute('aria-describedby')).toBe('answer-error');
    expect(flow.phase()).toBe('check');
  });

  it('correct answer: success banner with icon + text, "Next bite", inputs locked', async () => {
    const { fixture, el } = await render();
    pick(el, flow.question()!.correctOptionId);
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();

    expect(flow.phase()).toBe('passed');
    expect(el.querySelector('.success')?.textContent).toContain('Correct! You understood this bite.');
    expect(el.querySelector('.success app-icon')).not.toBeNull();
    expect(el.querySelector('.option--correct')?.textContent).toContain('Correct');
    expect(el.querySelector('fieldset')?.disabled).toBe(true);
    expect(el.querySelector('button[type="submit"]')).toBeNull();
    expect(announce).toHaveBeenCalledWith('Correct! You understood this bite.');

    const next = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Next bite'))!;
    next.click();
    await fixture.whenStable();
    expect(flow.phase()).toBe('read');
    expect(flow.progress()?.current).toBe(2);
  });

  it('wrong answer: announced, and the loop moves to ADAPT for that barrier', async () => {
    const { el } = await render();
    const wrong = flow.question()!.options.find((o) => o.barrier === 'VOCABULARY')!;
    pick(el, wrong.id);
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    expect(flow.phase()).toBe('adapt');
    expect(flow.barrier()).toBe('VOCABULARY');
    expect(announce.mock.calls[0][0]).toContain('Not quite');
  });

  it('on the last section the button says "See your barrier map"', async () => {
    const { fixture, el } = await render('adding-fractions');
    // Pass sections 1 and 2 directly through the flow, then answer section 3 in the UI.
    for (let i = 0; i < 2; i++) {
      flow.answer(flow.question()!.correctOptionId);
      flow.next();
      flow.startCheck();
    }
    await fixture.whenStable();
    pick(el, flow.question()!.correctOptionId);
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(el.querySelector('.action-bar button')?.textContent).toContain('See your barrier map');
  });

  it('re-check uses the same screen with its own title', async () => {
    const { fixture, el } = await render();
    flow.answer(flow.question()!.options.find((o) => o.barrier)!.id);
    flow.tryAgain();
    await fixture.whenStable();
    expect(el.querySelector('h2')?.textContent).toContain('One more question');
    expect(el.querySelector('fieldset legend')?.textContent?.trim()).toBe(flow.question()!.prompt);
  });

  describe('progressive hints (v2.1)', () => {
    const hintButton = (el: HTMLElement) =>
      Array.from(el.querySelectorAll<HTMLButtonElement>('.hint button')).find((b) => b.textContent?.trim()) ?? null;

    it('1st: the written hint (in the lesson language), announced; 2nd: one wrong answer removed; then no more hints', async () => {
      const { fixture, el } = await render();
      const q = flow.question()!;
      expect(hintButton(el)?.textContent?.trim()).toBe('Show a hint');
      expect(el.querySelector('.hint__text')).toBeNull();

      hintButton(el)!.click();
      await fixture.whenStable();
      const hint = el.querySelector('.hint__text')!;
      expect(hint.textContent).toContain(q.hint!);
      // The hint is its own block in the lesson language (never mixed with the English label).
      const text = hint.querySelector<HTMLElement>('p[lang]')!;
      expect(text.textContent?.trim()).toBe(q.hint);
      expect(text.getAttribute('lang')).toBe('en');
      expect(text.getAttribute('dir')).toBe('ltr');
      expect(hint.querySelector('.hint__label')?.textContent?.trim()).toBe('Hint');
      expect(announce).toHaveBeenCalledWith(`Hint: ${q.hint}`);
      expect(hintButton(el)?.textContent?.trim()).toBe('Remove one wrong answer');

      hintButton(el)!.click();
      await fixture.whenStable();
      const removed = el.querySelector('.option--removed')!;
      const input = removed.querySelector<HTMLInputElement>('input')!;
      expect(input.disabled).toBe(true);
      expect(input.value).not.toBe(q.correctOptionId);
      expect(removed.textContent).toContain('Removed by a hint'); // text, not only colour
      expect(announce.mock.calls.some((c) => String(c[0]).startsWith('One wrong answer removed:'))).toBe(true);
      expect(hintButton(el)).toBeNull();
      // The right answer is never removed, and hints do not change the loop.
      expect(flow.phase()).toBe('check');
      expect(flow.state()?.lookups).toEqual([]);
    });

    it('the removed answer is one the student had not chosen', async () => {
      const { fixture, el } = await render();
      const q = flow.question()!;
      const wrong = q.options.filter((o) => o.id !== q.correctOptionId);
      pick(el, wrong[0].id);
      await fixture.whenStable();
      hintButton(el)!.click(); // text hint
      hintButton(el)!.click(); // removal
      await fixture.whenStable();
      expect(el.querySelector<HTMLInputElement>('.option--removed input')!.value).not.toBe(wrong[0].id);
      expect(el.querySelector<HTMLInputElement>(`input[value="${wrong[0].id}"]`)!.checked).toBe(true);
    });

    it('no hint UI once the answer is right', async () => {
      const { fixture, el } = await render();
      pick(el, flow.question()!.correctOptionId);
      el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      await fixture.whenStable();
      expect(el.querySelector('.hint')).toBeNull();
    });
  });

  describe('v2.2 quiz (demo lessons)', () => {
    async function renderQuiz() {
      announce = vi.fn().mockResolvedValue(undefined);
      await TestBed.configureTestingModule({
        imports: [LessonPage],
        providers: [provideRouter([]), { provide: LiveAnnouncer, useValue: { announce } }],
      }).compileComponents();
      flow = TestBed.inject(LessonFlowService);
      flow.startDemo('water-cycle');
      flow.startCheck();
      const fixture = TestBed.createComponent(LessonPage);
      await fixture.whenStable();
      return { fixture, el: fixture.nativeElement as HTMLElement };
    }
    const settle = async (fixture: { whenStable(): Promise<unknown> }) => {
      await new Promise((r) => setTimeout(r));
      await fixture.whenStable();
    };
    const button = (el: HTMLElement, text: string) =>
      Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.trim().startsWith(text)) ?? null;

    it('"Question 1 of 4" with an accessible progress bar', async () => {
      const { el } = await renderQuiz();
      const total = flow.quiz()!.questions.length;
      expect(el.querySelector('#quiz-label')?.textContent).toContain(`Question 1 of ${total}`);
      const bar = el.querySelector('.quiz-progress [role="progressbar"]')!;
      expect(bar.getAttribute('aria-valuetext')).toBe(`Question 1 of ${total}`);
    });

    it('a wrong answer: "Your answer", "Right answer", the explanation, announced; then "Next question" keeps going', async () => {
      const { fixture, el } = await renderQuiz();
      const q = flow.question()!;
      const wrong = q.options.find((o) => o.barrier && o.why)!;
      pick(el, wrong.id);
      el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      await settle(fixture);
      expect(flow.phase()).toBe('answered');
      expect(el.querySelector('.option--chosen-wrong')?.textContent).toContain('Your answer');
      expect(el.querySelector('.option--correct')?.textContent).toContain('Right answer');
      expect(el.querySelector('.why-not')?.textContent).toContain(wrong.why!);
      expect(el.querySelector<HTMLFieldSetElement>('fieldset')!.disabled).toBe(true);
      expect(announce.mock.calls.some((c) => String(c[0]).startsWith('Not this one.'))).toBe(true);
      expect(document.activeElement?.textContent).toContain('Next question');

      button(el, 'Next question')!.click();
      await settle(fixture);
      expect(flow.phase()).toBe('check');
      expect(el.querySelector('#quiz-label')?.textContent).toContain('Question 2 of');
      // A new question starts clean: no chosen answer, hints back.
      expect(el.querySelector<HTMLInputElement>('input[type="radio"]:checked')).toBeNull();
      expect(button(el, 'Show a hint')).not.toBeNull();
    });

    it('all right: "Finish the quiz", then "All 4 right!" and "Next bite"', async () => {
      const { fixture, el } = await renderQuiz();
      const total = flow.quiz()!.questions.length;
      for (let i = 0; i < total; i++) {
        pick(el, flow.question()!.correctOptionId);
        el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
        await settle(fixture);
        expect(el.querySelector('.success')?.textContent).toContain('Right!');
        const label = i === total - 1 ? 'Finish the quiz' : 'Next question';
        button(el, label)!.click();
        await settle(fixture);
      }
      expect(flow.phase()).toBe('passed');
      expect(el.querySelector('.success')?.textContent).toContain(`All ${total} right! You understood this bite.`);
      expect(button(el, 'Next bite')).not.toBeNull();
    });
  });
});
