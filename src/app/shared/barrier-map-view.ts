import { Component, computed, input } from '@angular/core';
import { BarrierBadge } from './barrier-badge';
import { Icon } from './icon/icon';
import { dirOf } from './language';
import { textLang } from './language-ui';
import { BarrierMap } from './models';

/** The barrier map as a list (not a chart): readable by screen readers, one item per section. */
@Component({
  selector: 'app-barrier-map-view',
  imports: [BarrierBadge, Icon],
  template: `
    <p class="text-body-lg">{{ summary() }}</p>
    <ol class="map-list">
      @for (entry of map().entries; track entry.sectionId) {
        <li class="map-item">
          <h3 class="text-title-md" [attr.lang]="langOf(entry.sectionTitle)" [attr.dir]="dirOf(langOf(entry.sectionTitle))">
            {{ entry.sectionTitle }}
          </h3>
          <div class="map-item__row">
            @if (entry.barriers.length) {
              <ul class="map-item__barriers" aria-label="Barriers found">
                @for (barrier of entry.barriers; track barrier) {
                  <li><app-barrier-badge [type]="barrier" /></li>
                }
              </ul>
            } @else {
              <span class="no-barrier text-label-lg"><app-icon name="check" /> No barrier</span>
            }
            @switch (entry.status) {
              @case ('no-barrier') {
                <p class="status status--ok text-label-lg"><app-icon name="check-circle" /> Understood first time</p>
              }
              @case ('cleared') {
                <p class="status status--ok text-label-lg"><app-icon name="check-circle" /> Cleared</p>
              }
              @case ('still-hard') {
                <p class="status text-label-lg"><app-icon name="replay" /> Still hard</p>
              }
            }
          </div>
        </li>
      }
    </ol>
    <p class="text-body-md text-muted">This map is saved only on this device.</p>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .map-list {
      display: grid;
      gap: var(--space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .map-item {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding: var(--space-3);
      border: var(--card-border);
      border-radius: var(--radius-md);
      background: var(--surface-reading);
    }

    .map-item__row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2) var(--space-4);
    }

    .map-item__barriers {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .no-barrier,
    .status {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }

    .status {
      margin: 0;
    }

    .status--ok {
      color: var(--success);
    }
  `,
})
export class BarrierMapView {
  /** The map keeps no language: each title's own letters tell it. */
  protected langOf(text: string) {
    return textLang(text);
  }
  protected readonly dirOf = dirOf;

  readonly map = input.required<BarrierMap>();

  protected readonly summary = computed(() => {
    const entries = this.map().entries;
    const understood = entries.filter((e) => e.status !== 'still-hard').length;
    const cleared = entries.filter((e) => e.status === 'cleared').length;
    const stillHard = entries.length - understood;
    const parts = [`You understood ${understood} of ${entries.length} bites.`];
    if (cleared) parts.push(`${cleared} ${cleared === 1 ? 'barrier was' : 'barriers were'} cleared along the way.`);
    if (stillHard) parts.push(`${stillHard} ${stillHard === 1 ? 'bite is' : 'bites are'} still hard.`);
    return parts.join(' ');
  });
}
