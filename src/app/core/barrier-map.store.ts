import { DOCUMENT, Injectable, inject } from '@angular/core';
import { BarrierMap, parseBarrierMap } from '../shared/models';

export const BARRIER_MAP_STORAGE_KEY = 'edubridge.barrier-map';

/**
 * Keeps the last barrier map in localStorage only (no account, no server).
 * What is read back is validated again, because storage can be edited or corrupted.
 */
@Injectable({ providedIn: 'root' })
export class BarrierMapStore {
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage ?? null;

  save(map: BarrierMap): boolean {
    try {
      this.storage?.setItem(BARRIER_MAP_STORAGE_KEY, JSON.stringify(map));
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

  clear(): void {
    try {
      this.storage?.removeItem(BARRIER_MAP_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}
