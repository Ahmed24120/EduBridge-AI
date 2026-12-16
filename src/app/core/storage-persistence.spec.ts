import { TestBed } from '@angular/core/testing';
import { StoragePersistence, sizeLabel } from './storage-persistence';

describe('StoragePersistence (offline mode: safe storage)', () => {
  afterEach(() => Reflect.deleteProperty(navigator, 'storage'));
  const storage = (value: unknown) => Object.defineProperty(navigator, 'storage', { value, configurable: true });

  it('asks the browser once to keep the data and never depends on the answer', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    storage({ persist });
    const service = TestBed.inject(StoragePersistence);
    service.request();
    service.request(); // the second ask does nothing
    await Promise.resolve();
    expect(persist).toHaveBeenCalledTimes(1);
    expect(service.persisted()).toBe(true);
  });

  it('a refusal, an error or a browser without the storage manager is silent', async () => {
    const service = TestBed.inject(StoragePersistence);
    storage({ persist: vi.fn().mockRejectedValue(new Error('no')) });
    expect(() => service.request()).not.toThrow();
    Reflect.deleteProperty(navigator, 'storage');
    await expect(service.refresh()).resolves.toBeUndefined();
    expect(service.usage()).toBeNull();
    expect(service.persisted()).toBeNull();
  });

  it('refresh reads the browser estimate (and whether the browser agreed to keep the data)', async () => {
    storage({ persisted: async () => false, estimate: async () => ({ usage: 4_300_000, quota: 2_000_000_000 }) });
    const service = TestBed.inject(StoragePersistence);
    await service.refresh();
    expect(service.usage()).toEqual({ used: 4_300_000, quota: 2_000_000_000 });
    expect(service.persisted()).toBe(false);
  });

  it('sizes are written for a student', () => {
    expect(sizeLabel(100)).toBe('1 KB');
    expect(sizeLabel(820 * 1024)).toBe('820 KB');
    expect(sizeLabel(4.3 * 1024 * 1024)).toBe('4.3 MB');
    expect(sizeLabel(2.5 * 1024 * 1024 * 1024)).toBe('2.5 GB');
  });
});
