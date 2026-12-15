import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BarrierMapStore } from '../../core/barrier-map.store';
import { BarrierMapView } from '../../shared/barrier-map-view';

/** /map: the last barrier map saved on this device. */
@Component({
  selector: 'app-map-page',
  imports: [BarrierMapView, RouterLink],
  template: `
    <section class="reading-surface map-page" aria-labelledby="map-page-title">
      <h1 id="map-page-title" class="text-headline-lg" tabindex="-1">Your barrier map</h1>
      @if (map; as m) {
        <p class="text-title-md">{{ m.lessonTitle }}</p>
        <app-barrier-map-view [map]="m" />
      } @else {
        <p class="text-body-lg">There is no barrier map on this device yet. Finish a lesson to see one.</p>
      }
      <a routerLink="/start" class="btn skeuo-amber map-page__action">Start a lesson</a>
    </section>
  `,
  styles: `
    .map-page {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      max-width: 820px;
      margin-inline: auto;
      padding: var(--space-4);

      @media (min-width: 768px) {
        padding: var(--space-5);
      }

      h1:focus {
        outline: none;
      }
    }

    .map-page__action {
      align-self: flex-start;
    }
  `,
})
export class MapPage {
  protected readonly map = inject(BarrierMapStore).load();
}
