import { describe, expect, it } from 'vitest';
import { FakeLlm, MemoryUsageStore } from '../_shared/fakes.ts';
import type { LlmOutcome } from '../_shared/llm.ts';
import { MAX_FILE_BYTES, MAX_SOURCE_CHARS } from '../_shared/models.ts';
import { base64Bytes, cutAt, handleExtractText, type ExtractTextDeps } from './handler.ts';

/** Tiny files whose first bytes are real signatures (the model is fake, so the rest does not matter). */
const PDF = btoa('%PDF-1.4\n1 0 obj << >> endobj\n%%EOF');
const PNG = btoa('\x89PNG\r\n\x1a\n0000IHDR');
const JPG = btoa('\xff\xd8\xff\xe0JFIF0000');

function deps(outcomes: LlmOutcome<unknown>[], store = new MemoryUsageStore()): ExtractTextDeps & {
  llm: FakeLlm;
  store: MemoryUsageStore;
} {
  return { llm: new FakeLlm(outcomes), store, limits: { perClientPerHour: 40, dailyCap: 200 }, salt: 's', allowedOrigins: ['*'] };
}

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('https://fn.test/extract-text', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.7', ...headers },
    body: JSON.stringify(body),
  });
}

const ENGLISH = {
  readable: true,
  sourceLanguage: 'en',
  text: '# The water cycle\r\n\r\n\r\n\r\nWater evaporates from the sea.   \nIt rises as vapour.\n\n## Clouds\n\nThe vapour cools and forms clouds.',
};

async function extraction(res: Response): Promise<{ text: string; language: string | null; truncated: boolean }> {
  expect(res.status).toBe(200);
  return ((await res.json()) as { extraction: { text: string; language: string | null; truncated: boolean } }).extraction;
}

describe('handleExtractText', () => {
  it('PDF: the file goes to the model as a document, the copy comes back cleaned, with its language', async () => {
    const d = deps([{ ok: true, value: ENGLISH }]);
    const e = await extraction(await handleExtractText(post({ mimeType: 'application/pdf', data: PDF }), d));
    expect(e).toEqual({
      text: '# The water cycle\n\nWater evaporates from the sea.\nIt rises as vapour.\n\n## Clouds\n\nThe vapour cools and forms clouds.',
      language: 'en',
      truncated: false,
    });
    expect(d.llm.requests[0].attachment).toEqual({ kind: 'document', mimeType: 'application/pdf', data: PDF });
    expect(d.llm.requests[0].user).toContain('PDF');
  });

  it('photo: sent as an image; Arabic letters decide the language even if the model says "other"', async () => {
    const d = deps([{ ok: true, value: { readable: true, sourceLanguage: 'other', text: 'دورة الماء في الطبيعة. يتبخر الماء من البحر.' } }]);
    const e = await extraction(await handleExtractText(post({ mimeType: 'image/jpeg', data: JPG }), d));
    expect(e.language).toBe('ar');
    expect(d.llm.requests[0].attachment?.kind).toBe('image');
    expect(d.llm.requests[0].user).toContain('photo');
  });

  it('nothing is stored: no cache read or write, the same file costs a new AI call', async () => {
    const store = new MemoryUsageStore();
    await handleExtractText(post({ mimeType: 'image/png', data: PNG }), deps([{ ok: true, value: ENGLISH }], store));
    const second = deps([{ ok: true, value: ENGLISH }], store);
    await extraction(await handleExtractText(post({ mimeType: 'image/png', data: PNG }), second));
    expect(store.cache.size).toBe(0);
    expect(second.llm.requests).toHaveLength(1);
    expect(store.calls).toHaveLength(2);
  });

  it('no readable text (blank page, only a picture): empty text, no language', async () => {
    const d = deps([{ ok: true, value: { readable: false, sourceLanguage: 'other', text: 'A photo of a tree.' } }]);
    expect(await extraction(await handleExtractText(post({ mimeType: 'image/png', data: PNG }), d))).toEqual({
      text: '',
      language: null,
      truncated: false,
    });
  });

  it('longer than 60 000 characters: cut at a paragraph break and marked as truncated', async () => {
    const paragraph = 'Water moves between the sea, the air and the land in a long cycle. '.repeat(10).trim();
    const long = Array.from({ length: 120 }, () => paragraph).join('\n\n');
    const d = deps([{ ok: true, value: { readable: true, sourceLanguage: 'en', text: long } }]);
    const e = await extraction(await handleExtractText(post({ mimeType: 'application/pdf', data: PDF }), d));
    expect(e.truncated).toBe(true);
    expect(e.text.length).toBeLessThanOrEqual(MAX_SOURCE_CHARS);
    expect(e.text.endsWith('cycle.')).toBe(true);
  });

  it('refuses a file whose content is not the type it claims (no AI call)', async () => {
    const d = deps([]);
    const res = await handleExtractText(post({ mimeType: 'application/pdf', data: PNG }), d);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { message: string } }).error.message).toContain('not a real PDF');
    expect(d.llm.requests).toHaveLength(0);
  });

  it('refuses other types and broken base64 with a simple message', async () => {
    for (const body of [{ mimeType: 'text/html', data: PDF }, { mimeType: 'image/png', data: 'not base64!!' }, {}]) {
      const res = await handleExtractText(post(body), deps([]));
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: { message: string } }).error.message).toBe('Choose a PDF, JPG or PNG file.');
    }
  });

  it('refuses a file over 10 MB, from its declared size or its real size (413, no AI call)', async () => {
    const d = deps([]);
    const big = await handleExtractText(post({ mimeType: 'image/png', data: PNG }, { 'content-length': String(20 * 1024 * 1024) }), d);
    expect(big.status).toBe(413);
    const data = 'iVBORw0KGgo' + 'A'.repeat(Math.ceil((MAX_FILE_BYTES * 4) / 3) + 8 - 11);
    const real = await handleExtractText(post({ mimeType: 'image/png', data }), d);
    expect(real.status).toBe(413);
    expect(((await real.json()) as { error: { message: string } }).error.message).toBe('This file is too big. The limit is 10 MB.');
    expect(d.llm.requests).toHaveLength(0);
  });

  it('AI unavailable: clear 502 message that suggests pasting the text', async () => {
    const res = await handleExtractText(post({ mimeType: 'application/pdf', data: PDF }), deps([{ ok: false, reason: 'unavailable', detail: 'down' }]));
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: { message: string } }).error.message).toContain('paste the text');
  });
});

describe('helpers', () => {
  it('base64Bytes gives the decoded size', () => {
    expect(base64Bytes(btoa('abcd'))).toBe(4);
    expect(base64Bytes(btoa('abcde'))).toBe(5);
    expect(base64Bytes(btoa('abcdef'))).toBe(6);
  });

  it('cutAt keeps short texts and cuts long ones at a break', () => {
    expect(cutAt('short', 10)).toEqual({ text: 'short', truncated: false });
    expect(cutAt('aaaaaaaaaa\n\nbbbb', 12)).toEqual({ text: 'aaaaaaaaaa', truncated: true });
    // No break near the limit: a clean cut, so the student keeps as much text as possible.
    expect(cutAt('aaaa\n\nbbbbbbbbbbbb', 12)).toEqual({ text: 'aaaa\n\nbbbbbb', truncated: true });
  });
});
