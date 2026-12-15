import { DOCUMENT, Injectable, inject } from '@angular/core';
import * as z from 'zod';
import { BarrierMap, barrierMapSchema, parseBarrierMap } from '../shared/models';

export const BARRIER_MAP_STORAGE_KEY = 'edubridge.barrier-map';
/** v2.1: the last lessons' maps, for Insights. */
export const INSIGHTS_STORAGE_KEY = 'edubridge.insights';
export const MAX_INSIGHT_LESSONS = 10;

export interface SavedMap extends BarrierMap {
  savedAt: number;
}

const savedMapSchema = barrierMapSchema.extend({ savedAt: z.number() });

/**
 * Keeps barrier maps in localStorage only (no account, no server): the last one (as before),
 * and the last 10 lessons for Insights. What is read back is validated again, because storage
 * can be edited or corrupted: invalid maps are dropped, never shown.
 */
@Injectable({ providedIn: 'root' })
export class BarrierMapStore {
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage ?? null;

  save(map: BarrierMap, now = Date.now()): boolean {
    try {
      this.storage?.setItem(BARRIER_MAP_STORAGE_KEY, JSON.stringify(map));
      // The same lesson again replaces its old map; the newest lesson comes first.
      const others = this.history().filter((m) => m.lessonId !== map.lessonId);
      const history = [{ ...map, savedAt: now }, ...others].slice(0, MAX_INSIGHT_LESSONS);
      this.storage?.setItem(INSIGHTS_STORAGE_KEY, JSON.stringify(history));
      return this.storage !== null;
    } catch {
      return false; // storage full or blocked: the map is still shown for this visit
    }
  }

  load(): BarrierMap | null {
    try {
      const raw = this.storage?.getItem(BARRIER_MAP_STORAGE_KEY);
      if (!raw) return null;
      const result = parseBarrierMap(JSON.parse(raw));
      return result.ok ? result.value : null;
    } catch {
      return null;
    }
  }

  /** The last lessons' maps, newest first. A map saved before v2.1 (no history yet) is included. */
  history(): SavedMap[] {
    let maps: SavedMap[] = [];
    try {
      const raw = this.storage?.getItem(INSIGHTS_STORAGE_KEY);
      const data: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(data)) {
        maps = data
          .map((item) => savedMapSchema.safeParse(item))
          .filter((r) => r.success)
          .map((r) => r.data);
      }
    } catch {
      maps = [];
    }
    const last = this.load();
    if (last && !maps.some((m) => m.lessonId === last.lessonId)) {
      maps = [...maps, { ...last, savedAt: 0 }];
    }
    return maps.slice(0, MAX_INSIGHT_LESSONS);
  }

  clear(): void {
    try {
      this.storage?.removeItem(BARRIER_MAP_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}
