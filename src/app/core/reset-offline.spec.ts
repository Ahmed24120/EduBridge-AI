import { resetOffline, resetOfflineRequested } from './reset-offline';

describe('emergency exit of the offline mode (/?reset-offline=1)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('is asked only by the reset-offline parameter', () => {
    expect(resetOfflineRequested('?reset-offline=1')).toBe(true);
    expect(resetOfflineRequested('?a=1&reset-offline')).toBe(true);
    expect(resetOfflineRequested('')).toBe(false);
    expect(resetOfflineRequested('?reset=1')).toBe(false);
  });

  it('removes every worker and ONLY the caches of the worker (ngsw:…), never the student’s data', async () => {
    const unregister = vi.fn().mockResolvedValue(true);
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { getRegistrations: async () => [{ unregister }, { unregister }] },
      configurable: true,
    });
    const deleted: string[] = [];
    vi.stubGlobal('caches', {
      keys: async () => ['ngsw:/:db:control', 'ngsw:/:abc:assets:app:cache', 'student-owned-cache'],
      delete: async (name: string) => {
        deleted.push(name);
        return true;
      },
    });
    localStorage.setItem('edubridge.keep', 'yes');
    await resetOffline();
    expect(unregister).toHaveBeenCalledTimes(2);
    expect(deleted).toEqual(['ngsw:/:db:control', 'ngsw:/:abc:assets:app:cache']);
    expect(localStorage.getItem('edubridge.keep')).toBe('yes');
    vi.unstubAllGlobals();
  });

  it('does not fail when the browser has no service worker or no Cache Storage', async () => {
    vi.stubGlobal('caches', undefined);
    await expect(resetOffline()).resolves.toBeUndefined();
    vi.unstubAllGlobals();
  });
});
