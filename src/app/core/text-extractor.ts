import { Injectable, inject } from '@angular/core';
import { Extraction, extractionSchema, IMPORT_MIME_TYPES, ImportMimeType, MAX_FILE_BYTES } from '../shared/models';
import { AiApi, AiError } from './ai-api';
import { clearWordLanguage } from '../shared/language';

/** A long PDF can take a while to read (the function itself stops before 150 s). */
const EXTRACT_TIMEOUT_MS = 150_000;

export const WRONG_TYPE = 'Choose a PDF, JPG or PNG file.';
export const TOO_BIG = 'This file is too big. The limit is 10 MB.';
export const NO_TEXT = "We couldn't find any lesson text in this file. Try a clearer photo, or paste the text.";

/** The file type, or null when we cannot read this kind of file. */
export function importType(file: File): ImportMimeType | null {
  const type = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
  return (IMPORT_MIME_TYPES as readonly string[]).includes(type) ? (type as ImportMimeType) : null;
}

/** Checks a file before anything is sent: a message for the student, or null when it is fine. */
export function fileProblem(file: File): string | null {
  if (!importType(file) || file.size === 0) return WRONG_TYPE;
  // Checked here first: above about 11 MB the server never answers at all (PROGRESS.md, known problems).
  if (file.size > MAX_FILE_BYTES) return TOO_BIG;
  return null;
}

/** The file as base64, without the "data:...;base64," prefix. */
function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result ?? '');
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(file);
  });
}

/**
 * PDF or photo → lesson text, with the extract-text Edge Function (nothing is stored there).
 * Every failure is an AiError with a message for the student.
 */
@Injectable({ providedIn: 'root' })
export class TextExtractor {
  private readonly api = inject(AiApi);

  async extract(file: File, cancel?: AbortSignal): Promise<Extraction> {
    const problem = fileProblem(file);
    if (problem) throw new AiError('refused', problem);

    let data: string;
    try {
      data = await readBase64(file);
    } catch {
      throw new AiError('refused', "We couldn't open this file. Choose it again, or try another file.");
    }

    const extraction = await this.api.post(
      'extract-text',
      { mimeType: importType(file), data },
      (body) => {
        const result = extractionSchema.safeParse((body as { extraction?: unknown } | null)?.extraction);
        return result.success ? result.data : null;
      },
      EXTRACT_TIMEOUT_MS,
      cancel,
    );
    if (!extraction.text.trim()) throw new AiError('refused', NO_TEXT);
    // The AI sometimes reports English for a French page (seen with a photo of notes): clear words win.
    const words = extraction.language === 'ar' ? null : clearWordLanguage(extraction.text);
    return words ? { ...extraction, language: words } : extraction;
  }
}
