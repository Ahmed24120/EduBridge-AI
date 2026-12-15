import { IconName } from './icon/icons';
import { BarrierType } from './models';

/** UI text and icon of each barrier type (DESIGN.md §2 and §5). Colour is never the only signal. */
export interface BarrierInfo {
  type: BarrierType;
  /** Badge label. */
  label: string;
  icon: IconName;
  /** Reason chip shown after "I didn't get this". */
  reason: string;
  /** Honest, non-diagnostic sentence shown above an adaptation. */
  hypothesis: string;
  /** CSS suffix of the barrier colour tokens (--barrier-<suffix>-bg / -fg / -border). */
  token: 'vocabulary' | 'language' | 'prerequisite' | 'density';
}

export const BARRIERS: Record<BarrierType, BarrierInfo> = {
  VOCABULARY: {
    type: 'VOCABULARY',
    label: 'Hard words',
    icon: 'menu-book',
    reason: 'Hard words',
    hypothesis: "It looks like the hard part might be the vocabulary. Let's try it another way.",
    token: 'vocabulary',
  },
  LANGUAGE: {
    type: 'LANGUAGE',
    label: 'Language',
    icon: 'language',
    reason: 'Language',
    hypothesis: "It looks like the language itself might be getting in the way. Let's read it side by side with a translation.",
    token: 'language',
  },
  MISSING_PREREQUISITE: {
    type: 'MISSING_PREREQUISITE',
    label: 'Missing step',
    icon: 'extension',
    reason: "I'm missing something",
    hypothesis: "It looks like an earlier idea might be missing. Let's take a quick step back first.",
    token: 'prerequisite',
  },
  DENSITY: {
    type: 'DENSITY',
    label: 'Too dense',
    icon: 'segment',
    reason: 'Too much at once',
    hypothesis: "It looks like there might be too much at once. Let's go one small step at a time.",
    token: 'density',
  },
};
