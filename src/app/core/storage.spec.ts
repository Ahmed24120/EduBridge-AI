import { TestBed } from '@angular/core/testing';
import { BarrierMap } from '../shared/models';
import { BARRIER_MAP_STORAGE_KEY, BarrierMapStore, INSIGHTS_STORAGE_KEY, MAX_INSIGHT_LESSONS } from './barrier-map.store';
import { DEFAULT_READING, READING_STORAGE_KEY, ReadingSettingsService } from './reading-settings.service';

const map: BarrierMap = {
  lessonId: 'water-cycle',
  lessonTitle: 'The water cycle',
  entries: [
    { sectionId: 'evaporation', sectionTitle: 'Evaporation', barriers: [], status: 'no-barrier' },
    { sectionId: 'condensation', sectionTitle: 'Condensation', barriers: ['VOCABULARY'], status: 'cleared' },
  ],
};

describe('BarrierMapStore (localStorage)', () => {
  beforeEach(() => localStorage.clear());

  it('saves and loads the last map', () => {
    const store = TestBed.inject(BarrierMapStore);
    expect(store.load()).toBeNull();
    expect(store.save(map)).toBe(true);
    expect(store.load()).toEqual(map);
  });

  it('returns null for corrupted JSON or data that fails the schema', () => {
    const store = TestBed.inject(BarrierMapStore);
    localStorage.setItem(BARRIER_MAP_STORAGE_KEY, '{not json');
    expect(store.load()).toBeNull();
    localStorage.setItem(BARRIER_MAP_STORAGE_KEY, JSON.stringify({ ...map, entries: [{ sectionId: 'x' }] }));
    expect(store.load()).toBeNull();
  });

  it('keeps the last lessons for Insights: newest first, same lesson replaced, at most 10', () => {
    const store = TestBed.inject(BarrierMapStore);
    store.save(map, 1);
    store.save({ ...map, lessonId: 'fractions', lessonTitle: 'Fractions' }, 2);
    store.save({ ...map, entries: [] }, 3); // the water cycle again
    expect(store.history().map((m) => [m.lessonId, m.entries.length, m.savedAt])).toEqual([
      ['water-cycle', 0, 3],
      ['fractions', 2, 2],
    ]);
    for (let i = 0; i < MAX_INSIGHT_LESSONS + 3; i++) store.save({ ...map, lessonId: `l${i}` }, 10 + i);
    expect(store.history()).toHaveLength(MAX_INSIGHT_LESSONS);
    expect(store.history()[0].lessonId).toBe(`l${MAX_INSIGHT_LESSONS + 2}`);
  });

  it('a map saved before v2.1 (no history yet) still shows in Insights; broken history entries are dropped', () => {
    localStorage.setItem(BARRIER_MAP_STORAGE_KEY, JSON.stringify(map));
    const store = TestBed.inject(BarrierMapStore);
    expect(store.history().map((m) => m.lessonId)).toEqual(['water-cycle']);
    localStorage.setItem(INSIGHTS_STORAGE_KEY, JSON.stringify([{ lessonId: 'x' }, 42, { ...map, lessonId: 'ok', savedAt: 5 }]));
    expect(store.history().map((m) => m.lessonId)).toEqual(['ok', 'water-cycle']);
    localStorage.setItem(INSIGHTS_STORAGE_KEY, '{not json');
    expect(store.history().map((m) => m.lessonId)).toEqual(['water-cycle']);
  });

  it('clears the map', () => {
    const store = TestBed.inject(BarrierMapStore);
    store.save(map);
    store.clear();
    expect(store.load()).toBeNull();
  });

  it('does not throw when storage is blocked', () => {
    const store = TestBed.inject(BarrierMapStore);
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });
    expect(store.save(map)).toBe(false);
    spy.mockRestore();
  });
});

describe('ReadingSettingsService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('style');
  });

  it('starts with defaults and applies them as CSS variables', () => {
    const settings = TestBed.inject(ReadingSettingsService);
    expect(settings.settings()).toEqual(DEFAULT_READING);
    expect(document.documentElement.style.getPropertyValue('--reading-size')).toBe('20px');
    expect(document.documentElement.style.getPropertyValue('--reading-leading')).toBe('1.6');
  });

  it('updates, clamps to the allowed range, and saves', () => {
    const settings = TestBed.inject(ReadingSettingsService);
    settings.setSize(40);
    settings.setLeading(1.8);
    expect(settings.settings()).toEqual({ size: 26, leading: 1.8 });
    expect(document.documentElement.style.getPropertyValue('--reading-size')).toBe('26px');
    expect(JSON.parse(localStorage.getItem(READING_STORAGE_KEY)!)).toEqual({ size: 26, leading: 1.8 });
    settings.setLeading(0.5);
    expect(settings.settings().leading).toBe(1.5);
  });

  it('restores saved settings and ignores invalid ones', () => {
    localStorage.setItem(READING_STORAGE_KEY, JSON.stringify({ size: 24, leading: 2 }));
    expect(TestBed.inject(ReadingSettingsService).settings()).toEqual({ size: 24, leading: 2 });

    TestBed.resetTestingModule();
    localStorage.setItem(READING_STORAGE_KEY, '{"size":"huge"}');
    expect(TestBed.inject(ReadingSettingsService).settings()).toEqual(DEFAULT_READING);
  });

  it('reset goes back to the defaults', () => {
    const settings = TestBed.inject(ReadingSettingsService);
    settings.setSize(25);
    settings.reset();
    expect(settings.settings()).toEqual(DEFAULT_READING);
  });
});
