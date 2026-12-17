import { TestBed } from '@angular/core/testing';
import { SPEECH_RATE_STORAGE_KEY, SpeechService, pickVoice } from './speech.service';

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
    pause: vi.fn(),
    resume: vi.fn(),
    addEventListener: vi.fn(),
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  (globalThis as Record<string, unknown>)['SpeechSynthesisUtterance'] = FakeUtterance;
  return { synth, spoken };
}

describe('SpeechService', () => {
  beforeEach(() => localStorage.clear());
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

  it('pauses the same device utterance without cancelling or starting over', () => {
    const { spoken, synth } = installFakeSpeech(['fr-FR']);
    const speech=TestBed.inject(SpeechService);
    speech.speak('part',['Le soleil chauffe la mer.'],'fr');
    synth.cancel.mockClear();
    speech.pause();
    expect(speech.paused()).toBe(true);
    speech.resume();
    expect(synth.pause).toHaveBeenCalledOnce();
    expect(synth.resume).toHaveBeenCalledOnce();
    expect(synth.cancel).not.toHaveBeenCalled();
    expect(spoken).toHaveLength(1);
  });

  it('does not speak when the voice is missing', () => {
    const { spoken } = installFakeSpeech(['en-US']);
    TestBed.inject(SpeechService).speak('x', ['مرحبا'], 'ar');
    expect(spoken.length).toBe(0);
  });

  it('reading speed: Normal by default, changed in Settings, kept on this device and used for each paragraph', () => {
    const { spoken } = installFakeSpeech(['en-GB']);
    const speech = TestBed.inject(SpeechService);
    expect(speech.rate()).toBe(0.95);

    speech.setRate(0.75);
    expect(localStorage.getItem(SPEECH_RATE_STORAGE_KEY)).toBe('0.75');
    speech.speak('block', ['One.', 'Two.'], 'en');
    expect(spoken[0].rate).toBe(0.75);
    // A change in the middle of a reading applies from the next paragraph.
    speech.setRate(1.2);
    spoken[0].onend?.();
    expect(spoken[1].rate).toBe(1.2);
  });

  it('reading speed: only the offered values are accepted, and a bad saved value is ignored', () => {
    const speech = TestBed.inject(SpeechService);
    speech.setRate(5);
    expect(speech.rate()).toBe(0.95);
    TestBed.resetTestingModule();
    localStorage.setItem(SPEECH_RATE_STORAGE_KEY, 'fast');
    expect(TestBed.inject(SpeechService).rate()).toBe(0.95);
    TestBed.resetTestingModule();
    localStorage.setItem(SPEECH_RATE_STORAGE_KEY, '1.2');
    expect(TestBed.inject(SpeechService).rate()).toBe(1.2);
  });

  it('a real error says so (never silent); a Stop or a new reading is not an error', () => {
    const { spoken } = installFakeSpeech(['en-GB']);
    const speech = TestBed.inject(SpeechService);
    speech.speak('a', ['One.'], 'en');
    (spoken[0].onerror as unknown as (e: { error: string }) => void)({ error: 'interrupted' });
    expect(speech.failure()).toBeNull();

    speech.speak('a', ['One again.'], 'en');
    (spoken[1].onerror as unknown as (e: { error: string }) => void)({ error: 'synthesis-failed' });
    expect(speech.failure()).toBe('Reading aloud did not work on this device. You can still read the text.');
    expect(speech.speaking()).toBe(false);

    speech.speak('a', ['Try again.'], 'en'); // a new try clears the message
    expect(speech.failure()).toBeNull();
  });
});

describe('pickVoice (clearest device voice)', () => {
  const v = (name: string, lang: string, extra: Partial<SpeechSynthesisVoice> = {}) =>
    ({ name, lang, localService: true, default: false, voiceURI: name, ...extra }) as SpeechSynthesisVoice;

  it('prefers a Natural or Online voice over the first old local one', () => {
    const voices = [
      v('Microsoft David - English (United States)', 'en-US', { default: true }),
      v('Microsoft Aria Online (Natural) - English (United States)', 'en-US', { localService: false }),
      v('Google US English', 'en-US', { localService: false }),
    ];
    expect(pickVoice(voices, 'en')?.name).toContain('Aria Online (Natural)');
  });

  it('keeps to the language, and finds Arabic voices written ar_SA', () => {
    const voices = [v('Google français', 'fr-FR', { localService: false }), v('Maged', 'ar_SA')];
    expect(pickVoice(voices, 'ar')?.name).toBe('Maged');
    expect(pickVoice(voices, 'en')).toBeNull();
  });

  it('never picks a macOS novelty voice when a normal one exists', () => {
    const voices = [v('Bubbles', 'en-US', { default: true }), v('Samantha', 'en-US')];
    expect(pickVoice(voices, 'en')?.name).toBe('Samantha');
  });

  it('on a tie keeps the device order', () => {
    expect(pickVoice([v('Thomas', 'fr-FR'), v('Amélie', 'fr-CA')], 'fr')?.name).toBe('Thomas');
  });
});
