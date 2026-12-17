import { Component, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { AudioPlaybackService, Track } from '../../core/audio-player';
import { LOCAL_SPEECH, SAMPLE, SpeechSource, hasDemoRecording } from '../../core/narration';
import { Lesson, LessonLanguage, LESSON_LANGUAGES } from '../../shared/models';
import { ProviderId } from '../../shared/speech-contract';
import { ReadAloud } from './read-aloud';
import { Icon } from '../../shared/icon/icon';

export type ReadingView = 'original' | 'simple' | 'ideas';

/**
 * Compact player (DESIGN.md v3): one line with Listen/Pause/Resume, a read-only progress bar, the time,
 * the speed, Start over and a "More" menu (voice, device voice, one privacy note). What is read follows the
 * bite's "View" (Original / Simple explanation / Key ideas), chosen above the text by the reader.
 */
@Component({
  selector: 'app-section-audio',
  imports: [ReadAloud, Icon, NgTemplateOutlet],
  templateUrl: './section-audio.html',
  styleUrl: './section-audio.scss',
  host: { '(keydown.escape)': 'closeMenu()' },
})
export class SectionAudio {
  readonly block = input.required<string>();
  readonly lang = input.required<LessonLanguage>();
  readonly texts = input.required<string[]>();
  readonly lesson = input<Lesson>();
  readonly documentId = input<string>();
  readonly lessonId = input<string>();
  readonly sectionId = input<string>();
  readonly label = input('Section audio');
  /** A small "Listen" button (chat replies, review cards) that opens the same line when pressed. */
  readonly compact = input(false);
  readonly preview = input(false);
  readonly mode = input<ReadingView>('original');
  readonly simplified = input('');
  protected readonly player = inject(AudioPlaybackService);
  protected readonly source = inject(SpeechSource);
  protected readonly local = inject(LOCAL_SPEECH);
  protected readonly prefs = this.player.settings;
  protected readonly catalog = computed(() => this.source.catalogs()[this.prefs().provider]);
  protected readonly rates = [0.5, 0.75, 1, 1.25, 1.5, 2];
  protected readonly languages = LESSON_LANGUAGES;
  protected readonly languageNames = { ar: 'العربية', fr: 'Français', en: 'English' };
  protected readonly previewLanguage = signal<LessonLanguage>('en');
  protected readonly menuOpen = signal(false);
  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');
  protected readonly section = computed(() =>
    this.compact() ? undefined : this.lesson()?.sections.find((s) => s.id === this.sectionId()),
  );
  /** Prepared recordings of this demo bite, original language first (only those in the manifest). */
  protected readonly editions = computed<LessonLanguage[]>(() => {
    const lesson = this.lesson();
    if (this.local || !this.section() || lesson?.source !== 'demo' || this.mode() !== 'original') return [];
    const order = [lesson.language, ...LESSON_LANGUAGES.filter((l) => l !== lesson.language)];
    return order.filter((l) => hasDemoRecording([lesson.id, this.sectionId(), l].join('-')));
  });
  // Only demo lessons with a recording in the manifest are prepared. A private lesson never
  // requests a file by its ID or sends its text to a static host.
  protected readonly prepared = computed(() => this.editions().length > 0);
  /** null = the original (the lesson's own language). */
  private readonly chosenEdition = signal<LessonLanguage | 'custom' | null>(null);
  protected readonly edition = computed<LessonLanguage | 'custom'>(() => {
    const chosen = this.chosenEdition();
    if (chosen === 'custom') return 'custom';
    return chosen && this.editions().includes(chosen) ? chosen : (this.editions()[0] ?? 'custom');
  });
  protected readonly recorded = computed(() => this.prepared() && this.edition() !== 'custom');
  protected readonly simple = computed(
    () => this.section()?.adaptations.VOCABULARY?.paragraphs.join('\n\n') || this.simplified(),
  );
  protected readonly terms = computed(() => this.section()?.keyTerms ?? []);
  protected readonly deviceLanguage = computed(() => {
    if (this.recorded()) return this.edition() as LessonLanguage;
    const choice = this.player.language();
    return choice === 'auto' ? (this.preview() ? this.previewLanguage() : this.lang()) : choice;
  });
  protected readonly content = computed(() => {
    if (this.recorded() && this.edition() !== this.lesson()?.language) {
      return (
        this.section()?.adaptations.LANGUAGE?.translations.find((t) => t.lang === this.edition())
          ?.paragraphs ?? []
      );
    }
    if (this.preview()) return [SAMPLE[this.deviceLanguage()]];
    if (this.mode() === 'simple') return [this.simple()];
    if (this.mode() === 'ideas') return this.terms();
    return this.texts();
  });
  protected readonly current = computed<Track>(() => ({
    key: this.block() + '|' + this.mode() + (this.recorded() ? '|' + this.edition() : ''),
    demoAudio: this.recorded()
      ? [this.lesson()?.id, this.sectionId(), this.edition()].join('-')
      : undefined,
    text: this.content().join('\n\n'),
    language: this.preview() || this.recorded() ? this.deviceLanguage() : this.lang(),
    documentId: this.lesson()?.documentId ?? this.documentId(),
    lessonId: this.lesson()?.id ?? this.lessonId(),
    sectionId: this.sectionId(),
  }));
  protected readonly active = computed(() => this.player.track()?.key === this.current().key);
  /** Voices of the chosen provider for the language being read (loaded when the menu opens). */
  protected readonly voiceChoices = computed(
    () => this.catalog()?.voices.filter((v) => v.language === this.deviceLanguage()) ?? [],
  );
  protected readonly selectedVoice = computed(
    () => this.prefs().voices[this.prefs().provider + '-' + this.deviceLanguage()] ?? '',
  );
  /** « Soft (Achernar) »: Google's word for the voice, then its name. */
  protected voiceName(v: { id: string; style?: string }) {
    return v.style ? `${v.style} (${v.id})` : v.id;
  }
  protected readonly playLabel = computed(() => {
    const state = this.player.state();
    if (state === 'playing') return 'Pause';
    if (state === 'preparing') return 'Cancel';
    return this.player.position() > 0 ? 'Resume' : 'Listen';
  });
  protected readonly percent = computed(() =>
    this.player.duration() ? Math.min(100, (this.player.position() / this.player.duration()) * 100) : 0,
  );

  constructor() {
    effect((onCleanup) => {
      const track = this.current();
      if (!this.compact()) untracked(() => this.player.open(track));
      onCleanup(() =>
        untracked(() => {
          if (this.player.track()?.key === track.key) this.player.pause();
        }),
      );
    });
  }
  /** Chat and review: one press opens this text and starts reading (inside the click, for Safari). */
  protected listenCompact() {
    this.player.open(this.current());
    void this.player.play();
  }
  /** One button: Listen → Pause → Resume. Called directly in the click so Safari allows playback. */
  protected toggle() {
    if (this.player.playing() || this.player.loading()) this.player.pause();
    else void this.player.play();
  }
  protected toggleMenu() {
    const open = !this.menuOpen();
    this.menuOpen.set(open);
    // Prepared demo recordings need no voice list: nothing is sent online for them.
    if (open && !this.recorded()) void this.discover();
  }
  protected closeMenu() {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    this.menuButton()?.nativeElement.focus();
  }
  protected async discover() {
    try {
      await this.source.discover(this.prefs().provider);
    } catch {
      /* The voice list stays empty; the device voice is still offered. */
    }
  }
  /** "English · original", "Français · traduction", "العربية · ترجمة": each label in its own language. */
  protected editionLabel(code: LessonLanguage, original: boolean): string {
    const kind = { en: ['original', 'translation'], fr: ['original', 'traduction'], ar: ['الأصل', 'ترجمة'] }[code];
    return this.languageNames[code] + ' · ' + kind[original ? 0 : 1];
  }

  protected chooseEdition(edition: LessonLanguage | 'custom') {
    this.chosenEdition.set(edition);
    if (edition === 'custom') void this.discover();
  }
  protected setProvider(provider: ProviderId) {
    this.player.configure({ provider });
    void this.discover();
  }
  protected voice(id: string) {
    const voices = { ...this.prefs().voices };
    const key = this.prefs().provider + '-' + this.deviceLanguage();
    if (id) voices[key] = id;
    else delete voices[key];
    this.player.configure({ voices });
  }
  /** Gemini only: a short calm style (default) or none, so the voices can be compared both ways. */
  protected style(expressive: boolean) {
    this.player.configure({ expressive });
  }
  protected time(seconds: number) {
    return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  }
}
