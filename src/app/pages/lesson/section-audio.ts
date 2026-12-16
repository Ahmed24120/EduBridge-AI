import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { AudioPlayer } from '../../core/audio-player';
import { SpeechService, SPEECH_RATES } from '../../core/speech.service';
import { LessonLanguage } from '../../shared/models';
import { ReadAloud } from './read-aloud';

@Component({
  selector: 'app-section-audio',
  providers: [AudioPlayer],
  imports: [ReadAloud],
  template: `
    <section class="study-stack audio" aria-label="Section audio">
      <h3 class="text-title-md">Section audio</h3>
      <div class="study-actions">
        <label
          >Voice language
          <select
            class="study-select"
            [value]="player.language()"
            (change)="player.switchLanguage($any($event.target).value)"
          >
            <option value="auto">Automatic</option>
            <option value="ar">العربية</option>
            <option value="fr">Français</option>
            <option value="en">English</option>
          </select>
        </label>
        <label
          >Speed
          <select
            class="study-select"
            [value]="player.rate()"
            (change)="player.speed(+$any($event.target).value)"
          >
            @for (rate of rates; track rate.value) {
              <option [value]="rate.value" [selected]="rate.value === player.rate()">
                {{ rate.label }}
              </option>
            }
          </select>
        </label>
      </div>
      <p class="text-body-md">
        Neural playback sends this section to Azure Speech. Precise word highlighting is
        unavailable.
      </p>
      <div class="study-actions">
        @if (player.playing()) {
          <button type="button" class="btn skeuo-surface" (click)="player.pause()">Pause</button>
        } @else {
          <button
            type="button"
            class="btn skeuo-surface"
            [disabled]="player.loading()"
            (click)="player.play()"
          >
            {{ player.position() > 0 ? 'Resume' : 'Play' }}
          </button>
        }
        @if (player.duration() || player.position()) {
          <button
            type="button"
            class="btn btn--secondary"
            [disabled]="player.loading()"
            (click)="player.restart()"
          >
            Restart
          </button>
        }
        @if (player.duration()) {
          <button
            type="button"
            class="btn btn--secondary"
            (click)="player.seek(player.position() - 10)"
          >
            Back 10 s
          </button>
          <button
            type="button"
            class="btn btn--secondary"
            (click)="player.seek(player.position() + 10)"
          >
            Forward 10 s
          </button>
        }
      </div>
      @if (player.position() || player.duration()) {
        <span class="text-label-lg"
          >{{ time(player.position()) }} /
          {{ player.duration() ? time(player.duration()) : '–:–' }}</span
        >
      }
      @if (player.duration()) {
        <input
          type="range"
          min="0"
          step="0.1"
          [max]="player.duration()"
          [value]="player.position()"
          aria-label="Playback position"
          [attr.aria-valuetext]="time(player.position())"
          (input)="player.seek(+$any($event.target).value)"
        />
      }
      @if (player.loading()) {
        <p role="status">Preparing audio…</p>
      }
      @if (player.error()) {
        <p class="inline-error" role="alert">{{ player.error() }}</p>
      }
      @if (player.storageFailed()) {
        <p role="status">Playback position could not be saved.</p>
      }
      <app-read-aloud
        [key]="block()"
        [texts]="texts()"
        [lang]="deviceLanguage()"
        label="Listen with device voice"
      />
    </section>
  `,
})
export class SectionAudio {
  readonly block = input.required<string>();
  readonly lang = input.required<LessonLanguage>();
  readonly texts = input.required<string[]>();
  protected readonly player = inject(AudioPlayer);
  protected readonly rates = SPEECH_RATES;
  protected readonly deviceLanguage = computed(() => {
    const choice = this.player.language();
    return choice === 'auto' ? this.lang() : choice;
  });
  private readonly speech = inject(SpeechService);

  constructor() {
    effect(() => {
      const track = { key: this.block(), text: this.texts().join('\n\n'), language: this.lang() };
      untracked(() => this.player.open(track));
    });
    effect(() => {
      if (this.speech.speaking() && this.player.playing()) this.player.pause();
    });
  }

  protected time(seconds: number): string {
    return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  }
}
