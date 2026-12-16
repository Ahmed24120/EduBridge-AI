import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { AppUpdateService, RELOAD_PAGE, UPDATE_CHECK_GAP_MS } from './app-update.service';
import { ConnectivityService, PROBE_FETCH } from './connectivity.service';

@Component({ template: '' })
class Screen {}

describe('AppUpdateService (offline mode: updates)', () => {
  let versions: Subject<VersionEvent>;
  let unrecoverable: Subject<{ type: 'UNRECOVERABLE_STATE'; reason: string }>;
  let checkForUpdate: ReturnType<typeof vi.fn>;
  let reload: ReturnType<typeof vi.fn>;
  let onLine = true;

  const ready = { type: 'VERSION_READY', currentVersion: { hash: 'a' }, latestVersion: { hash: 'b' } } as VersionEvent;
  const settle = async () => {
    for (let i = 0; i < 40; i++) await Promise.resolve();
  };
  function start(enabled = true) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: Screen },
          { path: 'lesson', component: Screen },
          { path: 'settings', component: Screen },
        ]),
        { provide: SwUpdate, useValue: { isEnabled: enabled, versionUpdates: versions, unrecoverable, checkForUpdate } },
        { provide: RELOAD_PAGE, useValue: reload },
        { provide: PROBE_FETCH, useValue: (async () => ({ ok: true, status: 200, json: async () => ({ application: 'EduBridge AI' }) }) as unknown as Response) as typeof fetch },
      ],
    });
    return TestBed.inject(AppUpdateService);
  }

  beforeEach(() => {
    versions = new Subject();
    unrecoverable = new Subject();
    checkForUpdate = vi.fn().mockResolvedValue(false);
    reload = vi.fn();
    onLine = true;
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => onLine);
  });
  afterEach(() => vi.restoreAllMocks());

  it('without a service worker (development, old browser) it does nothing', async () => {
    const service = start(false);
    versions.next(ready);
    await settle();
    expect(service.status()).toBeNull();
    service.check();
    expect(checkForUpdate).not.toHaveBeenCalled();
  });

  it('a version that is ready is announced by a status; a failed installation changes nothing for the student', async () => {
    const service = start();
    expect(service.status()).toBeNull();
    versions.next({ type: 'VERSION_INSTALLATION_FAILED', version: { hash: 'b' }, error: 'x' } as VersionEvent);
    expect(service.status()).toBeNull();
    versions.next(ready);
    expect(service.status()).toBe('ready');
  });

  it('a running version that cannot go on (a file is gone) is reported as « broken »', () => {
    const service = start();
    unrecoverable.next({ type: 'UNRECOVERABLE_STATE', reason: 'missing chunk' });
    expect(service.status()).toBe('broken');
  });

  it('never reloads by itself in a lesson or in Settings; reloads when the student is back on Learn (not at the first screen)', async () => {
    const service = start();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/'); // first screen of the visit
    versions.next(ready);
    await router.navigateByUrl('/lesson');
    await router.navigateByUrl('/settings');
    await settle();
    expect(reload).not.toHaveBeenCalled();
    expect(service.status()).toBe('ready');
    await router.navigateByUrl('/');
    await settle();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('nothing is reloaded when no new version is waiting, even on Learn', async () => {
    start();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/lesson');
    await router.navigateByUrl('/');
    expect(reload).not.toHaveBeenCalled();
  });

  it('the first screen of the visit is never reloaded', async () => {
    start();
    const router = TestBed.inject(Router);
    versions.next(ready);
    await router.navigateByUrl('/');
    expect(reload).not.toHaveBeenCalled();
  });

  it('check: asks the worker, at most every 5 minutes, never offline; « found » means a version is waiting', async () => {
    const service = start();
    checkForUpdate.mockResolvedValue(true);
    const t0 = 1_000_000;
    service.check(false, t0);
    await settle();
    expect(checkForUpdate).toHaveBeenCalledTimes(1);
    expect(service.status()).toBe('ready'); // the answer of the worker is used, not only its events

    service.check(false, t0 + UPDATE_CHECK_GAP_MS - 1);
    await settle();
    expect(checkForUpdate).toHaveBeenCalledTimes(1);
    service.check(false, t0 + UPDATE_CHECK_GAP_MS);
    await settle();
    expect(checkForUpdate).toHaveBeenCalledTimes(2);
    service.check(true, t0 + UPDATE_CHECK_GAP_MS + 1); // the connection came back: no waiting
    await settle();
    expect(checkForUpdate).toHaveBeenCalledTimes(3);

    onLine = false;
    window.dispatchEvent(new Event('offline'));
    service.check(true, t0 + 10 * UPDATE_CHECK_GAP_MS);
    await settle();
    expect(checkForUpdate).toHaveBeenCalledTimes(3);
  });

  it('a check that fails (server unreachable) is silent', async () => {
    const service = start();
    checkForUpdate.mockRejectedValue(new Error('offline'));
    service.check();
    await settle();
    expect(service.status()).toBeNull();
  });

  it('the connection coming back asks once for a new version', async () => {
    start();
    TestBed.inject(ConnectivityService);
    onLine = false;
    window.dispatchEvent(new Event('offline'));
    await settle();
    onLine = true;
    window.dispatchEvent(new Event('online'));
    await settle();
    TestBed.tick(); // runs the effect that watches the return of the connection
    await settle();
    expect(checkForUpdate).toHaveBeenCalledTimes(1);
  });

  it('« Reload » reloads the page', () => {
    start().reload();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
