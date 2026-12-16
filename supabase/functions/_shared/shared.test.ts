import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { ClaudeLlm, type ClaudeMessages } from './claude.ts';
import { clientHash, corsHeaders, intSetting, deploymentOrigins, serveAllowed } from './http.ts';
import { bankDraftSchema, lessonDraftSchema } from '../analyze-lesson/prompt.ts';
import { GeminiLlm, toGeminiSchema } from './gemini.ts';
import { SupabaseUsageStore } from './usage.ts';

describe('shared copies of front-end files', () => {
  for (const file of ['models.ts', 'language.ts', 'speech-contract.ts']) {
    it(`${file} is identical to src/app/shared/${file} (run: npm run functions:sync)`, () => {
      const front = readFileSync(new URL(`../../../src/app/shared/${file}`, import.meta.url), 'utf8');
      const copy = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
      expect(copy).toBe(front);
    });
  }
});

describe('http helpers', () => {
  const request = (headers: Record<string, string>) => new Request('https://x.test', { headers });

  it('allows any origin with "*", or only the listed ones', () => {
    expect(corsHeaders(request({ origin: 'https://a.test' }), ['*'])['Access-Control-Allow-Origin']).toBe('*');
    expect(corsHeaders(request({ origin: 'https://a.test' }), ['https://a.test'])['Access-Control-Allow-Origin']).toBe(
      'https://a.test',
    );
    expect(corsHeaders(request({ origin: 'https://evil.test' }), ['https://a.test'])['Access-Control-Allow-Origin']).toBeUndefined();
  });

  it('blocks untrusted origins before executing any endpoint, including a malicious preview', async () => {
    const origins=deploymentOrigins('*,https://edubridge-ai.pages.dev,https://mohameden.edubridge-ai.pages.dev');
    const handler=vi.fn(async()=>new Response('ok'));
    for (const origin of ['null','https://untrusted.edubridge-ai.pages.dev','https://edubridge-ai.pages.dev.evil.test']){
      expect((await serveAllowed(request({origin}),origins,handler)).status).toBe(403);
    }
    expect(handler).not.toHaveBeenCalled();
    expect(deploymentOrigins('*')).not.toContain('*');
    expect((await serveAllowed(request({origin:origins[1]}),origins,handler)).status).toBe(200);
  });

  it('hashes the caller without keeping the IP, and changes every day', async () => {
    const r = request({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' });
    const day1 = await clientHash(r, 'salt', new Date('2026-12-15T10:00:00Z'));
    const sameDay = await clientHash(r, 'salt', new Date('2026-12-15T23:00:00Z'));
    const day2 = await clientHash(r, 'salt', new Date('2026-12-16T10:00:00Z'));
    expect(day1).toMatch(/^[0-9a-f]{64}$/);
    expect(day1).not.toContain('203.0.113.7');
    expect(sameDay).toBe(day1);
    expect(day2).not.toBe(day1);
  });

  it('reads positive integer settings only', () => {
    expect(intSetting('25', 10)).toBe(25);
    expect(intSetting(undefined, 10)).toBe(10);
    expect(intSetting('-3', 10)).toBe(10);
    expect(intSetting('abc', 10)).toBe(10);
  });
});

describe('SupabaseUsageStore', () => {
  it('calls the rate-limit SQL function and returns its answer', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify('client-limit'), { status: 200 }));
    const store = new SupabaseUsageStore('https://p.supabase.co', 'sb_secret_x', fetchFn as typeof fetch);
    const result = await store.consume('hash', 'analyze-lesson', { perClientPerHour: 10, dailyCap: 200 });
    expect(result).toBe('client-limit');
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://p.supabase.co/rest/v1/rpc/try_consume_llm_call');
    const headers = init.headers as Record<string, string>;
    expect(headers['apikey']).toBe('sb_secret_x');
    expect(headers['Authorization']).toBeUndefined(); // new secret keys are not JWTs
    expect(JSON.parse(init.body as string)).toEqual({
      p_client_hash: 'hash',
      p_function: 'analyze-lesson',
      p_per_hour: 10,
      p_per_day: 200,
    });
  });

  it('sends a legacy JWT key as Bearer too, and throws on HTTP errors', async () => {
    const fetchFn = vi.fn(async () => new Response('nope', { status: 500 }));
    const store = new SupabaseUsageStore('https://p.supabase.co', 'eyJabc', fetchFn as typeof fetch);
    await expect(store.getCached('k')).rejects.toThrow('Cache read failed (500).');
    const headers = (fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer eyJabc');
  });

  it('reads a cached payload, or null when there is none', async () => {
    const hit = vi.fn(async () => new Response(JSON.stringify([{ payload: { a: 1 } }])));
    const miss = vi.fn(async () => new Response('[]'));
    expect(await new SupabaseUsageStore('u', 'k', hit as typeof fetch).getCached('x')).toEqual({ a: 1 });
    expect(await new SupabaseUsageStore('u', 'k', miss as typeof fetch).getCached('x')).toBeNull();
  });
});

