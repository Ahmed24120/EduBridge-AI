import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { AI_FETCH } from './ai-api';
import { ConnectivityService } from './connectivity.service';
import { CourseStore } from './course-store';
import { ImportQueue, TOO_MANY } from './import-queue';

describe('ImportQueue (v3: up to 9 files, two at a time)', () => {
  let fetchMock: Mock<typeof fetch>;
  let queue: ImportQueue;
  let courses: CourseStore;

  const pdf = (name: string, body = name) => new File([`%PDF-1.4 ${body}`], name, { type: 'application/pdf' });
  const extracted = (text: string) =>
    new Response(JSON.stringify({ extraction: { text, language: 'en', truncated: false } }), { status: 200 });
  const settle = async () => {
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r));
  };

  beforeEach(() => {
    localStorage.clear();
    fetchMock = vi.fn<typeof fetch>();
    TestBed.configureTestingModule({
      providers: [{ provide: AI_FETCH, useValue: ((input, init) => fetchMock(input, init)) as typeof fetch }],
    });
    queue = TestBed.inject(ImportQueue);
    courses = TestBed.inject(CourseStore);
  });

  it('keeps the first 9 files and names the others', () => {
    queue.add(Array.from({ length: 11 }, (_, i) => pdf(`f${i + 1}.pdf`)));
    expect(queue.items().length).toBe(9);
    expect(queue.leftOut()).toEqual(['f10.pdf', 'f11.pdf']);
    expect(TOO_MANY).toBe('You can add up to 9 files at a time. Add the other files after this batch.');
  });

  it('a wrong file is marked at once and never sent; an exam is guessed from its name', () => {
    queue.add([new File(['x'], 'notes.docx', { type: 'application/msword' }), pdf('Exam 2024.pdf')]);
    expect(queue.items()[0]).toMatchObject({ state: 'error', message: 'Choose a PDF, JPG or PNG file.' });
    expect(queue.items()[1]).toMatchObject({ state: 'waiting', type: 'exam' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads at most two files at the same time; each becomes a document of the course; the same file twice is ignored', async () => {
    let open = 0;
    let most = 0;
    fetchMock.mockImplementation(async (_url, init) => {
      open++;
      most = Math.max(most, open);
      await new Promise((r) => setTimeout(r, 5));
      open--;
      const name = atob(JSON.parse(init!.body as string).data);
      return extracted(`Text of ${name}, long enough to be a lesson about water.`);
    });
    queue.add([pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf'), pdf('copy-of-a.pdf', 'a.pdf')]);
    await queue.start();
    expect(most).toBe(2);
    expect(queue.items().map((i) => i.state)).toEqual(['ready', 'ready', 'ready', 'ready']);
    expect(queue.items()[3].message).toBe('Already in this course.');
    // Two files are read in parallel: the order in which they finish can change.
    expect(courses.current()!.documents.map((d) => d.name).sort()).toEqual(['a.pdf', 'b.pdf', 'c.pdf']);
    expect(queue.items()[0].docId).toBe(courses.current()!.documents.find((d) => d.name === 'a.pdf')!.id);
  });

  it('a file already in the course is not sent to the AI again', async () => {
    fetchMock.mockImplementation(async () => extracted('Text of the lesson about water.'));
    queue.add([pdf('a.pdf')]);
    await queue.start();
    queue.add([pdf('a (copy).pdf', 'a.pdf')]);
    await queue.start();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(queue.items()[1]).toMatchObject({ state: 'ready', message: 'Already in this course.', docId: queue.items()[0].docId });
  });

  it('one file that fails does not stop the others; Retry reads it again', async () => {
    fetchMock.mockImplementation(async (_url, init) => {
      const name = atob(JSON.parse(init!.body as string).data);
      return name.includes('bad') ? new Response('{}', { status: 500 }) : extracted(`Text of ${name}.`);
    });
    queue.add([pdf('good.pdf'), pdf('bad.pdf'), pdf('fine.pdf')]);
    await queue.start();
    expect(queue.items().map((i) => i.state)).toEqual(['ready', 'error', 'ready']);
    expect(queue.items()[1].message).not.toMatch(/500|error|exception/i);
    fetchMock.mockResolvedValue(extracted('Now it works.'));
    queue.retry(queue.items()[1].id);
    await settle();
    expect(queue.items()[1].state).toBe('ready');
  });

  it('the AI limit (429) stops calmly: nothing is lost, the files wait for « Continue »', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error: 'Too many requests.' }), { status: 429 }));
    queue.add([pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf')]);
    await queue.start();
    expect(queue.paused()).toBe("You've reached the limit for now. Try again in a few minutes. Demo lessons still work.");
    expect(queue.items().every((i) => i.state === 'waiting')).toBe(true);
    fetchMock.mockImplementation(async (_url, init) => extracted(`Back again: ${atob(JSON.parse(init!.body as string).data)}`));
    await queue.start();
    expect(queue.paused()).toBe('');
    expect(queue.readyCount()).toBe(3);
  });

  it('Cancel stops the reading and puts the files back in the list', async () => {
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) =>
          init!.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))),
        ),
    );
    queue.add([pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf')]);
    const run = queue.start();
    await settle();
    expect(queue.items().filter((i) => i.state === 'reading').length).toBe(2);
    queue.cancel();
    await run;
    expect(queue.items().every((i) => i.state === 'waiting' && !i.message)).toBe(true);
    expect(queue.running()).toBe(false);
  });

  it('offline mode: the batch pauses calmly with nothing lost, and continues by itself when the connection is back', async () => {
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    fetchMock.mockImplementation(async (_url, init) => extracted(`Text of ${atob(JSON.parse(init!.body as string).data)}, a lesson about water.`));
    queue.add([pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf')]);
    onLine.mockReturnValue(false);
    window.dispatchEvent(new Event('offline'));
    await queue.start();
    expect(queue.pausedOffline()).toBe(true);
    expect(queue.paused()).toBe("You're offline. Your files stay in this list and will continue when you're back online.");
    expect(queue.items().every((i) => i.state === 'waiting')).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled(); // no request without a connection

    onLine.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    // The check of our own site (real fetch in this test) may not answer: the state follows the browser here.
    TestBed.inject(ConnectivityService).reconnected.update((n) => n + 1);
    await settle();
    expect(queue.pausedOffline()).toBe(false);
    expect(queue.readyCount()).toBe(3);
    onLine.mockRestore();
  });
});
