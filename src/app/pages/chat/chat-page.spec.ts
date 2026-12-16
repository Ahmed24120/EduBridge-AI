import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { ChatPage } from './chat-page';
import { Conversations } from '../../core/conversations';
import { AI_FETCH } from '../../core/ai-api';
import { CourseStore } from '../../core/course-store';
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

  it('v3: a photo or PDF is attached to ONE question, can join the course, and is never used again', async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      bodies.push({ url, ...JSON.parse(init.body as string) });
      if (url.endsWith('/extract-text'))
        return new Response(JSON.stringify({ extraction: { text: 'Exercise 4. Explain why ice floats on water.', language: 'en', truncated: false } }), { status: 200 });
      return new Response(JSON.stringify({ reply: { answer: 'Ice is less dense than water.', confidence: 'high', basedOnCourse: true, sourceReference: 'Explain why ice floats on water.' } }), { status: 200 });
    });
    TestBed.overrideProvider(AI_FETCH, { useValue: fetchMock as unknown as typeof fetch });
    TestBed.inject(LessonFlowService).start({ ...getDemoLesson('water-cycle')!, id: 'pasted-water', source: 'pasted' });
    const fixture = TestBed.createComponent(ChatPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r));
      await fixture.whenStable();
    };
    const button = (text: string) => Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim().startsWith(text))!;
    const input = el.querySelector<HTMLInputElement>('.tutor__attach input[type=file]')!;
    expect(button('Add photo or PDF')).toBeTruthy();

    // Too big: clear message, nothing sent.
    Object.defineProperty(input, 'files', { value: [new File([new Uint8Array(11 * 1024 * 1024)], 'big.pdf', { type: 'application/pdf' })], configurable: true });
    input.dispatchEvent(new Event('change'));
    await settle();
    expect(el.querySelector('.tutor__attach .inline-error')?.textContent).toContain('too big');
    expect(fetchMock).not.toHaveBeenCalled();

    Object.defineProperty(input, 'files', { value: [new File(['%PDF-1.4 sheet'], 'sheet.pdf', { type: 'application/pdf' })], configurable: true });
    input.dispatchEvent(new Event('change'));
    await settle();
    expect(el.querySelector('.tutor__chip')?.textContent).toContain('Attached: sheet.pdf');

    button('Add to my course').click();
    await settle();
    expect(TestBed.inject(CourseStore).current()!.documents.map((d) => [d.name, d.type])).toEqual([['sheet.pdf', 'notes']]);
    expect(fetchMock).toHaveBeenCalledTimes(1); // no new AI use to add it

    const field = el.querySelector<HTMLTextAreaElement>('textarea')!;
    field.value = 'How do I answer exercise 4?';
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    button('Send question').click();
    await settle();
    expect(bodies[1]['attachment']).toEqual({ name: 'sheet.pdf', text: 'Exercise 4. Explain why ice floats on water.' });
    expect(el.querySelector('.tutor__chip')).toBeNull();
    expect(el.querySelector('.tutor__attached-name')?.textContent).toContain('sheet.pdf');

    field.value = 'And why does it matter?';
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    button('Send question').click();
    await settle();
    expect(bodies[2]['attachment']).toBeUndefined();
  });
});
