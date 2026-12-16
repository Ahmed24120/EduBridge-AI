import { TestBed } from '@angular/core/testing';
import { BACK_ONLINE_MS, ConnectivityService, PROBE_DELAYS_S, PROBE_FETCH } from './connectivity.service';

/** A reply of our own site, without a real body stream: how many ticks a real Response needs differs between Node versions. */
const ourSite = () => ({ ok: true, status: 200, json: async () => ({ application: 'EduBridge AI', channel: 'pages', revision: 1 }) }) as unknown as Response;
/** What a captive portal answers: 200 with a page that is not ours (not JSON). */
const portalPage = () =>
  ({
    ok: true,
    status: 200,
    json: async () => {
      throw new SyntaxError('Unexpected token < in JSON');
    },
  }) as unknown as Response;

describe('ConnectivityService (offline mode)', () => {
  let onLine: boolean;
  let probe: ReturnType<typeof vi.fn>;
  const ours = ourSite;

  const start = () => {
    TestBed.configureTestingModule({ providers: [{ provide: PROBE_FETCH, useValue: probe as unknown as typeof fetch }] });
    return TestBed.inject(ConnectivityService);
  };
  const event = (name: 'online' | 'offline') => window.dispatchEvent(new Event(name));
  const settle = async () => {
    for (let i = 0; i < 40; i++) await Promise.resolve();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    onLine = true;
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => onLine);
    probe = vi.fn(async () => ours());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts online when the browser says so, and starts offline when it does not', () => {
    expect(start().offline()).toBe(false);
    TestBed.resetTestingModule();
    onLine = false;
    expect(start().offline()).toBe(true);
  });

  it('the browser events switch the state; coming back is checked on our own site and then noticed for 4 s', async () => {
    const service = start();
    event('offline');
    expect(service.offline()).toBe(true);
    expect(service.browserOffline()).toBe(true);
    expect(probe).not.toHaveBeenCalled(); // no check while the browser has no connection

    onLine = true;
    event('online');
    expect(service.offline()).toBe(true); // not yet: our site must answer first
    await settle();
    expect(probe).toHaveBeenCalledTimes(1);
    const url = new URL(probe.mock.calls[0][0] as string);
    expect(url.pathname).toBe('/release.json');
    expect((probe.mock.calls[0][1] as RequestInit).cache).toBe('no-store');
    expect(service.offline()).toBe(false);
    expect(service.backOnline()).toBe(true);
    expect(service.reconnected()).toBe(1);
    vi.advanceTimersByTime(BACK_ONLINE_MS);
    expect(service.backOnline()).toBe(false);
  });

  it('« online » that is not real (captive portal, no internet): the check fails, the state is offline, and it tries again with a growing wait', async () => {
    const service = start();
    probe.mockImplementation(async () => portalPage()); // not ours
    service.networkFailed();
    await settle();
    expect(service.offline()).toBe(true);
    expect(probe).toHaveBeenCalledTimes(1);

    for (let i = 0; i < PROBE_DELAYS_S.length + 1; i++) {
      const wait = PROBE_DELAYS_S[Math.min(i, PROBE_DELAYS_S.length - 1)];
      vi.advanceTimersByTime(wait * 1000 - 1);
      await settle();
      expect(probe).toHaveBeenCalledTimes(i + 1); // not before the wait is over
      vi.advanceTimersByTime(1);
      await settle();
      expect(probe).toHaveBeenCalledTimes(i + 2);
    }
    expect(Math.max(...PROBE_DELAYS_S)).toBe(30);

    probe.mockImplementation(async () => ours());
    vi.advanceTimersByTime(30_000);
    await settle();
    expect(service.offline()).toBe(false);
    expect(service.backOnline()).toBe(true);
    const calls = probe.mock.calls.length;
    vi.advanceTimersByTime(120_000);
    await settle();
    expect(probe.mock.calls.length).toBe(calls); // no permanent polling once reachable
  });

  it('a failed AI call while our site still answers (only the AI is down) does not show « offline »', async () => {
    const service = start();
    service.networkFailed();
    await settle();
    expect(probe).toHaveBeenCalledTimes(1);
    expect(service.offline()).toBe(false);
    expect(service.backOnline()).toBe(false);
  });

  it('the browser going offline stops the checks (nothing keeps running in the background)', async () => {
    const service = start();
    probe.mockRejectedValue(new TypeError('Failed to fetch'));
    service.networkFailed();
    await settle();
    event('offline');
    await settle();
    const calls = probe.mock.calls.length;
    vi.advanceTimersByTime(300_000);
    await settle();
    expect(probe.mock.calls.length).toBe(calls);
  });
});
