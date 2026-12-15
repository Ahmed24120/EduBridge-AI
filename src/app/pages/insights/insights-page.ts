import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BarrierMapStore, SavedMap } from '../../core/barrier-map.store';
import { BarrierBadge } from '../../shared/barrier-badge';
import { BarrierMapView } from '../../shared/barrier-map-view';
import { BARRIERS } from '../../shared/barriers';
import { textLangDir } from '../../shared/language-ui';
import { BarrierMapEntry } from '../../shared/models';

interface InsightRow {
  key: string;
  entry: BarrierMapEntry;
  lessonTitle: string;
}

/**
 * /insights (v2.1, replaces /map): what was hard and what the student got past, over the last
 * lessons on this device. Plain lists, no score, no percentage, no diagnosis.
 */
@Component({
  selector: 'app-insights-page',
  imports: [RouterLink, BarrierBadge, BarrierMapView],
  templateUrl: './insights-page.html',
  styleUrl: './insights-page.scss',
})
export class InsightsPage {
  private readonly maps: SavedMap[] = inject(BarrierMapStore).history();

  protected readonly langDir = textLangDir;
  protected readonly last = this.maps[0] ?? null;
  protected readonly hasHistory = this.maps.length > 0;

  private rows(filter: (e: BarrierMapEntry) => boolean): InsightRow[] {
    return this.maps.flatMap((map) =>
      map.entries
        .filter(filter)
        .map((entry) => ({ key: `${map.lessonId}/${entry.sectionId}`, entry, lessonTitle: map.lessonTitle })),
    );
  }

  protected readonly hard = computed(() => this.rows((e) => e.status === 'still-hard'));
  protected readonly cleared = computed(() => this.rows((e) => e.status === 'cleared'));
  protected readonly questions = computed(() => this.rows((e) => e.status === 'still-hard' && !!e.question));

  /** The way of showing the bite that helped (the last barrier tried). */
  protected helped(entry: BarrierMapEntry): string {
    const last = entry.barriers.at(-1);
    return last ? BARRIERS[last].label : '';
  }
}
