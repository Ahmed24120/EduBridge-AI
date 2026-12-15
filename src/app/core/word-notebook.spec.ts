import { TestBed } from '@angular/core/testing';
import {
  DAY_MS,
  MAX_SAVED_WORDS,
  NewWord,
  WORD_NOTEBOOK_STORAGE_KEY,
  WordNotebook,
  isDue,
  reviewStatus,
  reviewed,
  savedWordSchema,
} from './word-notebook';

const NOW = Date.UTC(2026, 11, 15, 12);
const evaporation: NewWord = {
  text: 'Evaporation',
  textLanguage: 'en',
  helpLanguage: 'ar',
  translation: 'التبخر',
  meaning: 'تحوّل الماء من سائل إلى غاز.',
  lessonTitle: 'The water cycle',
};

describe('WordNotebook', () => {
  beforeEach(() => localStorage.clear());
  const make = () => TestBed.inject(WordNotebook);

  it('saves a word with its translation and meaning, on this device only', () => {
    const notebook = make();
    notebook.add(evaporation, NOW);
    expect(notebook.words()).toHaveLength(1);
    expect(notebook.words()[0]).toMatchObject({ text: 'Evaporation', translation: 'التبخر', streak: 0, addedAt: NOW, dueAt: NOW });
    const stored = JSON.parse(localStorage.getItem(WORD_NOTEBOOK_STORAGE_KEY)!);
    expect(stored).toHaveLength(1);
    expect(savedWordSchema.safeParse(stored[0]).success).toBe(true);
  });

  it('the same word again (any case) is one entry: it refreshes the text but keeps the review', () => {
    const notebook = make();
    notebook.add(evaporation, NOW);
    notebook.answer(notebook.words()[0].id, true, NOW);
    notebook.add({ ...evaporation, text: 'evaporation', translation: 'تبخّر' }, NOW + 1000);
    expect(notebook.words()).toHaveLength(1);
    expect(notebook.words()[0].translation).toBe('تبخّر');
    expect(notebook.words()[0].streak).toBe(1);
  });

  it('the same word with another help language is another entry', () => {
    const notebook = make();
    notebook.add(evaporation, NOW);
    notebook.add({ ...evaporation, helpLanguage: 'fr', translation: 'évaporation' }, NOW);
    expect(notebook.count()).toBe(2);
  });

  it('is restored from localStorage, and invalid entries are dropped', () => {
    const good = { ...evaporation, id: 'evaporation|en|ar', addedAt: NOW, dueAt: NOW, streak: 0 };
    localStorage.setItem(WORD_NOTEBOOK_STORAGE_KEY, JSON.stringify([good, { text: 'broken' }, 42, { ...good, id: 'x', textLanguage: 'de' }]));
    expect(make().words().map((w) => w.text)).toEqual(['Evaporation']);
  });

  it('survives broken storage', () => {
    localStorage.setItem(WORD_NOTEBOOK_STORAGE_KEY, '{not json');
    expect(make().words()).toEqual([]);
    localStorage.setItem(WORD_NOTEBOOK_STORAGE_KEY, '{"a":1}');
    TestBed.resetTestingModule();
    expect(make().words()).toEqual([]);
  });

  it('lists newest first, removes a word, and keeps only the newest ones when full', () => {
    const notebook = make();
    notebook.add({ ...evaporation, text: 'first' }, NOW);
    notebook.add({ ...evaporation, text: 'second' }, NOW + 1);
    expect(notebook.words().map((w) => w.text)).toEqual(['second', 'first']);
    notebook.remove(notebook.words()[0].id);
    expect(notebook.words().map((w) => w.text)).toEqual(['first']);

    for (let i = 0; i < MAX_SAVED_WORDS + 5; i++) notebook.add({ ...evaporation, text: `word${i}` }, NOW + 10 + i);
    expect(notebook.count()).toBe(MAX_SAVED_WORDS);
    expect(notebook.words()[0].text).toBe(`word${MAX_SAVED_WORDS + 4}`);
  });

  it('a new word is due at once; due words come longest-waiting first', () => {
    const notebook = make();
    notebook.add({ ...evaporation, text: 'b' }, NOW + 5);
    notebook.add({ ...evaporation, text: 'a' }, NOW);
    expect(notebook.due(NOW + 5).map((w) => w.text)).toEqual(['a', 'b']);
    expect(notebook.dueCount(NOW - 1)).toBe(0);
  });
});

describe('simple spaced review (1, 3, 7 days)', () => {
  const word = { ...evaporation, id: 'e', addedAt: NOW, dueAt: NOW, streak: 0 };

  it('"Yes": next review after 1, then 3, then 7 days, and it stays at 7', () => {
    const first = reviewed(word, true, NOW);
    expect(first.streak).toBe(1);
    expect((first.dueAt - NOW) / DAY_MS).toBe(1);
    const second = reviewed(first, true, NOW);
    expect((second.dueAt - NOW) / DAY_MS).toBe(3);
    const third = reviewed(second, true, NOW);
    expect((third.dueAt - NOW) / DAY_MS).toBe(7);
    expect((reviewed(third, true, NOW).dueAt - NOW) / DAY_MS).toBe(7);
  });

  it('"Not yet": starts again, to see tomorrow', () => {
    const later = reviewed({ ...word, streak: 3 }, false, NOW);
    expect(later.streak).toBe(0);
    expect((later.dueAt - NOW) / DAY_MS).toBe(1);
  });

  it('says when a word is due, in plain words', () => {
    expect(isDue(word, NOW)).toBe(true);
    expect(reviewStatus(word, NOW)).toBe('Ready to review');
    expect(reviewStatus({ ...word, dueAt: NOW + DAY_MS }, NOW)).toBe('Next review in 1 day');
    expect(reviewStatus({ ...word, dueAt: NOW + 3 * DAY_MS - 1000 }, NOW)).toBe('Next review in 3 days');
  });
});