describe('ClaudeLlm', () => {
  const request = { system: 's', user: 'u', schema: lessonDraftSchema, maxTokens: 100 };
  const stub = (result: unknown): ClaudeMessages =>
    ({ parse: vi.fn(async () => result) }) as unknown as ClaudeMessages;

  it('returns the parsed output', async () => {
    const value = { sourceLanguage: 'en', title: 'T', sections: [] };
    const outcome = await new ClaudeLlm(stub({ stop_reason: 'end_turn', parsed_output: value })).generate(request);
    expect(outcome).toEqual({ ok: true, value });
  });

  it('reports a refusal, a cut-off answer and a missing output', async () => {
    const refused = await new ClaudeLlm(
      stub({ stop_reason: 'refusal', stop_details: { category: 'cyber' }, parsed_output: null }),
    ).generate(request);
    const truncated = await new ClaudeLlm(stub({ stop_reason: 'max_tokens', parsed_output: null })).generate(request);
    const invalid = await new ClaudeLlm(stub({ stop_reason: 'end_turn', parsed_output: null })).generate(request);
    expect(refused).toMatchObject({ ok: false, reason: 'refused' });
    expect(truncated).toMatchObject({ ok: false, reason: 'truncated' });
    expect(invalid).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('sends the model, the fallback and the structured output format', async () => {
    const messages = stub({ stop_reason: 'end_turn', parsed_output: { sourceLanguage: 'en', title: 'T', sections: [] } });
    await new ClaudeLlm(messages).generate(request);
    const params = (messages.parse as unknown as { mock: { calls: [Record<string, unknown>][] } }).mock.calls[0][0];
    expect(params['model']).toBe('claude-opus-5-5');
    expect(params['fallbacks']).toBe('default');
    expect(params['betas']).toEqual(['server-side-fallback-2026-07-01']);
    expect((params['output_config'] as { format: { type: string } }).format.type).toBe('json_schema');
  });
});

describe('GeminiLlm', () => {
  const request = { system: 'sys', user: 'usr', schema: lessonDraftSchema, maxTokens: 123 };
  const draft = { sourceLanguage: 'en', title: 'T', sections: [] };
  const ok = (text: string) =>
    new Response(
      JSON.stringify({ status: 'completed', steps: [{ type: 'thought', signature: 'x' }, { type: 'model_output', content: [{ type: 'text', text }] }] }),
      { status: 200 },
    );
  const make = (responses: (Response | Error)[]) => {
    const fetchFn = vi.fn(async () => {
      const next = responses.shift();
      if (!next) throw new Error('no response left');
      if (next instanceof Error) throw next;
      return next;
    });
    const llm = new GeminiLlm({ apiKey: 'k', models: ['m1', 'm2'], fetchFn: fetchFn as typeof fetch, sleep: async () => {} });
    return { llm, fetchFn };
  };

  it('sends the documented request and reads the model_output text', async () => {
    const { llm, fetchFn } = make([ok(JSON.stringify(draft))]);
    expect(await llm.generate(request)).toEqual({ ok: true, value: draft });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    const headers = init.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe('k');
    expect(headers['Api-Revision']).toBe('2026-05-20');
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({
      model: 'm1',
      input: 'usr',
      system_instruction: 'sys',
      generation_config: { max_output_tokens: 123 },
      response_format: { type: 'text', mime_type: 'application/json' },
    });
    const text = JSON.stringify(body.response_format.schema);
    expect(text).not.toContain('$defs');
    expect(text).not.toContain('$ref');
    expect(text).not.toContain('additionalProperties');
  });

  it('keeps sizing checks local and strips provider error bodies for the adaptive bank', async () => {
    const schema = JSON.stringify(toGeminiSchema(bankDraftSchema));
    expect(schema).not.toMatch(/minLength|maxLength|minItems|maxItems|9007199254740991/);
    expect(schema).toContain('"sourceParagraph"');
    const { llm } = make([new Response('private diagnostic', { status: 400 })]);
    const result = await llm.generate({ ...request, schema: bankDraftSchema });
    expect(result).toMatchObject({ ok: false, detail: 'm1: HTTP 400' });
  });

  it('sends a file in the same turn: [text, { type, data, mime_type }]', async () => {
    const { llm, fetchFn } = make([ok(JSON.stringify(draft))]);
    const attachment = { kind: 'document' as const, mimeType: 'application/pdf' as const, data: 'JVBERi0x' };
    await llm.generate({ ...request, attachment });
    const body = JSON.parse((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.input).toEqual([
      { type: 'text', text: 'usr' },
      { type: 'document', data: 'JVBERi0x', mime_type: 'application/pdf' },
    ]);
  });

  it('tries the next model when one is busy (503) or unreachable', async () => {
    const { llm, fetchFn } = make([new Response('busy', { status: 503 }), ok(JSON.stringify(draft))]);
    expect(await llm.generate(request)).toEqual({ ok: true, value: draft });
    expect(JSON.parse((fetchFn.mock.calls[1] as unknown as [string, RequestInit])[1].body as string).model).toBe('m2');
    const second = make([new Error('network'), new Response('x', { status: 429 })]);
    expect(await second.llm.generate(request)).toMatchObject({ ok: false, reason: 'unavailable' });
  });

  it('does not try other models after a 400 or 403 (our request or key is wrong)', async () => {
    const { llm, fetchFn } = make([new Response('{"error":{"code":"invalid_request"}}', { status: 400 }), ok('{}')]);
    expect(await llm.generate(request)).toMatchObject({ ok: false, reason: 'unavailable' });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('reports cut-off, empty, non-JSON and wrong-shape answers', async () => {
    const cut = new Response(JSON.stringify({ status: 'incomplete', steps: [] }), { status: 200 });
    expect(await make([cut]).llm.generate(request)).toMatchObject({ reason: 'truncated' });
    const empty = new Response(JSON.stringify({ status: 'completed', steps: [{ type: 'thought' }] }), { status: 200 });
    expect(await make([empty]).llm.generate(request)).toMatchObject({ reason: 'refused' });
    expect(await make([ok('not json')]).llm.generate(request)).toMatchObject({ reason: 'invalid' });
    expect(await make([ok('{"title":1}')]).llm.generate(request)).toMatchObject({ reason: 'invalid' });
  });
});
