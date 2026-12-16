import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { ChatPage } from './chat-page';
import { Conversations } from '../../core/conversations';
import { AI_FETCH } from '../../core/ai-api';
import { getDemoLesson } from '../../demo/demo-lessons';

describe('lesson chat', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [ChatPage], providers: [provideRouter([])] });
  });
  it('does not invent a course when none is active', async () => {
    const fixture = TestBed.createComponent(ChatPage);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-tutor-panel')).toBeNull();
  });
  it('continues a local thread against its original lesson after navigating away', async () => {
    const flow = TestBed.inject(LessonFlowService);
    flow.startDemo('water-cycle');
    const first = TestBed.createComponent(ChatPage);
    await first.whenStable();
    const click = (root: HTMLElement, text: string) =>
      Array.from(root.querySelectorAll('button'))
        .find((b) => b.textContent?.includes(text))!
        .click();
    click(first.nativeElement, 'Give me an example');
    await first.whenStable();
    first.destroy();
    flow.startDemo('adding-fractions');
    const next = TestBed.createComponent(ChatPage);
    await next.whenStable();
    click(next.nativeElement, 'The water cycle');
    await next.whenStable();
    click(next.nativeElement, 'Explain differently');
    await next.whenStable();
    const chats = TestBed.inject(Conversations).all();
    expect(chats).toHaveLength(1);
    expect(chats[0].turns).toHaveLength(2);
    expect(chats[0].lessonId).toBe('water-cycle');
    expect(flow.lesson()?.id).toBe('adding-fractions');
  });

  it('v3: an error leaves an action: the calm limit message, then « Try again » sends the same question', async () => {
    const replies = [
      new Response(JSON.stringify({ error: { code: 'rate_limited', message: 'x' } }), { status: 429 }),
      new Response(JSON.stringify({ reply: { answer: 'Water turns into vapour.', confidence: 'high', basedOnCourse: false } }), { status: 200 }),
    ];
    const fetchMock = vi.fn(async () => replies.shift()!);
    TestBed.overrideProvider(AI_FETCH, { useValue: fetchMock as unknown as typeof fetch });
    const flow = TestBed.inject(LessonFlowService);
    flow.start({ ...getDemoLesson('water-cycle')!, id: 'pasted-water', source: 'pasted' });
    const fixture = TestBed.createComponent(ChatPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector('textarea')!;
    field.value = 'What is evaporation?';
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    const button = (text: string) => Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === text)!;
    button('Send question').click();
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    expect(el.querySelector('[role=alert]')?.textContent).toContain(
      "You've reached the limit for now. Try again in a few minutes. Demo lessons still work.",
    );
    button('Try again').click();
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(el.textContent).toContain('Water turns into vapour.');
    expect(el.querySelector('[role=alert]')).toBeNull();
  });
});
