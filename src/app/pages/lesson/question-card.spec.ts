import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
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
    flow.startDemo(demo);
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

  it('correct answer: success banner with icon + text, "Next section", inputs locked', async () => {
    const { fixture, el } = await render();
    pick(el, flow.question()!.correctOptionId);
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();

    expect(flow.phase()).toBe('passed');
    expect(el.querySelector('.success')?.textContent).toContain('Correct! You understood this section.');
    expect(el.querySelector('.success app-icon')).not.toBeNull();
    expect(el.querySelector('.option--correct')?.textContent).toContain('Correct');
    expect(el.querySelector('fieldset')?.disabled).toBe(true);
    expect(el.querySelector('button[type="submit"]')).toBeNull();
    expect(announce).toHaveBeenCalledWith('Correct! You understood this section.');

    const next = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Next section'))!;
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
    expect(el.querySelector('.success button')?.textContent).toContain('See your barrier map');
  });

  it('re-check uses the same screen with its own title', async () => {
    const { fixture, el } = await render();
    flow.answer(flow.question()!.options.find((o) => o.barrier)!.id);
    flow.tryAgain();
    await fixture.whenStable();
    expect(el.querySelector('h2')?.textContent).toContain('One more question');
    expect(el.querySelector('fieldset legend')?.textContent?.trim()).toBe(flow.question()!.prompt);
  });
});
