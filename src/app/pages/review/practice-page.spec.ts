import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { MistakeNotebook } from '../../core/mistake-notebook';
import { getDemoLesson } from '../../demo/demo-lessons';
import { PracticePage } from './practice-page';

describe('Practise my questions', () => {
  let announce: ReturnType<typeof vi.fn>;
  beforeEach(async () => {
    localStorage.clear();
    announce = vi.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [PracticePage],
      providers: [provideRouter([]), { provide: LiveAnnouncer, useValue: { announce } }],
    }).compileComponents();
  });

  function seed(count = 2): void {
    const lesson = getDemoLesson('water-cycle')!;
    const section = lesson.sections[0];
    section.quiz!.slice(0, count).forEach((question, i) =>
      TestBed.inject(MistakeNotebook).add(
        {
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          sectionTitle: section.title,
          language: 'en',
          paragraphs: section.paragraphs,
          question,
          chosenOptionId: question.options.find((o) => o.barrier)!.id,
        },
        Date.now() - 1000 + i,
      ),
    );
  }

  async function render() {
    const fixture = TestBed.createComponent(PracticePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await new Promise((r) => setTimeout(r));
      await fixture.whenStable();
    };
    const pick = (id: string) => el.querySelector<HTMLInputElement>(`input[value="${id}"]`)!.click();
    const press = async (text: string) => {
      Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.trim().startsWith(text))!.click();
      await settle();
    };
    return { el, settle, pick, press };
  }

  it('nothing to practise: back to Review', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await render();
    expect(navigate).toHaveBeenCalledWith(['/review']);
  });

  it('a right answer: "Fixed!" (drawn arch, decorative), announced, and practised again in 1 day', async () => {
    seed(1);
    const { el, pick, press } = await render();
    const m = TestBed.inject(MistakeNotebook).mistakes()[0];
    expect(el.querySelector('h1')?.textContent).toContain(m.question.prompt);
    expect(el.textContent).toContain('Question 1 of 1');
    pick(m.question.correctOptionId);
    await press('Check');
    expect(el.querySelector('.practice__fixed')?.textContent).toContain('Fixed!');
    expect(el.querySelector('.practice__fixed svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(announce).toHaveBeenCalledWith('Fixed! That is the right answer.');
    expect(TestBed.inject(MistakeNotebook).mistakes()[0].streak).toBe(1);
    await press('See how it went');
    expect(el.querySelector('h1')?.textContent).toContain('Practice done');
    expect(el.textContent).toContain('You fixed 1 of 1 question.');
  });

  it('a wrong answer: "Not yet", the explanation, both answers marked with text; it comes back tomorrow', async () => {
    seed(2);
    const { el, pick, press } = await render();
    const m = TestBed.inject(MistakeNotebook).due()[0];
    const wrong = m.question.options.find((o) => o.barrier && o.why)!;
    pick(wrong.id);
    await press('Check');
    expect(el.querySelector('.why-not')?.textContent).toContain(wrong.why!);
    expect(el.querySelector('.option--correct')?.textContent).toContain('Right answer');
    expect(el.querySelector('.option--chosen-wrong')?.textContent).toContain('Your answer');
    await press('Next question');
    expect(el.textContent).toContain('Question 2 of 2');
  });

  it('Check without an answer: an inline message linked to the question', async () => {
    seed(1);
    const { el, press } = await render();
    await press('Check');
    expect(el.querySelector('#practice-error')?.textContent).toContain('Choose an answer first.');
    expect(el.querySelector('fieldset')?.getAttribute('aria-describedby')).toBe('practice-error');
  });
});
