import { Component, computed, input } from '@angular/core';
import { DIRECTIONAL_ICONS, ICONS, IconName } from './icons';

/**
 * Decorative inline SVG icon. Always paired with visible text, so it is hidden from screen readers.
 * Size follows the font size (1em) unless `size` is set.
 */
@Component({
  selector: 'app-icon',
  template: `
    <svg
      viewBox="0 -960 960 960"
      aria-hidden="true"
      focusable="false"
      [class.icon-directional]="directional()"
      [style.width]="size()"
      [style.height]="size()"
    >
      <path fill="currentColor" [attr.d]="path()" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }

    svg {
      display: block;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input('1.25em');

  protected readonly path = computed(() => ICONS[this.name()]);
  protected readonly directional = computed(() => DIRECTIONAL_ICONS.includes(this.name()));
}
