import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { Home } from './home';

describe('Learn screen', () => {
  async function render(): Promise<HTMLElement> {
    await TestBed.configureTestingModule({ imports: [Home], providers: [provideRouter([])] }).compileComponents();
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('has one h1 "Learn" and one primary button that links to /start', async () => {
    const el = await render();
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(el.querySelector('h1')?.textContent).toContain('Learn');
    const primary = el.querySelectorAll<HTMLAnchorElement>('.skeuo-amber');
    expect(primary).toHaveLength(1);
    expect(primary[0].textContent?.trim()).toBe('Start a lesson');
    expect(primary[0].getAttribute('href')).toBe('/start');
  });

  it('lists the demo lessons as rows (title, bites, language) and starts one', async () => {
    const el = await render();
    const rows = el.querySelectorAll<HTMLButtonElement>('#demo-lessons .demo-card');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('The water cycle');
    expect(rows[0].textContent).toContain('4 bites · English');

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    rows[0].click();
    expect(TestBed.inject(LessonFlowService).lesson()?.id).toBe('water-cycle');
    expect(navigate).toHaveBeenCalledWith(['/lesson']);
  });

  it('explains the loop in 4 ordered steps, in a collapsible block', async () => {
    const el = await render();
    expect(el.querySelector('details.how summary')?.textContent).toContain('How it works');
    const titles = Array.from(el.querySelectorAll('ol li h3')).map((h) => h.textContent?.trim());
    expect(titles).toEqual(['Read', 'Check', 'Adapt', 'Track']);
  });

  it('the illustration is decorative (hidden from screen readers)', async () => {
    const el = await render();
    expect(el.querySelector('svg.learn__art')?.getAttribute('aria-hidden')).toBe('true');
  });
});
