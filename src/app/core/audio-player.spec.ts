import { TestBed } from '@angular/core/testing';
import { AUDIO_ELEMENT, AudioPlayer, NARRATOR } from './audio-player';

describe('section media clock', () => {
  const track = { key: 'water|s1', text: 'Water rises.', language: 'en' as const };
  const generate = vi.fn();
  function media() {
    return {
      currentTime: 0,
      duration: 65,
      play: vi.fn().mockResolvedValue(undefined),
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
    generate
      .mockReset()
      .mockResolvedValue({
        data: new Blob(['mp3']),
        key: 'mock',
        provider: 'edge',
        cached: false,
        stored: true,
        cues: [],
        segments: [],
      });
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL() {
          return 'blob:test';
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
      expect(audio.play).toHaveBeenCalledOnce();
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
});
