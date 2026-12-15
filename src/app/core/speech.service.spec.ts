import { TestBed } from '@angular/core/testing';
import { SpeechService } from './speech.service';

class FakeUtterance {
  lang = '';
  voice: unknown = null;
  rate = 1;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public text: string) {}
}

function installFakeSpeech(voiceLangs: string[]) {
  const spoken: FakeUtterance[] = [];
  const synth = {
    getVoices: () => voiceLangs.map((lang) => ({ lang, name: lang })),
    speak: (u: FakeUtterance) => spoken.push(u),
    cancel: vi.fn(),
    addEventListener: vi.fn(),
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  (globalThis as Record<string, unknown>)['SpeechSynthesisUtterance'] = FakeUtterance;
  return { synth, spoken };
}

describe('SpeechService', () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>)['speechSynthesis'];
    delete (globalThis as Record<string, unknown>)['SpeechSynthesisUtterance'];
  });

  it('reports when speech is not supported', () => {
    const speech = TestBed.inject(SpeechService);
    expect(speech.supported).toBe(false);
    expect(speech.problem('en')).toBe('Reading aloud is not available in this browser.');
  });

  it('reports a missing voice for the language', () => {
    installFakeSpeech(['en-US', 'fr-FR']);
    const speech = TestBed.inject(SpeechService);
    expect(speech.problem('en')).toBeNull();
    expect(speech.problem('fr')).toBeNull();
    expect(speech.problem('ar')).toBe('No Arabic voice on this device.');
  });

  it('reads texts in order, exposes the position, and stops', () => {
    const { synth, spoken } = installFakeSpeech(['en-GB']);
    const speech = TestBed.inject(SpeechService);
    speech.speak('block', ['One.', 'Two.'], 'en');
    expect(spoken.map((u) => u.text)).toEqual(['One.']);
    expect(spoken[0].lang).toBe('en-GB');
    expect(speech.isReading('block', 0)).toBe(true);

    spoken[0].onend?.();
    expect(spoken.map((u) => u.text)).toEqual(['One.', 'Two.']);
    expect(speech.isReading('block', 1)).toBe(true);

    speech.stop();
    expect(synth.cancel).toHaveBeenCalled();
    expect(speech.speaking()).toBe(false);
    spoken[1].onend?.(); // a late event from the stopped reading is ignored
    expect(spoken.length).toBe(2);
    expect(speech.speaking()).toBe(false);
  });

  it('does not speak when the voice is missing', () => {
    const { spoken } = installFakeSpeech(['en-US']);
    TestBed.inject(SpeechService).speak('x', ['مرحبا'], 'ar');
    expect(spoken.length).toBe(0);
  });
});
