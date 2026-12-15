import type * as z from 'zod';

/**
 * The ONE interface between our functions and a language model (PROJECT.md §6).
 * The handlers only know this interface: the provider lives in claude.ts,
 * and tests use a fake. Every answer is checked against a Zod schema.
 */
export interface LlmRequest<T> {
  system: string;
  user: string;
  /** Shape the model must return. The answer is validated against it. */
  schema: z.ZodType<T>;
  maxTokens: number;
}

export type LlmFailure = 'refused' | 'truncated' | 'invalid' | 'unavailable';

export type LlmOutcome<T> = { ok: true; value: T } | { ok: false; reason: LlmFailure; detail: string };

export interface LlmClient {
  generate<T>(request: LlmRequest<T>): Promise<LlmOutcome<T>>;
}
