import type { Mock } from 'vitest';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { routes } from '../../app.routes';
import { AI_FETCH } from '../../core/ai-api';
import { getDemoLesson } from '../../demo/demo-lessons';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { MAX_LESSON_CHARS } from '../../shared/models';
import { Start } from './start';

describe('Start screen', () => {
  let announce: ReturnType<typeof vi.fn>;
  let fetchMock: Mock<typeof fetch>;
  const LESSON_TEXT = 'Plants make their own food through photosynthesis. '.repeat(4);

  beforeEach(async () => {
    announce = vi.fn().mockResolvedValue(undefined);
    fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    await TestBed.configureTestingModule({
      imports: [Start],
      providers: [
        provideRouter([]),
        { provide: LiveAnnouncer, useValue: { announce } },
        { provide: AI_FETCH, useValue: ((input, init) => fetchMock(input, init)) as typeof fetch },
      ],
    }).compileComponents();
  });

  async function render() {
    const fixture = TestBed.createComponent(Start);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    return { fixture, el };
  }

  function type(el: HTMLElement, value: string): void {
    const textarea = el.querySelector('textarea')!;
    textarea.value = value;
    textarea.dispatchEvent(new Event('input'));
  }

  it('routes "/" and "/start" exist', () => {
    expect(routes.map((r) => r.path)).toEqual(expect.arrayContaining(['', 'start']));
  });

  it('empty submit: inline error linked to the field, and focus on the field', async () => {
    const { fixture, el } = await render();
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();

    const textarea = el.querySelector('textarea')!;
    expect(el.querySelector('#lesson-error')?.textContent).toContain('Paste some lesson text first.');
    expect(textarea.getAttribute('aria-invalid')).toBe('true');
    expect(textarea.getAttribute('aria-describedby')).toContain('lesson-error');
    expect(document.activeElement).toBe(textarea);
    expect(el.querySelector('.error-card')).toBeNull();
  });

  async function submitAndWait(fixture: { whenStable(): Promise<unknown> }, el: HTMLElement): Promise<void> {
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  }

  it('too short: message under the field, focus on the field, no AI call', async () => {
    const { fixture, el } = await render();
    type(el, 'hi i want to explain the future forms');
    await submitAndWait(fixture, el);

    expect(el.querySelector('#lesson-error')?.textContent).toContain('too short to make a lesson');
    expect(el.querySelector('.error-card')).toBeNull();
    expect(document.activeElement).toBe(el.querySelector('textarea'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('AI unavailable: clear error card (no technical error) with "Use a demo lesson" that moves focus to the demos', async () => {
    const { fixture, el } = await render();
    type(el, LESSON_TEXT);
    await submitAndWait(fixture, el);

    const card = el.querySelector('.error-card');
    expect(card?.textContent).toContain("We couldn't prepare this lesson right now");
    expect(card?.textContent).toContain('The AI service is not available right now');
    expect(card?.textContent).not.toContain('Failed to fetch');
    expect(el.querySelector('#lesson-error')).toBeNull();
    expect(announce).toHaveBeenCalled();

    card!.querySelector('button')!.click();
    expect(document.activeElement?.closest('.demo-list')).not.toBeNull();
  });

  it('shows the message written by the AI function (e.g. rate limit)', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'rate_limited', message: 'Please wait a while, or use a demo lesson.' } }), {
        status: 429,
      }),
    );
    const { fixture, el } = await render();
    type(el, LESSON_TEXT);
    await submitAndWait(fixture, el);
    expect(el.querySelector('.error-card')?.textContent).toContain('Please wait a while');
  });

  it('success: sends the text to analyze-lesson, starts the pasted lesson and opens /lesson', async () => {
    const lesson = { ...getDemoLesson('water-cycle')!, id: 'pasted-abc', source: 'pasted' };
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ lesson, cached: false }), { status: 200 }));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { fixture, el } = await render();
    type(el, LESSON_TEXT);
    await submitAndWait(fixture, el);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/functions\/v1\/analyze-lesson$/);
    expect(JSON.parse(init.body as string)).toEqual({ text: LESSON_TEXT.trim(), language: 'en' });
    expect(TestBed.inject(LessonFlowService).lesson()?.id).toBe('pasted-abc');
    expect(navigate).toHaveBeenCalledWith(['/lesson']);
  });

  it('Arabic lesson language sets lang="ar" and dir="rtl" on the text field', async () => {
    const { fixture, el } = await render();
    const arabic = el.querySelector<HTMLInputElement>('input[value="ar"]')!;
    arabic.click();
    await fixture.whenStable();
    const textarea = el.querySelector('textarea')!;
    expect(textarea.getAttribute('lang')).toBe('ar');
    expect(textarea.getAttribute('dir')).toBe('rtl');
    expect(arabic.closest('label')?.getAttribute('lang')).toBe('ar');
  });

  it('announces the character count only at 90 % and 100 %', async () => {
    const { el } = await render();
    type(el, 'a'.repeat(100));
    expect(announce).not.toHaveBeenCalled();
    type(el, 'a'.repeat(MAX_LESSON_CHARS * 0.9));
    type(el, 'a'.repeat(MAX_LESSON_CHARS * 0.9 + 5));
    expect(announce).toHaveBeenCalledTimes(1);
    type(el, 'a'.repeat(MAX_LESSON_CHARS));
    expect(announce).toHaveBeenCalledTimes(2);
    expect(announce.mock.calls[1][0]).toContain('Character limit reached');
  });

  it('a demo lesson starts the loop and opens the lesson screen', async () => {
    const { el } = await render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const demoButtons = el.querySelectorAll<HTMLButtonElement>('.demo-card');
    expect(demoButtons.length).toBe(2);

    demoButtons[0].click();
    expect(TestBed.inject(LessonFlowService).lesson()?.id).toBe('water-cycle');
    expect(navigate).toHaveBeenCalledWith(['/lesson']);
  });
});
