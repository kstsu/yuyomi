/**
 * NOTE: planned scaffolding, intentionally kept although nothing imports it yet.
 * It is the extension point for an optional AI tutor (e.g. Claude) in a later version.
 * v1 ships only the offline NoopAiService; nothing leaves the machine.
 */
export interface AiService {
  readonly available: boolean;
  /** Explain a grammar point or sentence in plain English. */
  explain(text: string, context?: string): Promise<string>;
  /** Give feedback on a pronunciation attempt. */
  pronunciationFeedback(target: string, heard: string): Promise<string>;
  /** Generate extra example sentences for a word. */
  examples(word: string, reading: string, count: number): Promise<{ ja: string; en: string }[]>;
}

export class NoopAiService implements AiService {
  readonly available = false;
  async explain(): Promise<string> { return 'AI explanations are not enabled in this version.'; }
  async pronunciationFeedback(): Promise<string> { return ''; }
  async examples(): Promise<{ ja: string; en: string }[]> { return []; }
}

export const ai: AiService = new NoopAiService();
