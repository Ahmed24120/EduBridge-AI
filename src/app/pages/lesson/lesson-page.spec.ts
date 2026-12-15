import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { lessonGuard } from './lesson-guard';
import { LessonPage } from './lesson-page';

describe('Lesson page: reading a section', () => {
  let flow: LessonFlowService;

  async function render() {
    await TestBed.configureTestingModule({ imports: [LessonPage], providers: [provideRouter([])] }).compileComponents();
    flow = TestBed.inject(LessonFlowService);
    flow.startDemo('water-cycle');
    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows progress as text and as an accessible progressbar', async () => {
    const { el } = await render();
    expect(el.querySelector('h1')?.textContent).toContain('The water cycle');
    const bar = el.querySelector('[role="progressbar"]')!;
    expect(el.querySelector('#progress-label')?.textContent).toContain('Section 1 of 4');
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('4');
    expect(bar.getAttribute('aria-valuetext')).toBe('Section 1 of 4');
  });

  it('renders the section text unchanged, with lang and dir', async () => {
    const { el } = await render();
    const text = el.querySelector('.reader__text')!;
    expect(text.getAttribute('lang')).toBe('en');
    expect(text.getAttribute('dir')).toBe('ltr');
    const paragraphs = Array.from(text.querySelectorAll('p')).map((p) => p.textContent);
    expect(paragraphs).toEqual(flow.section()!.paragraphs);
  });

  it('hard words are toggle buttons that feed the DETECT signal', async () => {
    const { fixture, el } = await render();
    const words = Array.from(el.querySelectorAll<HTMLButtonElement>('button.word'));
    expect(words.map((w) => w.textContent?.trim())).toEqual(['invisible', 'water vapour', 'evaporation', 'atmosphere']);
    expect(words[0].getAttribute('aria-pressed')).toBe('false');

    words[0].click();
    await fixture.whenStable();
    expect(words[0].getAttribute('aria-pressed')).toBe('true');
    expect(words[0].classList).toContain('word--marked');
    expect(flow.state()?.markedWords).toEqual(['invisible']);

    words[0].click();
    await fixture.whenStable();
    expect(words[0].getAttribute('aria-pressed')).toBe('false');
    expect(flow.state()?.markedWords).toEqual([]);
  });

  it('"I didn\'t get this" opens 4 reasons; a reason starts the adaptation', async () => {
    const { fixture, el } = await render();
    const toggle = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes("I didn't get this"))!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('#reasons')).toBeNull();

    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const chips = Array.from(el.querySelectorAll<HTMLButtonElement>('#reasons .chip'));
    expect(chips.map((c) => c.textContent?.trim())).toEqual([
      'Hard words',
      'Language',
      "I'm missing something",
      'Too much at once',
    ]);

    chips[3].click();
    expect(flow.phase()).toBe('adapt');
    expect(flow.barrier()).toBe('DENSITY');
  });

  it('"Check my understanding" moves to the CHECK phase', async () => {
    const { el } = await render();
    el.querySelector<HTMLButtonElement>('.skeuo-amber')!.click();
    expect(flow.phase()).toBe('check');
  });
});

describe('lessonGuard', () => {
  it('sends to /start when no lesson is in progress', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const result = TestBed.runInInjectionContext(() => lessonGuard({} as never, {} as never));
    expect(result instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/start');
  });

  it('lets the page open when a lesson is in progress', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(LessonFlowService).startDemo('adding-fractions');
    expect(TestBed.runInInjectionContext(() => lessonGuard({} as never, {} as never))).toBe(true);
  });
});
