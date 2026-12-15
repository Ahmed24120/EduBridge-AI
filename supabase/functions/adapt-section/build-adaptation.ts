import { translationProblem } from '../_shared/language.ts';
import { adaptationSchema, type Adaptation, type BarrierType, type LessonLanguage, type ParseResult } from '../_shared/models.ts';
import { translationTargets, type DraftFor } from './prompt.ts';
import * as z from 'zod';

const clean = (items: readonly string[]) => items.map((s) => s.trim()).filter((s) => s.length > 0);

function validate(data: unknown): ParseResult<Adaptation> {
  const result = adaptationSchema.safeParse(data);
  return result.success ? { ok: true, value: result.data } : { ok: false, error: z.prettifyError(result.error) };
}

/** Turns the model's draft into an Adaptation and checks it with the shared schema. */
export function draftToAdaptation(
  barrier: BarrierType,
  draft: unknown,
  language: LessonLanguage,
  original: readonly string[],
): ParseResult<Adaptation> {
  switch (barrier) {
    case 'VOCABULARY': {
      const d = draft as DraftFor<'VOCABULARY'>;
      const seen = new Set<string>();
      const glossary = d.glossary
        .map((g) => ({ term: g.term.trim(), definition: g.definition.trim() }))
        .filter((g) => g.term && g.definition && !seen.has(g.term.toLowerCase()) && seen.add(g.term.toLowerCase()))
        .slice(0, 8);
      return validate({ type: 'VOCABULARY', paragraphs: clean(d.paragraphs), glossary });
    }
    case 'LANGUAGE': {
      const d = draft as DraftFor<'LANGUAGE'>;
      const targets = translationTargets(language);
      const translations = targets
        .map((lang) => d.translations.find((t) => t.lang === lang))
        .filter((t) => t !== undefined)
        .map((t) => ({ lang: t.lang, paragraphs: clean(t.paragraphs) }));
      if (translations.length !== targets.length) {
        return { ok: false, error: `Give one translation into each of these languages: ${targets.join(' and ')}.` };
      }
      // A "translation" that is the original text, or in the wrong letters, is refused (bug seen on 2026-12-15).
      for (const t of translations) {
        const problem = translationProblem(original, language, t);
        if (problem) return { ok: false, error: problem };
      }
      return validate({ type: 'LANGUAGE', translations });
    }
    case 'MISSING_PREREQUISITE': {
      const d = draft as DraftFor<'MISSING_PREREQUISITE'>;
      return validate({
        type: 'MISSING_PREREQUISITE',
        concept: d.concept.trim(),
        explanation: d.explanation.trim(),
        example: d.example.trim(),
      });
    }
    case 'DENSITY': {
      const d = draft as DraftFor<'DENSITY'>;
      // Remove numbering the model may add anyway ("1. ", "2) ").
      const steps = clean(d.steps.map((s) => s.replace(/^\s*\d+[.)]\s*/, ''))).slice(0, 8);
      return validate({ type: 'DENSITY', steps });
    }
  }
}
