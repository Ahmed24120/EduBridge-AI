import { Injectable } from '@angular/core';
import { Cue, cuesSchema } from '../shared/speech-contract';

export interface AudioAsset {
  data: Blob;
  cues: Cue[];
}
interface Entry extends AudioAsset {
  key: string;
  at: number;
  checksum: string;
}
const MAX = 24 * 1024 * 1024;

export async function sha256(value: string | Blob): Promise<string> {
  const bytes =
    typeof value === 'string' ? new TextEncoder().encode(value) : await value.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
}

export async function validAudio(blob: Blob) {
  if (!(blob instanceof Blob) || blob.size < 45 || blob.size > MAX) return false;
  const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const text = String.fromCharCode(...header);
  if (blob.type === 'audio/wav') return text.startsWith('RIFF') && text.endsWith('WAVE');
  return (
    blob.type === 'audio/mpeg' &&
    (text.startsWith('ID3') || (header[0] === 255 && (header[1] & 224) === 224))
  );
}

function request<T>(operation: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error);
  });
}

/** Per browser profile. Never put recordings or transcripts in the shared Supabase cache. */
@Injectable({ providedIn: 'root' })
export class AudioCache {
  private database?: Promise<IDBDatabase>;
  private async store(mode: IDBTransactionMode) {
    if (!this.database) {
      const open = indexedDB.open('edubridge.speech.v1', 1);
      open.onupgradeneeded = () =>
        open.result.createObjectStore('audio', { keyPath: 'key' }).createIndex('age', 'at');
      this.database = request(open);
    }
    return (await this.database).transaction('audio', mode).objectStore('audio');
  }
  async get(key: string): Promise<AudioAsset | undefined> {
    try {
      const row: Entry = await request((await this.store('readonly')).get(key));
      if (!row) return;
      if (
        !cuesSchema.safeParse(row.cues).success ||
        !(await validAudio(row.data)) ||
        (await sha256(row.data)) !== row.checksum
      ) {
        await this.remove(key);
        return;
      }
      return { data: row.data, cues: row.cues };
    } catch {
      return;
    }
  }

  async put(key: string, asset: AudioAsset) {
    try {
      const row: Entry = { ...asset, key, at: Date.now(), checksum: await sha256(asset.data) };
      const store = await this.store('readwrite');
      const done = new Promise<boolean>((resolve) => {
        store.transaction.oncomplete = () => resolve(true);
        store.transaction.onabort = () => resolve(false);
      });
      store.put(row);
      let count = 0,
        bytes = 0;
      const cursor = store.index('age').openCursor(null, 'prev');
      cursor.onsuccess = () => {
        const item = cursor.result;
        if (!item) return;
        bytes += (item.value as Entry).data.size;
        if (++count > 16 || bytes > 2 * MAX) item.delete();
        item.continue();
      };
      return await done;
    } catch {
      return false;
    }
  }

  async remove(key?: string) {
    try {
      const store = await this.store('readwrite');
      await request(key ? store.delete(key) : store.clear());
      return true;
    } catch {
      return false;
    }
  }
}
