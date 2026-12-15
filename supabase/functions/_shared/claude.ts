import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type * as z from 'zod';
import type { LlmClient, LlmOutcome, LlmRequest } from './llm.ts';

/** Model used by every function (one provider, one model). */
export const CLAUDE_MODEL = 'claude-opus-5-5';

/** The part of the SDK client we use (lets tests pass a stub). */
export type ClaudeMessages = Pick<Anthropic['beta']['messages'], 'parse'>;

/**
 * LlmClient backed by Claude, with structured outputs: the API returns JSON that
 * matches the Zod schema, and the SDK parses it (`parsed_output`).
 * If a safety check declines, the API retries on a fallback model by itself
 * (`fallbacks: 'default'`).
 */
export class ClaudeLlm implements LlmClient {
  constructor(private readonly messages: ClaudeMessages) {}

  static fromApiKey(apiKey: string): ClaudeLlm {
    // Short timeout and one retry: the Edge Function must answer well before its own limit.
    const client = new Anthropic({ apiKey, timeout: 120_000, maxRetries: 1 });
    return new ClaudeLlm(client.beta.messages);
  }

  async generate<T>(request: LlmRequest<T>): Promise<LlmOutcome<T>> {
    try {
      const response = await this.messages.parse({
        model: CLAUDE_MODEL,
        max_tokens: request.maxTokens,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: {
          effort: 'medium',
          format: betaZodOutputFormat(request.schema as z.ZodType),
        },
        system: request.system,
        messages: [{ role: 'user', content: userContent(request) }],
      });
      if (response.stop_reason === 'refusal') {
        return { ok: false, reason: 'refused', detail: response.stop_details?.category ?? 'refusal' };
      }
      if (response.stop_reason === 'max_tokens') {
        return { ok: false, reason: 'truncated', detail: 'The answer was cut off.' };
      }
      if (response.parsed_output == null) {
        return { ok: false, reason: 'invalid', detail: 'The answer did not match the schema.' };
      }
      return { ok: true, value: response.parsed_output as T };
    } catch (error) {
      if (error instanceof Anthropic.APIError || error instanceof Anthropic.APIConnectionError) {
        return { ok: false, reason: 'unavailable', detail: `${error.name}: ${error.message}` };
      }
      // Invalid JSON or schema mismatch raised while parsing.
      return { ok: false, reason: 'invalid', detail: error instanceof Error ? error.message : String(error) };
    }
  }
}

/** The user turn: plain text, or the file (base64 image or PDF block) followed by the text. */
function userContent<T>(request: LlmRequest<T>) {
  const file = request.attachment;
  if (!file) return request.user;
  const block =
    file.mimeType === 'application/pdf'
      ? { type: 'document' as const, source: { type: 'base64' as const, media_type: file.mimeType, data: file.data } }
      : { type: 'image' as const, source: { type: 'base64' as const, media_type: file.mimeType, data: file.data } };
  return [block, { type: 'text' as const, text: request.user }];
}

/** Used when ANTHROPIC_API_KEY is not set: every call fails cleanly. */
export const MISSING_KEY_LLM: LlmClient = {
  generate: () => Promise.resolve({ ok: false, reason: 'unavailable', detail: 'ANTHROPIC_API_KEY is not set.' }),
};
