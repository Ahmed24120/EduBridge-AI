import type { Mock } from 'vitest';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AI_FETCH } from './core/ai-api';
import { ConnectivityService } from './core/connectivity.service';
import { ExplainService } from './core/explain.service';
import { MistakeNotebook } from './core/mistake-notebook';
import { WordNotebook } from './core/word-notebook';
import { getDemoLesson } from './demo/demo-lessons';
import { LessonFlowService } from './flow/lesson-flow.service';
import { ChatPage } from './pages/chat/chat-page';
import { InsightsPage } from './pages/insights/insights-page';
import { ReviewHub } from './pages/review/review-hub';
import { Start } from './pages/start/start';
import { WordsPage } from './pages/words/words-page';

/** PLAN-OFFLINE §4.1 and §4.2: what works without a connection, and what is disabled with a reason. */
describe('offline mode (review only)', () => {
  let fetchMock: Mock<typeof fetch>;
  let onLine = true;
  const CONTEXT = 'The plant takes in carbon dioxide from the air.';

  beforeEach(async () => {
    localStorage.clear();
    onLine = true;
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => onLine);
    fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: LiveAnnouncer, useValue: { announce: vi.fn().mockResolvedValue(undefined) } },
        { provide: AI_FETCH, useValue: ((input, init) => fetchMock(input, init)) as typeof fetch },
      ],
    }).compileComponents();
  });
  afterEach(() => vi.restoreAllMocks());

  function goOffline(): void {
    TestBed.inject(ConnectivityService);
    onLine = false;
    window.dispatchEvent(new Event('offline'));
  }
  const settle = async (fixture: { whenStable(): Promise<unknown> }) => {
    for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  };
  const buttons = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('button'));
  const button = (el: HTMLElement, text: string) => buttons(el).find((b) => b.textContent?.trim().startsWith(text));

  describe('word bubble', () => {
    it('a word already kept in « Words » is shown from the device; another word says it needs internet; no request', async () => {
      TestBed.inject(WordNotebook).add({
        text: 'stomata', textLanguage: 'en', helpLanguage: 'fr', translation: 'stomates', meaning: 'Small openings in a leaf.', lessonTitle: 'Photosynthesis',
      });
      goOffline();
      const service = TestBed.inject(ExplainService);
      const kept = await service.explain({ kind: 'word', text: 'Stomata', context: CONTEXT, textLanguage: 'en', helpLanguage: 'fr' });
      expect(kept).toMatchObject({ kind: 'word', language: 'fr', translation: 'stomates', meaning: 'Small openings in a leaf.' });
      await expect(
        service.explain({ kind: 'word', text: 'carbon', context: CONTEXT, textLanguage: 'en', helpLanguage: 'fr' }),
      ).rejects.toMatchObject({ kind: 'offline', message: 'This word explanation needs internet.' });
      await expect(
        service.explain({ kind: 'passage', text: CONTEXT, context: CONTEXT, textLanguage: 'en', helpLanguage: 'fr' }),
      ).rejects.toMatchObject({ kind: 'offline', message: 'This explanation needs internet.' });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('Start', () => {
    it('the draft stays, « Start » is disabled with the reason, nothing is sent, and saved or demo lessons open instead', async () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = TestBed.createComponent(Start);
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      document.body.appendChild(el);
      goOffline();
      const textarea = el.querySelector('textarea')!;
      textarea.value = 'Plants make their own food through photosynthesis. '.repeat(4);
      textarea.dispatchEvent(new Event('input'));
      await settle(fixture);

      const submit = el.querySelector<HTMLButtonElement>('button[type=submit]')!;
      expect(submit.getAttribute('aria-disabled')).toBe('true');
      expect(submit.getAttribute('aria-describedby')).toBe('start-offline');
      expect(el.querySelector('#start-offline')?.textContent).toContain(
        'Needs internet. You can open a saved lesson or a demo lesson instead.',
      );
      expect(button(el, 'Import a PDF or photo')!.getAttribute('aria-disabled')).toBe('true');
      submit.click();
      await settle(fixture);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(textarea.value).toContain('photosynthesis'); // the draft is kept
      expect(el.querySelector('.error-card')).toBeNull();

      const demo = el.querySelector('.start__offline button.list-row')!;
      expect(demo.textContent).toContain('Demo lesson');
      (demo as HTMLButtonElement).click();
      expect(navigate).toHaveBeenCalledWith(['/lesson']);
      expect(TestBed.inject(LessonFlowService).lesson()?.source).toBe('demo');
      el.remove();
    });

    it('back online: the button works again and the list of lessons to open is gone', async () => {
      const fixture = TestBed.createComponent(Start);
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      goOffline();
      await settle(fixture);
      expect(el.querySelector('.start__offline')).not.toBeNull();
      TestBed.inject(ConnectivityService).probe = async () => true;
      onLine = true;
      window.dispatchEvent(new Event('online'));
      await settle(fixture);
      expect(el.querySelector('.start__offline')).toBeNull();
      expect(el.querySelector('button[type=submit]')!.hasAttribute('aria-disabled')).toBe(false);
    });
  });

  describe('Ask', () => {
    it('a lesson of the student: the field stays, sending and quick actions are disabled with the reason, earlier answers can be read', async () => {
      TestBed.inject(LessonFlowService).start({ ...getDemoLesson('water-cycle')!, id: 'pasted-water', source: 'pasted' });
      const fixture = TestBed.createComponent(ChatPage);
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      goOffline();
      const field = el.querySelector('textarea')!;
      field.value = 'Why does water evaporate?';
      field.dispatchEvent(new Event('input'));
      await settle(fixture);

      expect(el.querySelector('#ask-offline')?.textContent).toContain('Ask needs internet. You can read your earlier conversations.');
      const send = button(el, 'Send question')!;
      expect(send.getAttribute('aria-disabled')).toBe('true');
      expect(send.getAttribute('aria-describedby')).toBe('ask-offline');
      expect(button(el, 'Give me an example')!.getAttribute('aria-disabled')).toBe('true');
      expect(button(el, 'Add photo or PDF')!.getAttribute('aria-disabled')).toBe('true');
      send.click();
      button(el, 'Give me an example')!.click();
      await settle(fixture);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(field.value).toBe('Why does water evaporate?'); // what was typed is kept
      expect(el.querySelector('[role=alert]')).toBeNull();
    });

    it('a demo lesson: the prepared guide still answers, online AI is not offered', async () => {
      TestBed.inject(LessonFlowService).startDemo('water-cycle');
      const fixture = TestBed.createComponent(ChatPage);
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      goOffline();
      await settle(fixture);
      const online = el.querySelector<HTMLInputElement>('input[type=checkbox]')!;
      expect(online.disabled).toBe(true);
      expect(online.checked).toBe(false);
      expect(el.textContent).toContain('Online AI needs internet. The prepared guide works without it.');
      button(el, 'Give me an example')!.click();
      await settle(fixture);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(el.textContent).toContain('Offline guide');
    });
  });

  describe('review screens', () => {
    it('Review, Words and Insights show what is saved and send no request at all', async () => {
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
      TestBed.inject(WordNotebook).add({ text: 'vapour', textLanguage: 'en', helpLanguage: 'ar', translation: 'بخار', meaning: 'A gas made of water.', lessonTitle: lesson.title });
      goOffline();
      const heading = async (page: Type<unknown>) => {
        const fixture = TestBed.createComponent(page);
        await settle(fixture);
        const text = fixture.nativeElement.querySelector('h1')?.textContent ?? '';
        fixture.destroy();
        return text;
      };
      expect(await heading(ReviewHub)).toContain('Review');
      expect(await heading(WordsPage)).toContain('Words');
      expect(await heading(InsightsPage)).toContain('Insights');
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
