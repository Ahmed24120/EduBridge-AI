import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BarrierMapStore } from '../../core/barrier-map.store';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { MapPage } from '../map/map-page';
import { LessonPage } from './lesson-page';

/** Plays the fractions demo: section 1 right, section 2 cleared after one adaptation, section 3 still hard. */
function playFractions(flow: LessonFlowService): void {
  flow.startDemo('adding-fractions');
  flow.startCheck();
  flow.answer(flow.question()!.correctOptionId);
  flow.next();

  flow.startCheck();
  flow.answer(flow.question()!.options.find((o) => o.barrier)!.id);
  flow.tryAgain();
  flow.answer(flow.question()!.correctOptionId);
  flow.next();

  flow.notUnderstood('DENSITY');
  for (let i = 0; i < 2; i++) {
    flow.tryAgain();
    flow.answer(flow.question()!.options.find((o) => o.barrier)!.id);
  }
  flow.next();
}

describe('Barrier map', () => {
  beforeEach(() => localStorage.clear());

  it('end of lesson: one list item per section with badge or "No barrier" and a status', async () => {
    await TestBed.configureTestingModule({ imports: [LessonPage], providers: [provideRouter([])] }).compileComponents();
    const flow = TestBed.inject(LessonFlowService);
    playFractions(flow);
    expect(flow.phase()).toBe('map');

    const fixture = TestBed.createComponent(LessonPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('#map-title')?.textContent).toContain('Your barrier map');
    expect(el.querySelector('[role="progressbar"]')).toBeNull();
    const items = Array.from(el.querySelectorAll('.map-list > li'));
    expect(items.length).toBe(3);
    expect(items[0].textContent).toContain('No barrier');
    expect(items[0].textContent).toContain('Understood first time');
    expect(items[1].querySelector('.badge')).not.toBeNull();
    expect(items[1].textContent).toContain('Cleared');
    expect(items[2].querySelectorAll('.badge').length).toBe(2);
    expect(items[2].textContent).toContain('Still hard');
    expect(el.textContent).toContain('You understood 2 of 3 sections. 1 barrier was cleared along the way. 1 section is still hard.');
  });

  it('is saved in localStorage after each section, and /map shows it', async () => {
    await TestBed.configureTestingModule({ imports: [MapPage], providers: [provideRouter([])] }).compileComponents();
    playFractions(TestBed.inject(LessonFlowService));
    const saved = TestBed.inject(BarrierMapStore).load();
    expect(saved?.lessonId).toBe('adding-fractions');
    expect(saved?.entries.map((e) => e.status)).toEqual(['no-barrier', 'cleared', 'still-hard']);

    const fixture = TestBed.createComponent(MapPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Adding fractions with different denominators');
    expect(el.querySelectorAll('.map-list > li').length).toBe(3);
  });

  it('/map without a saved map explains what to do', async () => {
    await TestBed.configureTestingModule({ imports: [MapPage], providers: [provideRouter([])] }).compileComponents();
    const fixture = TestBed.createComponent(MapPage);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('There is no barrier map on this device yet.');
  });
});
