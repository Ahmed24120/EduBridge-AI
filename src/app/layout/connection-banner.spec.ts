import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { AppUpdateService } from '../core/app-update.service';
import { BACK_ONLINE_MS, ConnectivityService, PROBE_FETCH } from '../core/connectivity.service';
import { ConnectionBanner } from './connection-banner';

describe('ConnectionBanner', () => {
  let onLine = true;

  beforeEach(() => {
    vi.useFakeTimers();
    onLine = true;
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => onLine);
    TestBed.configureTestingModule({
      imports: [ConnectionBanner],
      providers: [
        provideRouter([]),
        { provide: PROBE_FETCH, useValue: (async () => ({ ok: true, status: 200, json: async () => ({ application: 'EduBridge AI' }) }) as unknown as Response) as typeof fetch },
      ],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('a permanent status region: empty online, a calm line with a way to Review offline, then « back online » for 4 s', async () => {
    const fixture = TestBed.createComponent(ConnectionBanner);
    const el = fixture.nativeElement as HTMLElement;
    const service = TestBed.inject(ConnectivityService);
    fixture.detectChanges();
    const region = el.querySelector('[role=status]')!;
    expect(region).not.toBeNull();
    expect(region.textContent?.trim()).toBe('');

    onLine = false;
    window.dispatchEvent(new Event('offline'));
    fixture.detectChanges();
    expect(el.querySelector('[role=status]')).toBe(region); // the same region: its change is announced once
    expect(region.textContent).toContain("You're offline. You can review what's saved on this device.");
    const link = region.querySelector('a')!;
    expect(link.textContent?.trim()).toBe('Go to Review');
    expect(link.getAttribute('href')).toBe('/review');

    onLine = true;
    window.dispatchEvent(new Event('online'));
    for (let i = 0; i < 40; i++) await Promise.resolve();
    fixture.detectChanges();
    expect(service.offline()).toBe(false);
    expect(region.textContent).toContain("You're back online.");
    expect(region.querySelector('a')).toBeNull();

    vi.advanceTimersByTime(BACK_ONLINE_MS);
    fixture.detectChanges();
    expect(region.textContent?.trim()).toBe('');
  });

  it('a new version: « A new version is ready. » with a Reload button (the page is not reloaded by itself); a broken page says so', () => {
    const status = signal<'ready' | 'broken' | null>('ready');
    const reload = vi.fn();
    TestBed.overrideProvider(AppUpdateService, { useValue: { status, reload } });
    const fixture = TestBed.createComponent(ConnectionBanner);
    fixture.detectChanges();
    const region = (fixture.nativeElement as HTMLElement).querySelector('[role=status]')!;
    expect(region.textContent).toContain('A new version is ready.');
    expect(reload).not.toHaveBeenCalled();
    region.querySelector('button')!.click();
    expect(reload).toHaveBeenCalledTimes(1);
    status.set('broken');
    fixture.detectChanges();
    expect(region.textContent).toContain('This page has to reload to keep working.');
    status.set(null);
    fixture.detectChanges();
    expect(region.textContent?.trim()).toBe('');
  });
});
