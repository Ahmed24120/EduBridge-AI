import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { App } from './app';

describe('App shell', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  async function render(url = '/'): Promise<{ el: HTMLElement; fixture: ReturnType<typeof TestBed.createComponent<App>> }> {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.whenStable();
    return { el: fixture.nativeElement as HTMLElement, fixture };
  }

  it('has the skip link as the first focusable element', async () => {
    const { el } = await render();
    const first = el.querySelector('a, button');
    expect(first?.textContent?.trim()).toBe('Skip to content');
  });

  it('skip link moves focus to <main>', async () => {
    const { el } = await render();
    (el.querySelector('.skip-link') as HTMLAnchorElement).click();
    expect(document.activeElement?.id).toBe('main');
  });

  it('has a primary nav, main and a router outlet, and no footer', async () => {
    const { el } = await render();
    expect(el.querySelector('nav[aria-label="Primary"]')).not.toBeNull();
    expect(el.querySelector('main#main router-outlet')).not.toBeNull();
    expect(el.querySelector('footer')).toBeNull();
  });

  it('nav has exactly 4 entries (Learn, Review, Insights, Settings), each with icon and visible label', async () => {
    const { el } = await render();
    const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('.app-bar__list a'));
    expect(links.map((l) => l.textContent?.trim())).toEqual(['Learn', 'Review', 'Insights', 'Settings']);
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/', '/review', '/insights', '/settings']);
    expect(links.every((l) => l.querySelector('svg[aria-hidden="true"]'))).toBe(true);
  });

  it('marks the current entry with aria-current="page"; Start belongs to Learn', async () => {
    const { el, fixture } = await render('/words');
    const current = () => Array.from(el.querySelectorAll('.app-bar__list a[aria-current="page"]')).map((a) => a.textContent?.trim());
    expect(current()).toEqual(['Review']); // the words list belongs to Review

    await TestBed.inject(Router).navigateByUrl('/start');
    await fixture.whenStable();
    expect(current()).toEqual(['Learn']);
  });

  it('old /map links still work: they open Insights', async () => {
    const { el } = await render('/map');
    expect(TestBed.inject(Router).url).toBe('/insights');
    expect(Array.from(el.querySelectorAll('.app-bar__list a[aria-current="page"]')).map((a) => a.textContent?.trim())).toEqual(['Insights']);
  });

  it('v3: the lesson keeps the navigation bar (the student can always leave)', async () => {
    const { el } = await render('/start');
    expect(el.querySelector('nav[aria-label="Primary"]')).not.toBeNull();
    // /lesson without a lesson goes back to /start (guard), so check the flag on a real lesson path.
    const flow = (await import('./flow/lesson-flow.service')).LessonFlowService;
    TestBed.inject(flow).startDemo('water-cycle');
    await TestBed.inject(Router).navigateByUrl('/lesson');
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('nav[aria-label="Primary"]')).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.app-shell--focus')).toBeNull();
  });
});
