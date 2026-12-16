import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { AudioPlaybackService, Track } from '../../core/audio-player';
import { ContextBuilderService } from '../../core/context-builder.service';
import { LOCAL_SPEECH, SAMPLE, SpeechSource } from '../../core/narration';
import { Lesson, LessonLanguage, LESSON_LANGUAGES } from '../../shared/models';
import { ProviderId } from '../../shared/speech-contract';
import { ReadAloud } from './read-aloud';
import { Icon } from '../../shared/icon/icon';

@Component({
  selector: 'app-section-audio',
  imports: [ReadAloud, Icon],
  templateUrl: './section-audio.html',
  styleUrl: './section-audio.scss',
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
  readonly compact = input(false);
  readonly preview = input(false);
  protected readonly player = inject(AudioPlaybackService);
  protected readonly source = inject(SpeechSource);
  protected readonly local = inject(LOCAL_SPEECH);
  private readonly tutor = inject(ContextBuilderService);
  protected readonly prefs = this.player.settings;
  protected readonly catalog = computed(() => this.source.catalogs()[this.prefs().provider]);
  protected readonly rates = [0.5, 0.75, 1, 1.25, 1.5, 2];
  protected readonly languages = LESSON_LANGUAGES;
  protected readonly languageNames = { ar: 'العربية', fr: 'Français', en: 'English' };
  protected readonly previewLanguage = signal<LessonLanguage>('en');
  protected readonly mode = linkedSignal(() => {
    this.block();
    return 'original';
  });
  protected readonly simplified = linkedSignal(() => {
    this.block();
    return '';
  });
  protected readonly preparing = signal(false);
  protected readonly issue = signal('');
  protected readonly status = signal('');
  protected readonly expanded = signal(false);
  protected readonly section = computed(() =>
    this.compact() ? undefined : this.lesson()?.sections.find((s) => s.id === this.sectionId()),
  );
  // Only the two public courses have prepared versions. A private lesson never
  // requests a file by its ID or sends its text to a static host.
  protected readonly prepared = computed(() => {
    const lesson = this.lesson();
    return (
      !this.local &&
      this.section() &&
      lesson?.source === 'demo' &&
      ['water-cycle', 'adding-fractions'].includes(lesson.id) &&
      this.mode() === 'original'
    );
  });
  protected readonly edition = signal<LessonLanguage | 'custom'>('en');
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
    if (this.recorded() && this.edition() !== 'en') {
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
  protected readonly checking = signal(false);
  protected readonly choices = computed(() => {
    const lang = this.prefs().language;
    return this.languages
      .filter((l) => lang === 'auto' || l === lang)
      .map((language) => ({
        language,
        choices: this.catalog()?.voices.filter((v) => v.language === language) ?? [],
        selected: this.prefs().voices[this.prefs().provider + '-' + language] ?? '',
      }));
  });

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
  protected activate() {
    this.player.open(this.current());
  }
  protected async chooseMode(mode: string) {
    const section = this.section(),
      lesson = this.lesson();
    this.issue.set('');
    if (mode === 'simple' && !this.simple() && section && lesson) {
      this.preparing.set(true);
      this.player.pause();
      try {
        const reply = await this.tutor.send(
          { lesson, sectionId: section.id },
          crypto.randomUUID(),
          'Explain the main ideas in this section in simpler words.',
          lesson.language,
          'explain',
          [],
          false,
        );
        if (section !== this.section()) return;
        this.simplified.set(reply.answer);
      } catch {
        this.issue.set(
          'The tutor could not simplify this section. The original is still available.',
        );
        return;
      } finally {
        this.preparing.set(false);
      }
    }
    this.mode.set(mode);
  }
  protected async discover(refresh = false) {
    const provider = this.prefs().provider;
    this.checking.set(true);
    try {
      await this.source.discover(provider, refresh);
    } catch {
      /* The provider status is shown below the selector. */
    } finally {
      if (this.prefs().provider === provider) this.checking.set(false);
    }
  }
  protected setProvider(provider: ProviderId) {
    this.player.configure({ provider });
    void this.discover();
  }
  protected voice(language: LessonLanguage, id: string) {
    const voices = { ...this.prefs().voices };
    const key = this.prefs().provider + '-' + language;
    if (id) voices[key] = id;
    else delete voices[key];
    this.player.configure({ voices });
  }
  protected defaults() {
    this.player.reset();
    this.previewLanguage.set('en');
    void this.discover();
  }
  protected async clear() {
    const cleared = await this.player.clear();
    this.activate();
    this.status.set(
      cleared ? 'Saved audio and positions cleared.' : 'Unable to clear saved audio.',
    );
  }
  protected time(seconds: number) {
    return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  }
}
