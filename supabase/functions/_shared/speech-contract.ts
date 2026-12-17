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
  /** Gemini only: the pause after this sentence (end of a paragraph = long). */
  pause: z.enum(['short', 'long']).optional(),
});
export const speechRequest = z
  .strictObject({
    provider: providerId,
    rate: z.int().min(70).max(140),
    gain: z.int().min(-50).max(0),
    pitch: z.int().min(-30).max(30),
    segments: z.array(segment).min(1).max(120),
    /** Gemini only: false reads with no style at all (to compare); missing or true = gentle teacher style. */
    expressive: z.boolean().optional(),
  })
  .refine((r) => r.provider === 'edge' || !r.pitch)
  .refine((r) => r.provider === 'gemini' || (r.expressive === undefined && r.segments.every((s) => !s.pause)))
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
          /** Google's one-word description of the voice (Gemini). */
          style: z.string().max(30).optional(),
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

/**
 * Gemini prebuilt voices offered to students: names and descriptors from Google's speech-generation page
 * (checked 2026-12-16). The page gives no gender, so none is written here.
 */
export const GEMINI_VOICES = [
  { id: 'Achernar', style: 'Soft' },
  { id: 'Vindemiatrix', style: 'Gentle' },
  { id: 'Sulafat', style: 'Warm' },
  { id: 'Despina', style: 'Smooth' },
] as const;
/** Every prebuilt name the function accepts, so an older saved choice (such as Kore) keeps working. */
export const GEMINI_ALL_VOICES: readonly string[] = [
  'Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Leda', 'Orus', 'Aoede', 'Callirrhoe', 'Autonoe',
  'Enceladus', 'Iapetus', 'Umbriel', 'Algieba', 'Despina', 'Erinome', 'Algenib', 'Rasalgethi',
  'Laomedeia', 'Achernar', 'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima', 'Achird', 'Zubenelgenubi',
  'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat',
];
export const GEMINI_TTS_VERSION = 'gemini-3.8-flash-tts';
/** The same catalog on both sides: the app does not need to download it (no request, no quota). */
export const GEMINI_CATALOG: Catalog = {
  id: 'gemini',
  version: GEMINI_TTS_VERSION,
  online: true,
  pitch: false,
  rate: true,
  gain: false,
  format: 'wav',
  timing: 'sentence-if-matched',
  voices: (['en', 'fr', 'ar'] as const).flatMap((language) =>
    GEMINI_VOICES.map((v) => ({ id: v.id, language, version: GEMINI_TTS_VERSION, style: v.style })),
  ),
};

/**
 * THE place to change how Gemini reads (app and `narrate` share this file: run `npm run functions:sync`
 * after a change, then deploy `narrate`). Voice per language: a name from GEMINI_VOICES. Style: a few words,
 * never read aloud (Google's docs advise short styles). "slow" is used at the Slower speed, "fast" at Faster.
 */
export const GEMINI_READING = {
  voice: { en: 'Achernar', fr: 'Achernar', ar: 'Achernar' },
  style: {
    slow: 'calm, clear, speaking slowly',
    normal: 'calm, clear, unhurried',
    fast: 'calm, clear, a bit faster',
  },
} as const;
