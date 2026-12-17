import * as z from 'zod';
import glossaryJson from '../../assets/demo/glossary.json';

/**
 * Pre-written explanations of the demo lessons' key words (AR / FR / EN), so word bubbles
 * work in Demo mode without any network. Imported in the bundle and checked at start-up:
 * an invalid entry is dropped, never shown.
 */
// A word is English (water cycle, fractions) or Arabic (photosynthesis): exactly one language, its own,
// has no translation; the two others have one.
const help = z.object({ translation: z.string().trim().min(1).optional(), meaning: z.string().trim().min(1) });
const entrySchema = z
  .object({ ar: help, fr: help, en: help })
  .refine((e) => [e.ar, e.fr, e.en].filter((h) => !h.translation).length === 1);
export type GlossaryEntry = z.infer<typeof entrySchema>;

function load(data: Record<string, unknown>): Map<string, GlossaryEntry> {
  const map = new Map<string, GlossaryEntry>();
  for (const [word, entry] of Object.entries(data)) {
    const parsed = entrySchema.safeParse(entry);
    if (parsed.success) map.set(word.toLowerCase(), parsed.data);
  }
  return map;
}

export const DEMO_GLOSSARY: ReadonlyMap<string, GlossaryEntry> = load(glossaryJson as Record<string, unknown>);
