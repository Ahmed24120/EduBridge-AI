import { Dialog } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../shared/icon/icon';
import { ReadingSettingsPanel } from './reading-settings-panel';
import { ThemeSwitch } from './theme-switch';

@Component({
  selector: 'app-site-header',
  imports: [RouterLink, ThemeSwitch, Icon],
  templateUrl: './site-header.html',
  styleUrl: './site-header.scss',
})
export class SiteHeader {
  private readonly dialog = inject(Dialog);

  protected openSettings(): void {
    this.dialog.open(ReadingSettingsPanel, {
      ariaLabelledBy: 'settings-title',
      ariaModal: true,
      autoFocus: 'first-heading',
      restoreFocus: true,
      backdropClass: 'settings-backdrop',
    });
  }
}
