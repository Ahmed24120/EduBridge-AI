import { Component, inject } from '@angular/core';
import { THEMES, ThemeService } from '../core/theme.service';

/** Theme toggle group. Used in the nav and (step 12) in reading settings; both share ThemeService. */
@Component({
  selector: 'app-theme-switch',
  template: `
    <div role="group" aria-label="Theme" class="segmented">
      @for (option of themes; track option.value) {
        <button
          type="button"
          class="segmented__btn"
          [attr.aria-pressed]="themeService.theme() === option.value"
          (click)="themeService.setTheme(option.value)"
        >
          {{ option.label }}
        </button>
      }
    </div>
  `,
})
export class ThemeSwitch {
  protected readonly themeService = inject(ThemeService);
  protected readonly themes = THEMES;
}
