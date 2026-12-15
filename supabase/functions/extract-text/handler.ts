import * as z from 'zod';
import { guardedGenerate, generateWithRetry, readJsonBody, type GuardDeps } from '../_shared/guarded.ts';
import { corsHeaders, errorResponse } from '../_shared/http.ts';
import { realLanguage } from '../_shared/language.ts';
import type { LlmAttachment, LlmClient } from '../_shared/llm.ts';
import {
  extractionSchema,
  IMPORT_MIME_TYPES,
  MAX_FILE_BYTES,
  MAX_SOURCE_CHARS,
  type Extraction,
  type ImportMimeType,
  type ParseResult,
} from '../_shared/models.ts';
import { extractSystemPrompt, extractUserMessage, extractionDraftSchema, type ExtractionDraft } from './prompt.ts';

export const FUNCTION_NAME = 'extract-text';
/** About 60 000 characters of text, in any of the 3 languages. */
const MAX_OUTPUT_TOKENS = 32_000;
/** Base64 makes a file 4/3 bigger; a little room for the JSON around it. */
const MAX_BODY_CHARS = Math.ceil((MAX_FILE_BYTES * 4) / 3) + 4_096;

export interface ExtractTextDeps extends GuardDeps {
  llm: LlmClient;
  allowedOrigins: readonly string[];
}

/** First bytes of each file type, in base64: the real content decides, not the name the browser gave. */
const SIGNATURES: Record<ImportMimeType, string> = {
  'application/pdf': 'JVBERi', // %PDF
  'image/png': 'iVBORw0KGgo', // \x89PNG\r\n\x1a\n
  'image/jpeg': '/9j/', // FF D8 FF
};

const requestSchema = z.object({
  mimeType: z.enum(IMPORT_MIME_TYPES),
  /** The file, base64 without line breaks. */
  data: z.string().min(8).regex(/^[A-Za-z0-9+/]+={0,2}$/),
});

/** Size of the file once decoded, without decoding it. */
export function base64Bytes(data: string): number {
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  return Math.floor((data.length * 3) / 4) - padding;
}

/** Cuts a text longer than `max` at the last paragraph (or line) break before the limit. */
export function cutAt(text: string, max: number): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  const head = text.slice(0, max);
  const paragraph = head.lastIndexOf('\n\n');
  const line = head.lastIndexOf('\n');
  const end = paragraph > max * 0.8 ? paragraph : line > max * 0.8 ? line : max;
  return { text: head.slice(0, end).trimEnd(), truncated: true };
}

/** Cleans the model's copy: same line breaks everywhere, at most one blank line, 60 000 characters. */
export function draftToExtraction(draft: ExtractionDraft): ParseResult<Extraction> {
  const cleaned = draft.readable
    ? draft.text
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : '';
  const { text, truncated } = cutAt(cleaned, MAX_SOURCE_CHARS);
  const hint = draft.sourceLanguage === 'other' ? null : draft.sourceLanguage;
  const result = extractionSchema.safeParse({ text, language: text ? realLanguage(text, hint) : null, truncated });
  return result.success ? { ok: true, value: result.data } : { ok: false, error: z.prettifyError(result.error) };
}

/**
 * POST { mimeType: application/pdf | image/jpeg | image/png, data: base64 (10 MB max) }
 *   → 200 { extraction: { text, language, truncated } }
 * The file is only passed to the model: it is not written anywhere, and the result is not cached.
 */
export async function handleExtractText(request: Request, deps: ExtractTextDeps): Promise<Response> {
  const cors = corsHeaders(request, deps.allowedOrigins);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') {
    return errorResponse(405, { code: 'method_not_allowed', message: 'Use POST.' }, cors);
  }

  const tooBig = errorResponse(413, { code: 'too_large', message: 'This file is too big. The limit is 10 MB.' }, cors);
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BODY_CHARS) return tooBig;

  const parsed = requestSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return errorResponse(400, { code: 'bad_request', message: 'Choose a PDF, JPG or PNG file.' }, cors);
  }
  const { mimeType, data } = parsed.data;
  if (base64Bytes(data) > MAX_FILE_BYTES) return tooBig;
  if (!data.startsWith(SIGNATURES[mimeType])) {
    return errorResponse(400, { code: 'bad_request', message: 'This file is not a real PDF, JPG or PNG. Choose another file.' }, cors);
  }

  const attachment: LlmAttachment = {
    kind: mimeType === 'application/pdf' ? 'document' : 'image',
    mimeType,
    data,
  };

  return guardedGenerate<Extraction>(request, deps, cors, {
    functionName: FUNCTION_NAME,
    cacheKey: null, // nothing from the student's file is kept (PROJECT.md §7.2)
    readCache: () => null,
    generate: () =>
      generateWithRetry<ExtractionDraft, Extraction>({
        llm: deps.llm,
        system: extractSystemPrompt,
        schema: extractionDraftSchema,
        maxTokens: MAX_OUTPUT_TOKENS,
        attachment,
        user: (problem) => extractUserMessage(mimeType, problem),
        build: draftToExtraction,
        log: deps.log,
      }),
    toBody: (extraction) => ({ extraction }),
    messages: {
      failed: "We couldn't read this file right now. Please try again, or paste the text.",
      refused: "We couldn't read this file. Try another file, or paste the text.",
      rateLimited: 'You have sent many requests in a short time. Please wait a while.',
    },
  });
}
