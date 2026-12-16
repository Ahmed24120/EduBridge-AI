import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { ChatPage } from './chat-page';
import { Conversations } from '../../core/conversations';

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
});
