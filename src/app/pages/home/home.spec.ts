import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Home } from './home';

describe('Home screen', () => {
  async function render(): Promise<HTMLElement> {
    await TestBed.configureTestingModule({ imports: [Home], providers: [provideRouter([])] }).compileComponents();
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('h1 has the full sentence for screen readers; animated words are hidden', async () => {
    const el = await render();
    const h1 = el.querySelector('h1')!;
    expect(h1.getAttribute('aria-label')).toBe('Find where the lesson stops making sense.');
    const words = h1.querySelectorAll('span');
    expect(words.length).toBe(7);
    words.forEach((w) => expect(w.getAttribute('aria-hidden')).toBe('true'));
  });

  it('has one primary button and links to /start', async () => {
    const el = await render();
    expect(el.querySelectorAll('.skeuo-amber').length).toBe(1);
    const links = Array.from(el.querySelectorAll('a')).map((a) => [a.textContent?.trim(), a.getAttribute('href')]);
    expect(links).toEqual([
      ['Start a lesson', '/start'],
      ['Try a demo lesson', '/start#demo-lessons'],
    ]);
  });

  it('explains the loop in 4 ordered steps', async () => {
    const el = await render();
    const titles = Array.from(el.querySelectorAll('ol li h3')).map((h) => h.textContent?.trim());
    expect(titles).toEqual(['Read', 'Check', 'Adapt', 'Track']);
  });

  it('the hero illustration has a text alternative', async () => {
    const el = await render();
    const svg = el.querySelector('svg[role="img"]');
    expect(svg?.getAttribute('aria-label')).toContain('bridge');
  });
});
