import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';

describe('App shell', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  async function render(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('has the skip link as the first focusable element', async () => {
    const el = await render();
    const first = el.querySelector('a, button');
    expect(first?.textContent?.trim()).toBe('Skip to lesson');
  });

  it('skip link moves focus to <main>', async () => {
    const el = await render();
    (el.querySelector('.skip-link') as HTMLAnchorElement).click();
    expect(document.activeElement?.id).toBe('main');
  });

  it('has nav, main, footer landmarks and a router outlet', async () => {
    const el = await render();
    expect(el.querySelector('nav[aria-label="Primary"]')).not.toBeNull();
    expect(el.querySelector('main#main router-outlet')).not.toBeNull();
    expect(el.querySelector('footer')).not.toBeNull();
  });

  it('theme switch marks one button as pressed and changes data-theme', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="Theme"] button'));
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(['Light', 'Dark', 'High contrast']);

    buttons[1].click();
    await fixture.whenStable();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
  });
});
