import { LiveAnnouncer } from '@angular/cdk/a11y';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { singleQuestionLesson } from '../../flow/testing';
import { LessonPage } from './lesson-page';

describe('Re-check, "Barrier cleared" and another strategy (UI)', () => {
  let flow: LessonFlowService;
  let announce: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<LessonPage>;
  let el: HTMLElement;

  beforeEach(async () => {
    announce = vi.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [LessonPage],
      providers: [provideRouter([]), { provide: LiveAnnouncer, useValue: { announce } }],
    }).compileComponents();
    flow = TestBed.inject(LessonFlowService);
    flow.start(singleQuestionLesson('water-cycle')); // the one-question loop (see question-card.spec for the quiz)
    fixture = TestBed.createComponent(LessonPage);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const button = (text: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.includes(text))!;

  async function answerInUi(correct: boolean): Promise<void> {
    const q = flow.question()!;
    const option = correct ? q.options.find((o) => o.id === q.correctOptionId)! : q.options.find((o) => o.barrier)!;
    el.querySelector<HTMLInputElement>(`input[type="radio"][value="${option.id}"]`)!.click();
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
  }

  async function click(text: string): Promise<void> {
    button(text).click();
    await fixture.whenStable();
  }

  const badgeText = () => el.querySelector('.adapt__header .badge')?.textContent?.trim();

  it('re-check passed: "Barrier cleared" card, announced, then next bite', async () => {
    await click('Check my understanding');
    await answerInUi(false);
    expect(flow.phase()).toBe('adapt');
    await click('Try again');
    expect(el.querySelector('h2')?.textContent).toContain('One more question');

    await answerInUi(true);
    await new Promise((r) => setTimeout(r));
    expect(flow.phase()).toBe('cleared');
    expect(el.querySelector('#result-title')?.textContent).toContain('Barrier cleared');
    expect(el.querySelector('.result')?.textContent).toContain('You got past it.');
    expect(el.querySelector('.result')?.textContent).toContain('helped with this part');
    // A small drawn arch, decorative; no points, no badge to collect.
    expect(el.querySelector('.result svg.result__art')?.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('.result')?.textContent).not.toMatch(/points?|badge|level up|streak/i);
    expect(announce.mock.calls.some((c) => String(c[0]).startsWith('Barrier cleared. You got past it.'))).toBe(true);

    await click('Next bite');
    expect(flow.phase()).toBe('read');
    expect(flow.progress()?.current).toBe(2);
  });

  it('fail → another strategy → fail → "still hard" with the strategies tried', async () => {
    await click('Check my understanding');
    await answerInUi(false);
    const first = badgeText();

    await click('Try again');
    await answerInUi(false);
    expect(flow.phase()).toBe('adapt');
    const second = badgeText();
    expect(second).not.toBe(first);
    expect(el.querySelector('.adapt__header')?.textContent).toContain('Still not quite');

    await click('Try again');
    await answerInUi(false);
    await new Promise((r) => setTimeout(r));
    expect(flow.phase()).toBe('still-hard');
    expect(el.querySelector('#result-title')?.textContent).toContain("Still hard, and that's okay");
    const tried = Array.from(el.querySelectorAll('.result__tried .badge')).map((b) => b.textContent?.trim());
    expect(tried).toEqual([first, second]);
    expect(el.querySelector('.result')?.textContent).toContain('marked on your barrier map');
    // The question screen did not claim "let's look another way" when nothing was left.
    expect(announce.mock.calls.at(-1)?.[0]).toContain('still hard');
  });
});
