import { TestBed } from '@angular/core/testing';
import { SettingsPage } from './settings-page';
import { RELOAD } from '../../core/device-data';
import { AudioCache } from '../../core/audio-cache';

describe('Settings page', () => {
  const reload = vi.fn();
  const removeAudio = vi.fn();
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    reload.mockReset();
    removeAudio.mockReset().mockResolvedValue(true);
    await TestBed.configureTestingModule({
      imports: [SettingsPage],
      providers: [
        { provide: RELOAD, useValue: reload },
        { provide: AudioCache, useValue: { get: async () => undefined, put: async () => true, remove: removeAudio } },
      ],
    }).compileComponents();
  });

  async function render() {
    const fixture = TestBed.createComponent(SettingsPage);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('is a page with one h1 "Settings" (not a dialog)', async () => {
    const { el } = await render();
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(el.querySelector('h1')?.textContent).toContain('Settings');
    expect(el.querySelector('[role="dialog"]')).toBeNull();
  });

  it('sliders have labels and spoken values, and apply at once', async () => {
    const { el, fixture } = await render();
    const size = el.querySelector<HTMLInputElement>('#reading-size')!;
    const leading = el.querySelector<HTMLInputElement>('#reading-leading')!;
    expect(el.querySelector('label[for="reading-size"]')?.textContent).toContain('Text size');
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

  it('has the theme switch (the only one in the app) and changes the theme', async () => {
    const { el, fixture } = await render();
    const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="Theme"] button'));
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(['Light', 'Dark', 'High contrast']);
    buttons[1].click();
    await fixture.whenStable();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
  });

  it('"My language": Arabic by default, each option with its own lang/dir, saved when changed', async () => {
    const { el, fixture } = await render();
    const ar = el.querySelector<HTMLInputElement>('input[name="help-language"][value="ar"]')!;
    expect(ar.checked).toBe(true);
    expect(ar.closest('label')?.getAttribute('dir')).toBe('rtl');
    expect(el.querySelector('input[name="help-language"][value="fr"]')!.closest('label')?.getAttribute('lang')).toBe('fr');

    el.querySelector<HTMLInputElement>('input[name="help-language"][value="fr"]')!.click();
    await fixture.whenStable();
    expect(localStorage.getItem('edubridge.help-language')).toBe('fr');
  });

  it('"Reading aloud speed": Slower / Normal / Faster, Normal by default, saved when changed', async () => {
    const { el, fixture } = await render();
    const radios = Array.from(el.querySelectorAll<HTMLInputElement>('input[name="speech-rate"]'));
    expect(radios.map((r) => r.closest('label')?.textContent?.trim())).toEqual(['Slower', 'Normal', 'Faster']);
    expect(radios.map((r) => r.checked)).toEqual([false, true, false]);

    radios[2].click();
    await fixture.whenStable();
    expect(localStorage.getItem('edubridge.speech-rate')).toBe('1.2');
    expect(radios[2].checked).toBe(true);
  });

  it('About: honest about the guess and about what is sent to the AI service', async () => {
    const { el } = await render();
    const about = el.querySelector('[aria-labelledby="about-title"]')!.textContent!;
    expect(about).toContain('not a diagnosis');
    expect(about).toContain('do not send faces, names or personal information');
    expect(about).toContain('Built by students for Ryze Hacks 2026');
  });

  it('"Reset text settings" puts the reading settings back', async () => {
    const { el, fixture } = await render();
    const size = el.querySelector<HTMLInputElement>('#reading-size')!;
    size.value = '26';
    size.dispatchEvent(new Event('input'));
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Reset'))!.click();
    await fixture.whenStable();
    expect(size.getAttribute('aria-valuetext')).toBe('20 pixels');
  });

  it('"Delete my data on this device" asks first, then removes only EduBridge data and reloads', async () => {
    localStorage.setItem('edubridge.words', '[]');
    localStorage.setItem('edubridge.mistakes', '[]');
    localStorage.setItem('edubridge.playback.v2.abc', '{}');
    localStorage.setItem('another-site', 'keep');
    const { el, fixture } = await render();
    const card = el.querySelector('[aria-labelledby="data-title"]')!;
    expect(card.textContent).toContain('saved in this browser only');
    const button = () =>
      Array.from(card.querySelectorAll('button')).find((b) => b.textContent?.includes('Delete my data'));
    button()!.click();
    await fixture.whenStable();
    expect(localStorage.getItem('edubridge.words')).toBe('[]');
    expect(document.activeElement?.id).toBe('delete-question');

    Array.from(card.querySelectorAll('button')).find((b) => b.textContent?.includes('Cancel'))!.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(button());
    expect(reload).not.toHaveBeenCalled();

    button()!.click();
    await fixture.whenStable();
    Array.from(card.querySelectorAll('button')).find((b) => b.textContent?.includes('Yes, delete'))!.click();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(Object.keys(localStorage).filter((k) => k.startsWith('edubridge.'))).toEqual([]);
    expect(localStorage.getItem('another-site')).toBe('keep');
    expect(removeAudio).toHaveBeenCalled();
  });

  it('says the data was deleted after the reload, once', async () => {
    sessionStorage.setItem('edubridge.deleted', '1');
    const { el } = await render();
    expect(el.querySelector('[aria-labelledby="data-title"] [role="status"]')?.textContent).toContain(
      'Your data was deleted from this device.',
    );
    expect(sessionStorage.getItem('edubridge.deleted')).toBeNull();
  });

  it('says so and does not reload when the recordings cannot be removed', async () => {
    removeAudio.mockResolvedValue(false);
    localStorage.setItem('edubridge.words', '[]');
    const { el, fixture } = await render();
    const card = el.querySelector('[aria-labelledby="data-title"]')!;
    Array.from(card.querySelectorAll('button')).find((b) => b.textContent?.includes('Delete my data'))!.click();
    await fixture.whenStable();
    Array.from(card.querySelectorAll('button')).find((b) => b.textContent?.includes('Yes, delete'))!.click();
    await vi.waitFor(() => expect(card.querySelector('.inline-error')?.textContent).toContain('could not be deleted'));
    expect(reload).not.toHaveBeenCalled();
  });
});
