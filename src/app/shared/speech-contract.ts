import * as z from 'zod';

const language = z.enum(['ar', 'fr', 'en']);
/** edge and piper need the speech server (tts/); gemini needs only the Gemini key of the functions. */
export const providerId = z.enum(['gemini', 'edge', 'piper']);
/** Gemini answers with WAV (about 3.6 MB per 1,000 characters): one request reads one bite at most. */
export const GEMINI_MAX_CHARS = 4000;
export const voiceId = z.string().regex(/^[a-zA-Z0-9_-]{2,100}$/);
const segment = z.strictObject({
  text: z.string().trim().min(1).max(1600),
  language,
  voice: voiceId,
});
export const speechRequest = z
  .strictObject({
    provider: providerId,
    rate: z.int().min(70).max(140),
    gain: z.int().min(-50).max(0),
    pitch: z.int().min(-30).max(30),
    segments: z.array(segment).min(1).max(120),
  })
  .refine((r) => r.provider === 'edge' || !r.pitch)
  .refine(
    (r) =>
      r.segments.reduce((n, s) => n + s.text.length, 0) <= (r.provider === 'gemini' ? GEMINI_MAX_CHARS : 8000),
  )
  .refine((r) => r.segments.filter((s, i) => s.voice !== r.segments[i - 1]?.voice).length <= 12);

export const catalogSchema = z
  .object({
    id: providerId,
    version: z.string().min(1).max(100),
    online: z.boolean(),
    pitch: z.boolean(),
    rate: z.boolean(),
    gain: z.boolean(),
    format: z.enum(['mp3', 'wav']),
    timing: z.enum(['measured-sentence', 'sentence-if-matched']),
    voices: z
      .array(
        z.object({
          id: voiceId,
          language,
          version: z.string().min(1).max(100),
          gender: z.enum(['Male', 'Female', 'Unknown']).optional(),
        }),
      )
      .max(500),
  })
  .refine((c) => c.online === (c.id !== 'piper') && c.format === (c.id === 'edge' ? 'mp3' : 'wav'));

export const cuesSchema = z
  .array(z.tuple([z.int().min(0).max(119), z.int().min(0), z.int().positive()]))
  .max(120)
  .refine((rows) =>
    rows.every(
      ([index, start, end], i) =>
        end > start && (!i || (rows[i - 1][0] < index && rows[i - 1][2] <= start)),
    ),
  );
export type SpeechRequest = z.infer<typeof speechRequest>;
export type Catalog = z.infer<typeof catalogSchema>;
export type ProviderId = Catalog['id'];
export type Cue = z.infer<typeof cuesSchema>[number];
