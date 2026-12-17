import { TestBed } from '@angular/core/testing';
import { AUDIO_ELEMENT, AudioPlayer, NARRATOR } from './audio-player';

describe('section media clock', () => {
  const track = { key: 'water|s1', text: 'Water rises.', language: 'en' as const };
  const generate = vi.fn();
  /** The player shares one element; its first play() is the silent unlock (a small WAV blob), not a real start. */
  function media() {
    const real: string[] = [];
    return {
      real,
      currentTime: 0,
      duration: 65,
      play: vi.fn(function (this: { src: string }) {
        if (this.src !== 'blob:silence') real.push(this.src);
        return Promise.resolve();
      }),
      pause: vi.fn(),
      src: '',
      onloadedmetadata: vi.fn(),
      ontimeupdate: vi.fn(),
      onended: vi.fn(),
      onerror: vi.fn(),
    };
  }
  let audio: ReturnType<typeof media>;
  let player: AudioPlayer;
  beforeEach(() => {
    localStorage.clear();
    generate.mockReset().mockResolvedValue({
      data: new Blob(['mp3']),
      key: 'mock',
      provider: 'gemini',
      cached: false,
      stored: true,
      cues: [],
      segments: [],
    });
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL(blob: Blob) {
          return blob.type === 'audio/wav' && blob.size < 400 ? 'blob:silence' : 'blob:test';
        }
        static override revokeObjectURL() {
          return undefined;
        }
      },
    );
    TestBed.configureTestingModule({
      providers: [
        AudioPlayer,
        { provide: AUDIO_ELEMENT, useValue: () => (audio = media()) },
        { provide: NARRATOR, useValue: { generate } },
      ],
    });
    player = TestBed.inject(AudioPlayer);
    player.open(track);
  });
  afterEach(() => {
    player.ngOnDestroy();
    vi.unstubAllGlobals();
  });
  for (const lang of ['ar', 'fr', 'en'] as const) {
    it('resumes after pause and section changes in ' + lang, async () => {
      player.switchLanguage(lang);
      await player.play();
      audio.onloadedmetadata();
      expect(audio.real).toHaveLength(1);
      audio.currentTime = 22.25;
      audio.ontimeupdate();
      player.pause();
      expect(player.position()).toBe(22.25);
      await player.play();
      expect(audio.currentTime).toBe(22.25);
      player.seek(player.position() + 10);
      expect(audio.currentTime).toBe(32.25);
      player.open({ ...track, key: 'other|s1' });
      expect(player.position()).toBe(0);
      player.open(track);
      expect(player.language()).toBe(lang);
      await player.play();
      audio.onloadedmetadata();
      expect(audio.currentTime).toBe(32.25);
      player.restart();
      expect(audio.currentTime).toBe(0);
      player.speed(1.2);
      expect(player.rate()).toBe(1.2);
      audio.onended();
      expect(player.playing()).toBe(false);
    });
  }
  it('keeps a checkpoint on failed generation and can retry', async () => {
    generate.mockRejectedValueOnce(new Error('offline'));
    await player.play();
    expect(player.error()).toContain('unavailable');
    await player.play();
    audio.onloadedmetadata();
    expect(player.playing()).toBe(true);
  });
  it('ignores a late response from a previous section', async () => {
    const pending = player.play();
    player.open({ ...track, key: 'next' });
    await pending;
    expect(player.loading()).toBe(false);
    expect(player.playing()).toBe(false);
  });

  it('coalesces double play and keeps the same source through pause, seek, volume and speed changes', async () => {
    await Promise.all([player.play(), player.play()]);
    audio.onloadedmetadata();
    const first = audio;
    player.seek(35);
    player.pause();
    expect(first.pause).toHaveBeenCalledOnce();
    player.speed(1.5);
    player.configure({ volume: 0.3 });
    await player.play();
    expect(audio).toBe(first);
    expect(audio).toMatchObject({ currentTime: 35, playbackRate: 1.5, volume: 0.3 });
    player.seek(player.position() - 10);
    expect(audio.currentTime).toBe(25);
    player.seek(-100);
    expect(audio.currentTime).toBe(0);
    player.seek(1000);
    expect(audio.currentTime).toBe(65);
    expect(generate).toHaveBeenCalledOnce();
  });

  it('cancels generation and ignores stale metadata on navigation', async () => {
    const start = player.play();
    player.pause();
    expect(generate.mock.calls[0][2].aborted).toBe(true);
    await start;
    await player.play();
    const obsolete = audio.onloadedmetadata;
    player.open({ ...track, key: 'other' });
    obsolete();
    expect(audio.real).toHaveLength(0);
  });

  it('avoids restoring incompatible text, voices or recording identities', async () => {
    await player.play();
    audio.onloadedmetadata();
    player.seek(35);
    player.open({ ...track, text: 'Another lesson.' });
    expect(player.position()).toBe(0);
    player.open(track);
    expect(player.position()).toBe(35);
    player.configure({ voices: { 'edge-en': 'voice2' } });
    expect(player.position()).toBe(0);
    player.reset();
    generate.mockResolvedValueOnce({
      data: new Blob(['new']),
      key: 'different',
      provider: 'edge',
      segments: [],
      cues: [],
      stored: true,
    });
    const plays = audio.real.length;
    await player.play();
    audio.onloadedmetadata();
    expect(audio.currentTime).toBe(0);
    expect(audio.real).toHaveLength(plays);
  });

  it('checks the real duration and tracks only the current measured sentence', async () => {
    generate.mockResolvedValueOnce({
      data: new Blob(['wave']),
      key: 'test',
      provider: 'piper',
      segments: [{ text: 'One.' }, { text: 'Two.' }],
      cues: [
        [0, 0, 2000],
        [1, 2000, 4000],
      ],
      stored: true,
    });
    await player.play();
    audio.onloadedmetadata();
    expect(audio.real).toHaveLength(0);
    expect(player.notice()).toContain('Piper');
    await player.play();
    player.seek(3);
    player.pause();
    expect(player.sentence()?.text).toBe('Two.');
    player.seek(1);
    expect(player.sentence()?.text).toBe('One.');
    player.configure({ highlight: false });
    expect(player.sentence()).toBeUndefined();
    player.configure({ highlight: true });
    player.seek(5);
    expect(player.sentence()).toBeUndefined();
    player.open({ ...track, key: '2' });
    player.open(track);
    generate.mockResolvedValueOnce({
      data: new Blob(['wave']),
      key: 'test',
      provider: 'piper',
      segments: [],
      cues: [],
      stored: true,
    });
    await player.play();
    audio.duration = 3;
    audio.onloadedmetadata();
    expect(audio.currentTime).toBe(0);
  });
  it('unlocks one shared element inside the click, before the recording arrives', async () => {
    let finish!: (v: unknown) => void;
    generate.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const pending = player.play();
    // Synchronous part of the click: the silent sound was started on the shared element.
    expect(audio.play).toHaveBeenCalledOnce();
    expect(audio.src).toBe('blob:silence');
    expect(player.state()).toBe('preparing');
    finish({ data: new Blob(['mp3']), key: 'mock', provider: 'gemini', cues: [], segments: [], stored: true });
    await pending;
    audio.onloadedmetadata();
    expect(audio.real).toEqual(['blob:test']);
    expect(player.state()).toBe('playing');
  });
  it('shows "ready" instead of an error when the browser refuses to start on its own', async () => {
    await player.play();
    audio.play.mockImplementationOnce(() => Promise.reject(new DOMException('No gesture', 'NotAllowedError')));
    audio.onloadedmetadata();
    await Promise.resolve();
    await Promise.resolve();
    expect(player.error()).toBe('');
    expect(player.blocked()).toBe(true);
    expect(player.state()).toBe('ready');
    await player.play();
    expect(player.state()).toBe('playing');
    expect(player.blocked()).toBe(false);
  });
  it('Pause then Play resumes at the same second, Start over plays from zero', async () => {
    await player.play();
    audio.onloadedmetadata();
    audio.currentTime = 12.5;
    audio.ontimeupdate();
    player.pause();
    expect(player.state()).toBe('paused');
    await player.play();
    expect(audio.currentTime).toBe(12.5);
    expect(player.state()).toBe('playing');
    player.pause();
    player.restart();
    expect(audio.currentTime).toBe(0);
    expect(player.playing()).toBe(true);
    expect(generate).toHaveBeenCalledOnce();
  });
});
