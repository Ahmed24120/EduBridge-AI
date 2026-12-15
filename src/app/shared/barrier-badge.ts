import { Component, computed, input } from '@angular/core';
import { BARRIERS } from './barriers';
import { Icon } from './icon/icon';
import { BarrierType } from './models';

/** Barrier badge: colour + icon + label (colour is never the only signal). */
@Component({
  selector: 'app-barrier-badge',
  imports: [Icon],
  template: `
    <span class="badge text-label-lg" [attr.data-barrier]="info().type" [style]="colors()">
      <app-icon [name]="info().icon" />
      {{ info().label }}
    </span>
  `,
  styles: `
    .badge {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 36px;
      padding: var(--space-1) 12px;
      border-radius: var(--radius-pill);
      background: var(--badge-bg);
      color: var(--badge-fg);
      border: 2px solid var(--badge-border);
    }
  `,
})
export class BarrierBadge {
  readonly type = input.required<BarrierType>();

  protected readonly info = computed(() => BARRIERS[this.type()]);
  protected readonly colors = computed(() => {
    const t = this.info().token;
    return {
      '--badge-bg': `var(--barrier-${t}-bg)`,
      '--badge-fg': `var(--barrier-${t}-fg)`,
      '--badge-border': `var(--barrier-${t}-border)`,
    };
  });
}
