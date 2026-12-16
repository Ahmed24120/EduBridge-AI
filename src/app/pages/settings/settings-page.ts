import { SectionAudio } from '../lesson/section-audio';
import { Component, computed, inject } from '@angular/core';
import { HelpLanguageService } from '../../core/help-language.service';
import { READING_LIMITS, ReadingSettingsService } from '../../core/reading-settings.service';
import { SPEECH_RATES, SpeechService } from '../../core/speech.service';
import { ThemeSwitch } from '../../layout/theme-switch';
import { LESSON_LANGUAGES, LessonLanguage } from '../../shared/models';

const LANGUAGE_LABELS: Record<LessonLanguage, { label: string; dir: 'ltr' | 'rtl' }> = {
  en: { label: 'English', dir: 'ltr' },
  fr: { label: 'Français', dir: 'ltr' },
  ar: { label: 'العربية', dir: 'rtl' },
};

/** /settings: how the text looks (size, spacing, theme), "My language", and a short About. */
@Component({
  selector: 'app-settings-page',
  imports: [ThemeSwitch, SectionAudio],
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

  protected onSize(event: Event): void {
    this.reading.setSize(Number((event.target as HTMLInputElement).value));
  }

  protected onLeading(event: Event): void {
    this.reading.setLeading(Number((event.target as HTMLInputElement).value));
  }
}
