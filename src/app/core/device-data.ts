import { Injectable, InjectionToken, inject } from '@angular/core';
import { AudioPlaybackService } from './audio-player';
import { CourseStore } from './course-store';
import { Conversations } from './conversations';

/** Every key EduBridge writes starts with this prefix (lessons, words, mistakes, chats, audio positions, settings). */
export const STORAGE_PREFIX = 'edubridge.';
/** Set for one reload, so Settings can say that the deletion worked. Holds no student data. */
export const DELETED_FLAG = 'edubridge.deleted';

/** Reloads the app after a deletion, so no screen keeps an old copy in memory. Replaced in tests. */
export const RELOAD = new InjectionToken<() => void>('Reload the app', {
  providedIn: 'root',
  factory: () => () => location.reload(),
});

/** "Delete my data on this device": there is no account and no server copy, so this is everything. */
@Injectable({ providedIn: 'root' })
export class DeviceData {
  private readonly player = inject(AudioPlaybackService);
  private readonly reload = inject(RELOAD);
  private readonly courses = inject(CourseStore);
  private readonly conversations = inject(Conversations);

  /** Removes all saved data from this browser, then reloads. Resolves false if a part could not be removed. */
  async deleteAll(): Promise<boolean> {
    // Stops any reading, then removes playback positions and the recordings in IndexedDB.
    this.conversations.discardPending();
    let complete = await this.player.clear();
    // The documents of the courses (IndexedDB).
    complete = (await this.courses.clear()) && complete;
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(STORAGE_PREFIX)) localStorage.removeItem(key);
      }
    } catch {
      complete = false;
    }
    if (!complete) return false;
    try {
      sessionStorage.setItem(DELETED_FLAG, '1');
    } catch {
      /* The message after the reload is optional. */
    }
    this.reload();
    return true;
  }

  /** True once, right after a deletion and its reload. */
  takeDeletedNotice(): boolean {
    try {
      const deleted = sessionStorage.getItem(DELETED_FLAG) === '1';
      sessionStorage.removeItem(DELETED_FLAG);
      return deleted;
    } catch {
      return false;
    }
  }
}
