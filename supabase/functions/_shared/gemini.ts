import * as z from 'zod';
import type { LlmClient, LlmOutcome, LlmRequest } from './llm.ts';

/**
 * LlmClient backed by Google Gemini (free tier available), plain REST, no SDK.
 * Endpoint and fields were checked with a real call (December 2026):
 *   POST /v1beta/interactions  { model, input, system_instruction,
 *     generation_config: { max_output_tokens }, response_format: { type, mime_type, schema } }
 *   -> { status, steps: [ { type: 'thought' }, { type: 'model_output', content: [ { text } ] } ] }
 * The free tier is often busy (503), so several models are tried in order.
 */
export const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
export const GEMINI_API_REVISION = '2026-05-20';
/** Tried in this order; the first one that answers wins. Override with the GEMINI_MODELS secret. */
export const DEFAULT_GEMINI_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'] as const;

type FetchFn = typeof fetch;

export interface GeminiOptions {
  apiKey: string;
  models?: readonly string[];
  fetchFn?: FetchFn;
  /** Time allowed for one HTTP call. */
  callTimeoutMs?: number;
  /** Stop trying more models after this long in total. */
  totalBudgetMs?: number;
  /** Waits between two models (replaced in tests). */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/** Zod schema -> the JSON Schema subset Gemini accepts (inline, no $defs, no extras). */
export function toGeminiSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { reused: 'inline', target: 'draft-2020-12' }) as Record<string, unknown>;
  const clean = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(clean);
    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(node)) {
        // Keep the full validation in Zod. The constrained decoder accepts a smaller
        // schema and can reject a large nested question bank before generating any text.
        if (['$schema', 'additionalProperties', 'minLength', 'maxLength', 'minItems', 'maxItems', 'pattern'].includes(key)) continue;
        if (key === 'maximum' && value === Number.MAX_SAFE_INTEGER) continue;
        out[key] = clean(value);
      }
      return out;
    }
    return node;
  };
  return clean(json) as Record<string, unknown>;
}

interface Interaction {
  status?: string;
  steps?: { type?: string; content?: { type?: string; text?: string }[] }[];
}

/** Joins the text of the model_output steps (thought steps are ignored). */
export function readOutputText(interaction: Interaction): string {
  return (interaction.steps ?? [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content ?? [])
    .map((part) => part.text ?? '')
    .join('')
    .trim();
}

export class GeminiLlm implements LlmClient {
  private readonly models: readonly string[];
  private readonly fetchFn: FetchFn;
  private readonly callTimeoutMs: number;
  private readonly totalBudgetMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;

  constructor(private readonly options: GeminiOptions) {
    this.models = options.models?.length ? options.models : DEFAULT_GEMINI_MODELS;
    this.fetchFn = options.fetchFn ?? fetch;
    this.callTimeoutMs = options.callTimeoutMs ?? 60_000;
    this.totalBudgetMs = options.totalBudgetMs ?? 100_000;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.now = options.now ?? Date.now;
  }

  async generate<T>(request: LlmRequest<T>): Promise<LlmOutcome<T>> {
    const started = this.now();
    let lastDetail = 'No model answered.';
    for (const [index, model] of this.models.entries()) {
      if (index > 0) {
        if (this.now() - started > this.totalBudgetMs) break;
        await this.sleep(2_000);
      }
      const result = await this.callModel(model, request);
      if (result.kind === 'done') return result.outcome;
      lastDetail = result.detail; // busy / network error: try the next model
    }
    return { ok: false, reason: 'unavailable', detail: lastDetail };
  }

  private async callModel<T>(
    model: string,
    request: LlmRequest<T>,
  ): Promise<{ kind: 'done'; outcome: LlmOutcome<T> } | { kind: 'retry'; detail: string }> {
    let response: Response;
    try {
      response = await this.fetchFn(GEMINI_ENDPOINT, {
        method: 'POST',
        headers: {
          'x-goog-api-key': this.options.apiKey,
          'Api-Revision': GEMINI_API_REVISION,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          // A file goes in the same turn: [text, { type: image|document, data, mime_type }] (checked in the docs, Dec 2026).
          input: request.attachment
            ? [
                { type: 'text', text: request.user },
                { type: request.attachment.kind, data: request.attachment.data, mime_type: request.attachment.mimeType },
              ]
            : request.user,
          system_instruction: request.system,
          generation_config: { max_output_tokens: request.maxTokens },
          response_format: { type: 'text', mime_type: 'application/json', schema: toGeminiSchema(request.schema as z.ZodType) },
        }),
        signal: AbortSignal.timeout(this.callTimeoutMs),
      });
    } catch (error) {
      return { kind: 'retry', detail: `${model}: ${error instanceof Error ? error.message : String(error)}` };
    }

    if (response.status === 429 || response.status >= 500) {
      return { kind: 'retry', detail: `${model}: HTTP ${response.status}` };
    }
    if (!response.ok) {
      // 400/401/403/404: our request or key is wrong, other models will fail the same way.
      // Do not retain provider error bodies, which can echo parts of the request.
      await response.body?.cancel().catch(() => undefined);
      return {
        kind: 'done',
        outcome: { ok: false, reason: 'unavailable', detail: `${model}: HTTP ${response.status}` },
      };
    }

    let interaction: Interaction;
    try {
      interaction = (await response.json()) as Interaction;
    } catch {
      return { kind: 'done', outcome: { ok: false, reason: 'invalid', detail: `${model}: the answer was not JSON.` } };
    }
    if (interaction.status === 'incomplete') {
      return { kind: 'done', outcome: { ok: false, reason: 'truncated', detail: `${model}: the answer was cut off.` } };
    }
    const text = readOutputText(interaction);
    if (!text) {
      // Blocked or empty (the exact "blocked" field is not documented): treat as a refusal.
      return { kind: 'done', outcome: { ok: false, reason: 'refused', detail: `${model}: no output (status ${interaction.status ?? 'unknown'}).` } };
    }
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return { kind: 'done', outcome: { ok: false, reason: 'invalid', detail: `${model}: the output was not valid JSON.` } };
    }
    const parsed = request.schema.safeParse(data);
    return {
      kind: 'done',
      outcome: parsed.success
        ? { ok: true, value: parsed.data }
        : { ok: false, reason: 'invalid', detail: `${model}: ${z.prettifyError(parsed.error)}` },
    };
  }
}
