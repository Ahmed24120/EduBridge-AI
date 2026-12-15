import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BarrierMapStore } from '../../core/barrier-map.store';
import { BarrierMapView } from '../../shared/barrier-map-view';

/** /map: the last barrier map saved on this device. */
@Component({
  selector: 'app-map-page',
  imports: [BarrierMapView, RouterLink],
  template: `
    <div class="page">
      <header class="page-header">
        <h1 id="map-page-title" class="text-headline-lg" tabindex="-1">Your barrier map</h1>
        @if (map; as m) {
          <p class="text-title-md map-page__lesson">{{ m.lessonTitle }}</p>
        }
      </header>

      <section class="card map-page__card" aria-labelledby="map-page-title">
        @if (map; as m) {
          <app-barrier-map-view [map]="m" />
        } @else {
          <div class="empty-state">
            <p class="text-body-lg">There is no barrier map on this device yet. Finish a lesson to see one.</p>
            <a routerLink="/" class="btn skeuo-amber">Start a lesson</a>
          </div>
        }
      </section>

      @if (map) {
        <div class="action-bar">
          <a routerLink="/" class="btn skeuo-amber">Back to Learn</a>
        </div>
      }
    </div>
  `,
  styles: `
    .map-page__lesson {
      color: var(--on-surface);
    }
  `,
})
export class MapPage {
  protected readonly map = inject(BarrierMapStore).load();
}
