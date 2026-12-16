import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { getDemoLesson } from '../../demo/demo-lessons';
import { TutorFocus } from '../../core/context-builder.service';
import { AskDock } from './ask-dock';

describe('AskDock (v3 assistant beside the lesson, or in a sheet)', () => {
  const lesson = getDemoLesson('water-cycle')!;
  const focus: TutorFocus = { lesson, sectionId: lesson.sections[0].id };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [AskDock], providers: [provideRouter([])] });
  });
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = '')));

  async function sheet(paused = false) {
    const fixture = TestBed.createComponent(AskDock);
    fixture.componentRef.setInput('focus', focus);
    fixture.componentRef.setInput('paused', paused);
    await fixture.whenStable();
    fixture.componentInstance.openSheet();
    await fixture.whenStable();
    return { fixture, dialog: document.querySelector<HTMLElement>('[role=dialog]') };
  }

  it('opens the same tutor in a labelled full-screen sheet on small screens', async () => {
    const { dialog } = await sheet();
    expect(dialog).not.toBeNull();
    expect(dialog!.getAttribute('aria-labelledby')).toBe('ask-sheet-title');
    expect(dialog!.textContent).toContain('About: ' + lesson.sections[0].title);
    expect(dialog!.querySelector('app-tutor-panel')).not.toBeNull();
  });

  it('waits during a quiz question: no tutor, an honest sentence', async () => {
    const { dialog } = await sheet(true);
    expect(dialog!.querySelector('app-tutor-panel')).toBeNull();
    expect(dialog!.textContent).toContain('It does not give the answers.');
  });

  it('closes with the Close button', async () => {
    const { fixture, dialog } = await sheet();
    Array.from(dialog!.querySelectorAll('button')).find((b) => b.textContent?.includes('Close'))!.click();
    await fixture.whenStable();
    expect(document.querySelector('[role=dialog]')).toBeNull();
  });
});
