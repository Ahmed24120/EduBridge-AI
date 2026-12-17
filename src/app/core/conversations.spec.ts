import { TestBed } from '@angular/core/testing';
import { getDemoLesson } from '../demo/demo-lessons';
import { Conversations, MAX_CONVERSATIONS } from './conversations';

describe('Conversations (v3: bounded history, delayed writes)', () => {
  const lesson = getDemoLesson('water-cycle')!;
  const turn = (at: number) => ({
    message: 'Why?',
    reply: { answer: 'Because.', confidence: 'high' as const, basedOnCourse: false },
    language: 'en' as const,
    offline: false,
    at,
  });

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    TestBed.configureTestingModule({});
  });
  afterEach(() => vi.useRealTimers());

  it('keeps the 30 most recent conversations and writes once after a burst of changes', () => {
    const store = TestBed.inject(Conversations);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    for (let i = 0; i < MAX_CONVERSATIONS + 5; i++) {
      store.append(store.start({ lesson, sectionId: lesson.sections[0].id }), turn(i));
    }
    expect(store.all()).toHaveLength(MAX_CONVERSATIONS);
    expect(store.all()[0].turns[0].at).toBe(MAX_CONVERSATIONS + 4); // the newest first
    expect(setItem).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem('edubridge.conversations')!)).toHaveLength(MAX_CONVERSATIONS);
    setItem.mockRestore();
  });

  it('« Delete my data »: a waiting write is dropped, nothing comes back', () => {
    const store = TestBed.inject(Conversations);
    store.append(store.start({ lesson, sectionId: lesson.sections[0].id }), turn(1));
    store.discardPending();
    localStorage.clear();
    vi.advanceTimersByTime(1000);
    expect(localStorage.getItem('edubridge.conversations')).toBeNull();
  });

  it('when the service is destroyed, what is waiting is written at once', () => {
    const store = TestBed.inject(Conversations);
    store.append(store.start({ lesson, sectionId: lesson.sections[0].id }), turn(1));
    expect(localStorage.getItem('edubridge.conversations')).toBeNull(); // still waiting
    TestBed.resetTestingModule(); // destroys the root injector, like the end of a test
    const saved = JSON.parse(localStorage.getItem('edubridge.conversations')!);
    expect(saved).toHaveLength(1);
    expect(saved[0].turns[0].at).toBe(1);
  });

  it('after destruction, no late write brings the key back once storage is cleared', () => {
    const store = TestBed.inject(Conversations);
    store.append(store.start({ lesson, sectionId: lesson.sections[0].id }), turn(1));
    TestBed.resetTestingModule();
    localStorage.clear(); // e.g. the next test, or « Delete my data »
    vi.advanceTimersByTime(1000);
    globalThis.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem('edubridge.conversations')).toBeNull();
  });

  it('removes exactly the pagehide listener it added', () => {
    const add = vi.spyOn(globalThis, 'addEventListener');
    const remove = vi.spyOn(globalThis, 'removeEventListener');
    TestBed.inject(Conversations);
    const added = add.mock.calls.find(([type]) => type === 'pagehide')?.[1];
    expect(added).toBeTypeOf('function');
    TestBed.resetTestingModule();
    expect(remove).toHaveBeenCalledWith('pagehide', added);
    add.mockRestore();
    remove.mockRestore();
  });
});
