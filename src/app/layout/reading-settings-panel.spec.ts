import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SiteHeader } from './site-header';

describe('Reading settings dialog', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({ imports: [SiteHeader], providers: [provideRouter([])] }).compileComponents();
  });

  async function open() {
    const fixture = TestBed.createComponent(SiteHeader);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Settings'))!;
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    button.click();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    return { fixture, dialog: document.querySelector<HTMLElement>('[role="dialog"]')! };
  }

  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = '')));

  it('opens an accessible modal dialog from the nav', async () => {
    const { dialog } = await open();
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBe('settings-title');
    expect(dialog.querySelector('#settings-title')?.textContent).toContain('Reading settings');
  });

  it('sliders have labels and spoken values, and apply at once', async () => {
    const { dialog, fixture } = await open();
    const size = dialog.querySelector<HTMLInputElement>('#reading-size')!;
    const leading = dialog.querySelector<HTMLInputElement>('#reading-leading')!;
    expect(dialog.querySelector('label[for="reading-size"]')?.textContent).toContain('Text size');
    expect(size.getAttribute('aria-valuetext')).toBe('20 pixels');
    expect(leading.getAttribute('aria-valuetext')).toBe('1.6 line spacing');

    size.value = '24';
    size.dispatchEvent(new Event('input'));
    leading.value = '2';
    leading.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(document.documentElement.style.getPropertyValue('--reading-size')).toBe('24px');
    expect(document.documentElement.style.getPropertyValue('--reading-leading')).toBe('2');
    expect(size.getAttribute('aria-valuetext')).toBe('24 pixels');
  });

  it('includes the theme switch (the only one on mobile) and closes with "Done"', async () => {
    const { dialog, fixture } = await open();
    expect(dialog.querySelector('[role="group"][aria-label="Theme"]')).not.toBeNull();
    Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Done')!.click();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
