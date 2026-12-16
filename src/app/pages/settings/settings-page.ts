import { SectionAudio } from '../lesson/section-audio';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild, Injector } from '@angular/core';
import { OfflineReadyService } from '../../core/offline-ready.service';
import { StoragePersistence, sizeLabel } from '../../core/storage-persistence';
import { DeviceData } from '../../core/device-data';
import { HelpLanguageService } from '../../core/help-language.service';
import { READING_LIMITS, ReadingSettingsService } from '../../core/reading-settings.service';
import { SPEECH_RATES, SpeechService } from '../../core/speech.service';
import { ThemeSwitch } from '../../layout/theme-switch';
import { Icon } from '../../shared/icon/icon';
import { LESSON_LANGUAGES, LessonLanguage } from '../../shared/models';

const LANGUAGE_LABELS: Record<LessonLanguage, { label: string; dir: 'ltr' | 'rtl' }> = {
  en: { label: 'English', dir: 'ltr' },
  fr: { label: 'Français', dir: 'ltr' },
  ar: { label: 'العربية', dir: 'rtl' },
};

/** /settings: how the text looks (size, spacing, theme), "My language", and a short About. */
@Component({
  selector: 'app-settings-page',
  imports: [ThemeSwitch, SectionAudio, Icon],
  templateUrl: './settings-page.html',
  styleUrl: './settings-page.scss',
})
export class SettingsPage {
  protected readonly reading = inject(ReadingSettingsService);
  protected readonly help = inject(HelpLanguageService);
  protected readonly speech = inject(SpeechService);
  protected readonly speechRates = SPEECH_RATES;
  protected readonly limits = READING_LIMITS;
  protected readonly languages = LESSON_LANGUAGES.map((value) => ({ value, ...LANGUAGE_LABELS[value] }));

  protected readonly size = computed(() => this.reading.settings().size);
  protected readonly leading = computed(() => this.reading.settings().leading);

  private readonly deviceData = inject(DeviceData);
  protected readonly offlineReady = inject(OfflineReadyService);
  protected readonly persistence = inject(StoragePersistence);
  protected readonly sizeLabel = sizeLabel;
  private readonly announcer = inject(LiveAnnouncer);
  private readonly injector = inject(Injector);
  private readonly question = viewChild<ElementRef<HTMLElement>>('deleteQuestion');
  private readonly deleteButton = viewChild<ElementRef<HTMLButtonElement>>('deleteButton');
  protected readonly confirming = signal(false);
  protected readonly deleting = signal(false);
  protected readonly deleteFailed = signal(false);
  protected readonly deleted = signal(this.deviceData.takeDeletedNotice());

  constructor() {
    void this.offlineReady.refresh();
    void this.persistence.refresh();
    if (this.deleted()) void this.announcer.announce('Your data was deleted from this device.');
  }

  protected askDelete(): void {
    this.deleteFailed.set(false);
    this.confirming.set(true);
    afterNextRender(() => this.question()?.nativeElement.focus(), { injector: this.injector });
  }

  protected cancelDelete(): void {
    this.confirming.set(false);
    afterNextRender(() => this.deleteButton()?.nativeElement.focus(), { injector: this.injector });
  }

  protected async confirmDelete(): Promise<void> {
    if (this.deleting()) return;
    this.deleting.set(true);
    const done = await this.deviceData.deleteAll();
    this.deleting.set(false);
    if (done) return;
    this.deleteFailed.set(true);
    void this.announcer.announce('Some data could not be deleted. Try again.');
  }

  protected onSize(event: Event): void {
    this.reading.setSize(Number((event.target as HTMLInputElement).value));
  }

  protected onLeading(event: Event): void {
    this.reading.setLeading(Number((event.target as HTMLInputElement).value));
  }
}
