import type { LangId } from '../lib/types';
import type { LanguageConfig } from './types';
import { japanese } from './ja';

/** Registry of supported languages. Add a new language by adding its config here (see README). */
export const LANGUAGES: LanguageConfig[] = [japanese];

export function getLanguage(id: LangId): LanguageConfig {
  return LANGUAGES.find((l) => l.id === id) ?? japanese;
}
