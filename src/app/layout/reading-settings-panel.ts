import { DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject } from '@angular/core';
import { READING_LIMITS, ReadingSettingsService } from '../core/reading-settings.service';
import { Icon } from '../shared/icon/icon';
import { ThemeSwitch } from './theme-switch';

/** Reading settings dialog (CDK Dialog: focus trap, Escape, aria-modal, focus restored on close). */
@Component({
  selector: 'app-reading-settings-panel',
  imports: [Icon, ThemeSwitch],
  templateUrl: './reading-settings-panel.html',
  styleUrl: './reading-settings-panel.scss',
})
export class ReadingSettingsPanel {
  private readonly dialogRef = inject(DialogRef);
  protected readonly reading = inject(ReadingSettingsService);
  protected readonly limits = READING_LIMITS;

  protected readonly size = computed(() => this.reading.settings().size);
  protected readonly leading = computed(() => this.reading.settings().leading);

  protected onSize(event: Event): void {
    this.reading.setSize(Number((event.target as HTMLInputElement).value));
  }

  protected onLeading(event: Event): void {
    this.reading.setLeading(Number((event.target as HTMLInputElement).value));
  }

  protected close(): void {
    this.dialogRef.close();
  }
}
