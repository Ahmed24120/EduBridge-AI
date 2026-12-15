import type { Mock } from 'vitest';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { routes } from '../../app.routes';
import { AI_FETCH } from '../../core/ai-api';
import { getDemoLesson } from '../../demo/demo-lessons';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { MAX_FILE_BYTES, MAX_LESSON_CHARS, MAX_SOURCE_CHARS } from '../../shared/models';
import { Start } from './start';

describe('Start screen', () => {
  let announce: ReturnType<typeof vi.fn>;
  let fetchMock: Mock<typeof fetch>;
  const LESSON_TEXT = 'Plants make their own food through photosynthesis. '.repeat(4);

  beforeEach(async () => {
    localStorage.clear();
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
    expect(JSON.parse(init.body as string)).toEqual({ text: LESSON_TEXT.trim(), language: 'en', part: 0 });
    expect(TestBed.inject(LessonFlowService).lesson()?.id).toBe('pasted-abc');
    expect(navigate).toHaveBeenCalledWith(['/lesson']);
  });

  it('English text, My language Arabic (bug): the text stays English, Arabic is only the help language', async () => {
    const { fixture, el } = await render();
    type(el, LESSON_TEXT);
    await fixture.whenStable();
    const textarea = el.querySelector('textarea')!;
    expect(textarea.getAttribute('lang')).toBe('en');
    expect(textarea.getAttribute('dir')).toBe('ltr');
    expect(el.querySelector<HTMLInputElement>('input[name="text-language"][value="en"]')!.checked).toBe(true);
    // "My language" is Arabic by default, and each choice carries its own lang/dir.
    const helpArabic = el.querySelector<HTMLInputElement>('input[name="help-language"][value="ar"]')!;
    expect(helpArabic.checked).toBe(true);
    expect(helpArabic.closest('label')?.getAttribute('dir')).toBe('rtl');

    const lesson = { ...getDemoLesson('water-cycle')!, id: 'pasted-abc', source: 'pasted' };
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ lesson, cached: false }), { status: 200 }));
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await submitAndWait(fixture, el);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string).language).toBe('en');
  });

  it('Arabic text, My language French: the field is Arabic RTL and French is saved as help language', async () => {
    const { fixture, el } = await render();
    type(el, 'تصنع النباتات غذاءها بنفسها في أوراقها، وتسمى هذه العملية البناء الضوئي.');
    el.querySelector<HTMLInputElement>('input[name="help-language"][value="fr"]')!.click();
    await fixture.whenStable();
    const textarea = el.querySelector('textarea')!;
    expect(textarea.getAttribute('lang')).toBe('ar');
    expect(textarea.getAttribute('dir')).toBe('rtl');
    expect(el.querySelector<HTMLInputElement>('input[name="text-language"][value="ar"]')!.checked).toBe(true);
    expect(localStorage.getItem('edubridge.help-language')).toBe('fr');
  });

  it('the student can correct the detected text language', async () => {
    const { fixture, el } = await render();
    type(el, LESSON_TEXT);
    el.querySelector<HTMLInputElement>('input[name="text-language"][value="fr"]')!.click();
    await fixture.whenStable();
    expect(el.querySelector('textarea')!.getAttribute('lang')).toBe('fr');
  });

  it('announces the character count only at 90 % and 100 %', async () => {
    const { el } = await render();
    type(el, 'a'.repeat(100));
    expect(announce).not.toHaveBeenCalled();
    type(el, 'a'.repeat(MAX_SOURCE_CHARS * 0.9));
    type(el, 'a'.repeat(MAX_SOURCE_CHARS * 0.9 + 5));
    expect(announce).toHaveBeenCalledTimes(1);
    type(el, 'a'.repeat(MAX_SOURCE_CHARS));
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
  describe('import a PDF or a photo', () => {
    const ARABIC = 'دورة الماء\n\nيتبخر الماء من البحار والأنهار بفعل حرارة الشمس، فيصعد إلى الهواء على شكل بخار.';

    function pdf(name = 'lesson.pdf', type = 'application/pdf'): File {
      return new File(['%PDF-1.4 lesson'], name, { type });
    }

    function choose(el: HTMLElement, file: File): void {
      const input = el.querySelector<HTMLInputElement>('input[type="file"][accept^="application/pdf"]')!;
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change'));
    }

    async function settle(fixture: { whenStable(): Promise<unknown> }): Promise<void> {
      for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r));
      await fixture.whenStable();
    }

    function extracted(text: string, language: string | null, truncated = false): Response {
      return new Response(JSON.stringify({ extraction: { text, language, truncated } }), { status: 200 });
    }

    it('the import button and the file picker are there, with the allowed types', async () => {
      const { el } = await render();
      const button = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Import a PDF or photo'));
      expect(button).toBeTruthy();
      expect(button!.getAttribute('aria-describedby')).toBe('import-drop');
      expect(el.querySelector('#import-drop')?.textContent).toContain('up to 10 MB');
      expect(el.querySelector('#lesson-hint')?.textContent).toContain('Do not send faces, names or personal information.');
      expect(el.querySelector('textarea')!.getAttribute('maxlength')).toBe(String(MAX_SOURCE_CHARS));
      expect(el.querySelector('input[capture="environment"]')).not.toBeNull();
    });

    it('PDF read: the text goes in the box (Arabic → RTL), with the "check the text" note, and focus on the box', async () => {
      fetchMock.mockResolvedValue(extracted(ARABIC, 'ar'));
      const { fixture, el } = await render();
      choose(el, pdf());
      await settle(fixture);

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toMatch(/\/functions\/v1\/extract-text$/);
      const body = JSON.parse(init.body as string);
      expect(body.mimeType).toBe('application/pdf');
      expect(atob(body.data)).toBe('%PDF-1.4 lesson');

      const textarea = el.querySelector('textarea')!;
      expect(textarea.value).toBe(ARABIC);
      expect(textarea.getAttribute('lang')).toBe('ar');
      expect(textarea.getAttribute('dir')).toBe('rtl');
      expect(el.querySelector('#import-note')?.textContent).toContain(
        'Check the text before you continue: blurry photos or handwriting can be misread.',
      );
      expect(textarea.getAttribute('aria-describedby')).toContain('import-note');
      expect(document.activeElement).toBe(textarea);
      expect(announce.mock.calls.map((c) => c[0]).join(' ')).toContain('The text of your file is in the box');
    });

    it('a dropped photo is read the same way', async () => {
      fetchMock.mockResolvedValue(extracted('Water evaporates from the sea and rises as vapour into the air.', 'en'));
      const { fixture, el } = await render();
      const drop = new Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(drop, 'dataTransfer', { value: { types: ['Files'], files: [new File(['x'], 'p.png', { type: 'image/png' })] } });
      el.querySelector('textarea')!.dispatchEvent(drop);
      await settle(fixture);
      expect(drop.defaultPrevented).toBe(true);
      expect(JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string).mimeType).toBe('image/png');
      expect(el.querySelector('textarea')!.value).toContain('Water evaporates');
    });

    it('a long file: says only the beginning was kept', async () => {
      fetchMock.mockResolvedValue(extracted('Water evaporates from the sea.', 'en', true));
      const { fixture, el } = await render();
      choose(el, pdf());
      await settle(fixture);
      expect(el.querySelector('#import-note')?.textContent).toContain('only the beginning was kept');
    });

    it('wrong type or too big: message under the buttons, nothing sent', async () => {
      const { fixture, el } = await render();
      choose(el, pdf('notes.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'));
      await settle(fixture);
      expect(el.querySelector('#import-error')?.textContent).toContain('Choose a PDF, JPG or PNG file.');

      const big = pdf();
      Object.defineProperty(big, 'size', { value: MAX_FILE_BYTES + 1 });
      choose(el, big);
      await settle(fixture);
      expect(el.querySelector('#import-error')?.textContent).toContain('This file is too big. The limit is 10 MB.');
      expect(fetchMock).not.toHaveBeenCalled();
      expect(announce).toHaveBeenCalledWith('This file is too big. The limit is 10 MB.');
    });

    it('no text found (blurry photo): clear message, the box is not emptied', async () => {
      fetchMock.mockResolvedValue(extracted('', null));
      const { fixture, el } = await render();
      type(el, 'My own notes');
      choose(el, new File(['x'], 'photo.jpg', { type: 'image/jpeg' }));
      await settle(fixture);
      expect(el.querySelector('#import-error')?.textContent).toContain("couldn't find any lesson text in this file");
      expect(el.querySelector('textarea')!.value).toBe('My own notes');
    });

    it('AI service down: simple message, no technical error', async () => {
      const { fixture, el } = await render();
      choose(el, pdf());
      await settle(fixture);
      const message = el.querySelector('#import-error')?.textContent ?? '';
      expect(message).toContain('not available right now');
      expect(message).not.toContain('Failed to fetch');
    });

    it('a long text (over 8,000 characters) is accepted: it will be studied in parts, the first part is asked', async () => {
      const lesson = { ...getDemoLesson('water-cycle')!, id: 'pasted-long', source: 'pasted' };
      fetchMock.mockResolvedValue(new Response(JSON.stringify({ lesson, cached: false, part: { index: 0, count: 3 } }), { status: 200 }));
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const { fixture, el } = await render();
      type(el, 'Water evaporates from the sea. '.repeat(Math.ceil(MAX_LESSON_CHARS / 30) + 5));
      await fixture.whenStable();
      expect(el.querySelector('#lesson-count')?.textContent).toContain('you will study it in parts');
      await submitAndWait(fixture, el);
      expect(el.querySelector('#lesson-error')).toBeNull();
      expect(JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string).part).toBe(0);
      expect(announce.mock.calls.map((c) => c[0]).join(' ')).toContain('studied in parts');
      expect(TestBed.inject(LessonFlowService).lesson()?.id).toBe('pasted-long');
    });
  });
});
