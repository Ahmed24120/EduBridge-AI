import { TestBed } from '@angular/core/testing';
import { OfflineReadyService } from './offline-ready.service';

describe('OfflineReadyService (Settings → « Offline ready »)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  const worker = (controller: unknown, active = true) =>
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { controller, getRegistration: async () => (active ? { active: {} } : undefined) },
      configurable: true,
    });

  it('« not yet » without a service worker controlling the page (first visit, development, old browser)', async () => {
    const service = TestBed.inject(OfflineReadyService);
    expect(service.state()).toBe('checking');
    await service.refresh();
    expect(service.state()).toBe('not-yet');
    worker(null);
    await service.refresh();
    expect(service.state()).toBe('not-yet');
  });

  it('« ready » only when the worker is normal and the start page and the app script are in its cache', async () => {
    worker({});
    document.head.insertAdjacentHTML('beforeend', '<script type="module" src="main-TEST.js"></script>');
    const cached = new Set(['/index.html', 'main-TEST.js']);
    vi.stubGlobal('caches', { match: async (url: string) => (cached.has(url) ? ({} as Response) : undefined) });
    vi.stubGlobal('fetch', async () => new Response('NGSW Debug Info:\nDriver state: NORMAL ((nominal))'));
    const service = TestBed.inject(OfflineReadyService);
    await service.refresh();
    expect(service.state()).toBe('ready');

    cached.delete('main-TEST.js'); // the app script is missing from the cache: no promise
    await service.refresh();
    expect(service.state()).toBe('not-yet');

    cached.add('main-TEST.js');
    vi.stubGlobal('fetch', async () => new Response('Driver state: SAFE_MODE (broken)'));
    await service.refresh();
    expect(service.state()).toBe('not-yet');
    document.head.querySelector('script[src="main-TEST.js"]')?.remove();
  });

  it('right after the first install a « not yet » is checked again and turns into « ready » when the worker is in charge', async () => {
    vi.useFakeTimers();
    const service = TestBed.inject(OfflineReadyService);
    await service.refresh();
    expect(service.state()).toBe('not-yet');

    worker({});
    document.head.insertAdjacentHTML('beforeend', '<script type="module" src="main-LATER.js"></script>');
    vi.stubGlobal('caches', { match: async () => ({}) as Response });
    vi.stubGlobal('fetch', async () => new Response('Driver state: NORMAL ((nominal))'));
    await vi.advanceTimersByTimeAsync(1500);
    expect(service.state()).toBe('ready');
    document.head.querySelector('script[src="main-LATER.js"]')?.remove();
    vi.useRealTimers();
  });

  it('« reload »: the worker is installed and has the files, but this page was loaded before it took charge', async () => {
    worker(null);
    document.head.insertAdjacentHTML('beforeend', '<script type="module" src="main-RELOAD.js"></script>');
    vi.stubGlobal('caches', { match: async () => ({}) as Response });
    const service = TestBed.inject(OfflineReadyService);
    await service.refresh();
    expect(service.state()).toBe('reload');

    worker(null, false); // no active worker: nothing to finish by reloading
    await service.refresh();
    expect(service.state()).toBe('not-yet');
    vi.stubGlobal('caches', { match: async () => undefined }); // the files are not cached
    worker(null);
    await service.refresh();
    expect(service.state()).toBe('not-yet');
    document.head.querySelector('script[src="main-RELOAD.js"]')?.remove();
  });
});
