import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { getDemoLesson } from '../demo/demo-lessons';
import { Section } from '../shared/models';
import { AdaptationClient } from './adaptation-client';
import { AI_FETCH, AiApi, AiError, OFFLINE_MESSAGE } from './ai-api';
import { ConnectivityService, PROBE_FETCH } from './connectivity.service';

describe('AiApi and AdaptationClient', () => {
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    TestBed.configureTestingModule({
      providers: [{ provide: AI_FETCH, useValue: ((input, init) => fetchMock(input, init)) as typeof fetch }],
    });
  });

  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const call = () => TestBed.inject(AiApi).post('fn', {}, (d) => d, 1000);

  async function failure(): Promise<AiError> {
    try {
      await call();
    } catch (error) {
      expect(error).toBeInstanceOf(AiError);
      return error as AiError;
    }
    throw new Error('expected a failure');
  }

  it('turns every failure into a student-friendly AiError', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    // v3: the network message says the text is safe.
    expect(await failure()).toMatchObject({ kind: 'unavailable', message: "We couldn't reach the AI. Your text is safe." });

    fetchMock.mockResolvedValueOnce(reply(429, { error: { code: 'rate_limited', message: 'Please wait.' } }));
    // v3: one calm limit message everywhere, with the way out.
    expect(await failure()).toMatchObject({
      kind: 'busy',
      message: "You've reached the limit for now. Try again in a few minutes. Demo lessons still work.",
    });

    // The daily cap of the whole app: the honest words of the function (« for today »).
    fetchMock.mockResolvedValueOnce(reply(503, { error: { code: 'daily_cap', message: 'Limit for today.' } }));
    expect(await failure()).toMatchObject({ kind: 'busy', message: 'Limit for today.' });

    fetchMock.mockResolvedValueOnce(reply(400, { error: { code: 'too_short', message: 'Too short.' } }));
    expect(await failure()).toMatchObject({ kind: 'too-short' });

    fetchMock.mockResolvedValueOnce(reply(422, { error: { code: 'refused', message: 'No.' } }));
    expect(await failure()).toMatchObject({ kind: 'refused' });

    // A gateway page that is not ours: generic message, never the raw body.
    fetchMock.mockResolvedValueOnce(new Response('<html>Bad gateway</html>', { status: 502 }));
    expect((await failure()).message).toBe('The AI service is not available right now. You can still use a demo lesson.');
  });

  it('offline mode: no connection → « offline » at once and no request; a drop during the request is checked, and the AI being down alone stays « unavailable »', async () => {
    const probe = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ application: 'EduBridge AI' }) }) as unknown as Response);
    TestBed.overrideProvider(PROBE_FETCH, { useValue: probe as unknown as typeof fetch });
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    window.dispatchEvent(new Event('offline')); // the service reads the browser state when it starts
    TestBed.inject(ConnectivityService);
    window.dispatchEvent(new Event('offline'));
    expect(await failure()).toMatchObject({ kind: 'offline', message: OFFLINE_MESSAGE });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(OFFLINE_MESSAGE).toBe("You're offline. Try again when you're back online.");

    // The connection drops during the request.
    onLine.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r));
    fetchMock.mockImplementationOnce(async () => {
      onLine.mockReturnValue(false);
      window.dispatchEvent(new Event('offline'));
      throw new TypeError('Failed to fetch');
    });
    expect(await failure()).toMatchObject({ kind: 'offline' });

    // Online, only the AI cannot be reached.
    onLine.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r));
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await failure()).toMatchObject({ kind: 'unavailable', message: "We couldn't reach the AI. Your text is safe." });
    onLine.mockRestore();
  });

  it('offline mode with the service worker: a request that cannot reach the network comes back as 504 → « We couldn\'t reach the AI », and our own site is checked', async () => {
    const probe = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ application: 'EduBridge AI' }) }) as unknown as Response);
    TestBed.overrideProvider(PROBE_FETCH, { useValue: probe as unknown as typeof fetch });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 504, statusText: 'Gateway Timeout' }));
    expect(await failure()).toMatchObject({ kind: 'unavailable', message: "We couldn't reach the AI. Your text is safe." });
    await new Promise((r) => setTimeout(r));
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it('rejects an answer that does not match the schema', async () => {
    fetchMock.mockResolvedValue(reply(200, { adaptation: { type: 'DENSITY', steps: ['only one'] } }));
    const section = getDemoLesson('water-cycle')!.sections[0] as Section;
    await expect(TestBed.inject(AdaptationClient).fetch(section, 'DENSITY', 'en', [])).rejects.toBeInstanceOf(AiError);
  });

  it('asks adapt-section for one barrier and returns the validated adaptation', async () => {
    const section = getDemoLesson('water-cycle')!.sections[0] as Section;
    fetchMock.mockResolvedValue(reply(200, { adaptation: { type: 'DENSITY', steps: ['One.', 'Two.'] } }));
    const adaptation = await TestBed.inject(AdaptationClient).fetch(section, 'DENSITY', 'en', ['vapour']);
    expect(adaptation).toEqual({ type: 'DENSITY', steps: ['One.', 'Two.'] });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/adapt-section$/);
    expect(JSON.parse(init.body as string)).toMatchObject({ language: 'en', barrier: 'DENSITY', markedWords: ['vapour'] });
  });

  it('refuses a LANGUAGE adaptation that cannot be shown side by side', async () => {
    const section = getDemoLesson('water-cycle')!.sections[0] as Section;
    fetchMock.mockResolvedValue(
      reply(200, { adaptation: { type: 'LANGUAGE', translations: [{ lang: 'fr', paragraphs: ['Un seul.', 'x', 'y', 'z', 'w'] }] } }),
    );
    await expect(TestBed.inject(AdaptationClient).fetch(section, 'LANGUAGE', 'en', [])).rejects.toBeInstanceOf(AiError);
  });
});
