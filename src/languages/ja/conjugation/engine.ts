import type { Vocab } from '../../../lib/types';
import type { ConjugationEngine, Conjugated, DrillWord, Exclusion, FormDef } from '../../../features/conjugation/types';
import {
  EXTRA_VERBS, GODAN_IRU_ERU, I_ADJECTIVES, ICHIDAN_IRU_ERU, II_ADJECTIVES, KEIGO, NA_ADJECTIVES, NON_VOLITIONAL, SKIPPED_VERBS, WRITTEN_FIXES,
} from './lists';

/**
 * Japanese conjugation: verb classes (ichidan, godan by ending, する, 来る, the 行く exception and ある) and
 * adjective classes (い, いい, な), built from the vocabulary list. Every form is computed on both the written
 * form and the reading, so 書く gives 書いて and かいて.
 */

export type JaVerbClass = 'ichidan' | 'godan' | 'suru' | 'kuru';
export type JaAdjClass = 'i' | 'ii' | 'na';

export type JaEntry =
  | { kind: 'verb'; cls: JaVerbClass; w: string; r: string; volitional: boolean }
  | { kind: 'adjective'; cls: JaAdjClass; w: string; r: string };

export const JA_FORMS: readonly FormDef[] = [
  { id: 'masu', label: 'ます form', hint: 'Polite present: I do, I will do', step: 1, kinds: ['verb'] },
  { id: 'nai', label: 'ない form', hint: 'Plain negative: I do not', step: 1, kinds: ['verb'] },
  { id: 'ta', label: 'た form', hint: 'Plain past: I did', step: 1, kinds: ['verb'] },
  { id: 'te', label: 'て form', hint: 'Joins actions, and asks with ください', step: 1, kinds: ['verb'] },
  { id: 'nakatta', label: 'なかった form', hint: 'Plain past negative: I did not', step: 2, kinds: ['verb'] },
  { id: 'mashou', label: 'ましょう form', hint: "Polite invitation: let's", step: 2, kinds: ['verb'] },
  { id: 'adj-nai', label: 'Negative', hint: 'It is not', step: 2, kinds: ['adjective'] },
  { id: 'adj-ta', label: 'Past', hint: 'It was', step: 2, kinds: ['adjective'] },
  { id: 'potential', label: 'Potential form', hint: 'I can', step: 3, kinds: ['verb'] },
  { id: 'volitional', label: 'Volitional form', hint: "Plain let's, I think I will", step: 3, kinds: ['verb'] },
  { id: 'adj-nakatta', label: 'Past negative', hint: 'It was not', step: 3, kinds: ['adjective'] },
  { id: 'adj-te', label: 'て form', hint: 'Joins two descriptions: it is … and …', step: 3, kinds: ['adjective'] },
];

type VerbForm = 'masu' | 'nai' | 'ta' | 'te' | 'nakatta' | 'mashou' | 'potential' | 'volitional';
type AdjForm = 'adj-nai' | 'adj-ta' | 'adj-nakatta' | 'adj-te';
const VERB_FORMS: readonly VerbForm[] = ['masu', 'nai', 'ta', 'te', 'nakatta', 'mashou', 'potential', 'volitional'];
const ADJ_FORMS: readonly AdjForm[] = ['adj-nai', 'adj-ta', 'adj-nakatta', 'adj-te'];
/** Forms that need someone acting on purpose: left out for verbs like 降る (it rains) or 分かる. */
const VOLITIONAL_ONLY: ReadonlySet<VerbForm> = new Set(['mashou', 'potential', 'volitional']);

/** Godan endings: the い, あ, え and お rows of the last kana, and the て/た endings. */
const GODAN: Readonly<Record<string, { i: string; a: string; e: string; o: string; te: string; ta: string }>> = {
  う: { i: 'い', a: 'わ', e: 'え', o: 'お', te: 'って', ta: 'った' },
  く: { i: 'き', a: 'か', e: 'け', o: 'こ', te: 'いて', ta: 'いた' },
  ぐ: { i: 'ぎ', a: 'が', e: 'げ', o: 'ご', te: 'いで', ta: 'いだ' },
  す: { i: 'し', a: 'さ', e: 'せ', o: 'そ', te: 'して', ta: 'した' },
  つ: { i: 'ち', a: 'た', e: 'て', o: 'と', te: 'って', ta: 'った' },
  ぬ: { i: 'に', a: 'な', e: 'ね', o: 'の', te: 'んで', ta: 'んだ' },
  ぶ: { i: 'び', a: 'ば', e: 'べ', o: 'ぼ', te: 'んで', ta: 'んだ' },
  む: { i: 'み', a: 'ま', e: 'め', o: 'も', te: 'んで', ta: 'んだ' },
  る: { i: 'り', a: 'ら', e: 'れ', o: 'ろ', te: 'って', ta: 'った' },
};
const I_ROW = 'いきしちにひみりぎじぢびぴ';
const E_ROW = 'えけせてねへめれげぜでべぺ';

const ICHIDAN_SUFFIX: Readonly<Record<VerbForm, string>> = {
  masu: 'ます', nai: 'ない', ta: 'た', te: 'て', nakatta: 'なかった', mashou: 'ましょう', potential: 'られる', volitional: 'よう',
};
const SURU_SUFFIX: Readonly<Record<VerbForm, string>> = {
  masu: 'します', nai: 'しない', ta: 'した', te: 'して', nakatta: 'しなかった', mashou: 'しましょう', potential: 'できる', volitional: 'しよう',
};
const KURU_READING: Readonly<Record<VerbForm, string>> = {
  masu: 'きます', nai: 'こない', ta: 'きた', te: 'きて', nakatta: 'こなかった', mashou: 'きましょう', potential: 'こられる', volitional: 'こよう',
};
/** What is added to the godan stem for each form (te/ta replace the ending instead). */
const GODAN_ROW: Readonly<Record<Exclude<VerbForm, 'te' | 'ta'>, { row: 'i' | 'a' | 'e' | 'o'; add: string }>> = {
  masu: { row: 'i', add: 'ます' }, nai: { row: 'a', add: 'ない' }, nakatta: { row: 'a', add: 'なかった' },
  mashou: { row: 'i', add: 'ましょう' }, potential: { row: 'e', add: 'る' }, volitional: { row: 'o', add: 'う' },
};
const ROW_SOUND = { i: 'い', a: 'あ', e: 'え', o: 'お' } as const;

interface Form { w: string; r: string; rule: string }

const isIku = (e: JaEntry) => e.kind === 'verb' && e.cls === 'godan' && e.r.endsWith('いく') && (e.w.endsWith('行く') || e.w === 'いく');
const isAru = (e: JaEntry) => e.kind === 'verb' && e.cls === 'godan' && e.r === 'ある';

/** A verb form on both the written form and the reading, with the rule that made it. */
export function verbForm(e: Extract<JaEntry, { kind: 'verb' }>, form: VerbForm): Form | null {
  if (!e.volitional && VOLITIONAL_ONLY.has(form)) return null;
  const { w, r } = e;
  switch (e.cls) {
    case 'ichidan': {
      const add = ICHIDAN_SUFFIX[form];
      const out = { w: w.slice(0, -1) + add, r: r.slice(0, -1) + add };
      return { ...out, rule: `Ichidan verb: drop る, add ${add} → ${out.w}` };
    }
    case 'suru': {
      const add = SURU_SUFFIX[form];
      const out = { w: w.slice(0, -2) + add, r: r.slice(0, -2) + add };
      const lead = w === 'する' ? 'する is irregular' : `Verbs ending in する follow する`;
      return { ...out, rule: `${lead}: する becomes ${add} → ${out.w}` };
    }
    case 'kuru': {
      const reading = KURU_READING[form];
      const out = { w: w.slice(0, -2) + '来' + reading.slice(1), r: r.slice(0, -2) + reading };
      return { ...out, rule: `来る is irregular: くる becomes ${reading} → ${out.w} (${out.r})` };
    }
    case 'godan':
      return godanForm(e, form);
  }
}

function godanForm(e: Extract<JaEntry, { kind: 'verb' }>, form: VerbForm): Form {
  const { w, r } = e;
  const end = r.slice(-1);
  const g = GODAN[end];
  const stemW = w.slice(0, -1), stemR = r.slice(0, -1);
  if (isAru(e) && (form === 'nai' || form === 'nakatta')) {
    const out = form === 'nai' ? 'ない' : 'なかった';
    return { w: out, r: out, rule: `ある is irregular: its negative is ${out}, not あら${out}` };
  }
  if (form === 'te' || form === 'ta') {
    if (isIku(e)) {
      const add = form === 'te' ? 'って' : 'った';
      return { w: stemW + add, r: stemR + add, rule: `行く is the exception: く becomes ${add}, not い${form === 'te' ? 'て' : 'た'} → ${stemW + add}` };
    }
    const add = g[form];
    return { w: stemW + add, r: stemR + add, rule: `Godan verb ending in ${end}: ${end} becomes ${add} → ${stemW + add}` };
  }
  const { row, add } = GODAN_ROW[form];
  const kana = g[row];
  const out = { w: stemW + kana + add, r: stemR + kana + add };
  const why = end === 'う' && row === 'a' ? ` (う uses わ, not あ)` : '';
  return { ...out, rule: `Godan verb ending in ${end}: change ${end} to ${kana} (the ${ROW_SOUND[row]} sound)${why}, add ${add} → ${out.w}` };
}

const ADJ_SUFFIX: Readonly<Record<AdjForm, { i: string; na: string }>> = {
  'adj-nai': { i: 'くない', na: 'じゃない' },
  'adj-ta': { i: 'かった', na: 'だった' },
  'adj-nakatta': { i: 'くなかった', na: 'じゃなかった' },
  'adj-te': { i: 'くて', na: 'で' },
};
/** The written-style alternative of じゃ, also correct. */
const NA_FORMAL: Partial<Record<AdjForm, string>> = { 'adj-nai': 'ではない', 'adj-nakatta': 'ではなかった' };

export function adjForm(e: Extract<JaEntry, { kind: 'adjective' }>, form: AdjForm): Form & { alt?: Form } {
  const { w, r } = e;
  const s = ADJ_SUFFIX[form];
  if (e.cls === 'na') {
    const out = { w: w + s.na, r: r + s.na };
    const formal = NA_FORMAL[form];
    return { ...out, rule: `な adjective: add ${s.na} → ${out.w}`, ...(formal ? { alt: { w: w + formal, r: r + formal, rule: '' } } : {}) };
  }
  if (e.cls === 'ii') {
    const out = { w: w.slice(0, -2) + 'よ' + s.i, r: r.slice(0, -2) + 'よ' + s.i };
    return { ...out, rule: `いい is irregular: it changes to よい, then drop い and add ${s.i} → ${out.w}` };
  }
  const out = { w: w.slice(0, -1) + s.i, r: r.slice(0, -1) + s.i };
  return { ...out, rule: `い adjective: drop い, add ${s.i} → ${out.w}` };
}

// ---------- classification ----------

const U_ROW_END = /[うくぐすつぬぶむる]$/;
const KANJI = /\p{Script=Han}/u;
/** Entries that are affixes, phrases or several words: not drillable as one word. */
const NOT_A_WORD = /[～~()（）、・\s]/;

type Classified = { ok: true; entry: JaEntry } | { ok: false; reason: string } | null;

/** Written form and reading as used for conjugation: fixed spellings, first of alternatives, する added. */
function cleanForms(v: Vocab): { w: string; r: string } {
  let w = WRITTEN_FIXES[`${v.w}|${v.r}`] ?? v.w;
  let r = v.r;
  if (w.includes(';') && r.includes(';')) { w = w.split(';')[0].trim(); r = r.split(';')[0].trim(); }
  else if (w.includes(';')) w = w.split(';')[0].trim();
  else if (r.includes(';')) r = r.split(';')[0].trim();
  // A few rows have the kanji in the reading column (いただく | 頂く).
  if (!KANJI.test(w) && KANJI.test(r)) [w, r] = [r, w];
  // Suru nouns are listed as 運動 | うんどうする, or 勉強 | べんきょう (する).
  r = r.replace(/\s*[(（]する[)）]$/, 'する');
  if (r.endsWith('する') && !w.endsWith('する')) w += 'する';
  return { w, r };
}

/** Is this vocabulary entry a verb or adjective we can drill, and of which class? Null: not a candidate at all. */
export function classifyJa(v: Vocab): Classified {
  const { w, r } = cleanForms(v);
  if (I_ADJECTIVES.has(w)) return { ok: true, entry: { kind: 'adjective', cls: 'i', w, r } };
  if (II_ADJECTIVES.has(w)) return { ok: true, entry: { kind: 'adjective', cls: 'ii', w, r } };
  if (NA_ADJECTIVES.has(w)) return { ok: true, entry: { kind: 'adjective', cls: 'na', w, r } };

  if (KEIGO.has(w)) return { ok: false, reason: 'honorific or humble verb with special forms and use' };
  const skip = SKIPPED_VERBS[w];
  if (skip) return { ok: false, reason: skip };
  const looksLikeVerb = (/^to /.test(v.m) || EXTRA_VERBS.has(w) || r.endsWith('する')) && U_ROW_END.test(r);
  if (!looksLikeVerb) return null;
  if (NOT_A_WORD.test(w) || NOT_A_WORD.test(r)) return { ok: false, reason: 'an affix or phrase, not a single verb' };
  const volitional = !NON_VOLITIONAL.has(w) && !NON_VOLITIONAL.has(`${w}|${r}`);
  if (r.endsWith('する') && w.endsWith('する')) return { ok: true, entry: { kind: 'verb', cls: 'suru', w, r, volitional } };
  if (r.endsWith('くる') && w.endsWith('来る')) return { ok: true, entry: { kind: 'verb', cls: 'kuru', w, r, volitional } };
  if (w.slice(-1) !== r.slice(-1)) return { ok: false, reason: 'the written form does not end in the verb ending' };
  if (r.endsWith('る')) {
    const before = r.slice(-2, -1);
    if (I_ROW.includes(before) || E_ROW.includes(before)) {
      if (ICHIDAN_IRU_ERU.has(w)) return { ok: true, entry: { kind: 'verb', cls: 'ichidan', w, r, volitional } };
      if (GODAN_IRU_ERU.has(w)) return { ok: true, entry: { kind: 'verb', cls: 'godan', w, r, volitional } };
      return { ok: false, reason: 'ends in -iru or -eru (ichidan or godan) and is not in the checked lists' };
    }
  }
  return { ok: true, entry: { kind: 'verb', cls: 'godan', w, r, volitional } };
}

const GROUP: Readonly<Record<JaVerbClass | JaAdjClass, string>> = {
  ichidan: 'Ichidan verb', godan: 'Godan verb', suru: 'Irregular verb (する)', kuru: 'Irregular verb (来る)',
  i: 'い adjective', ii: 'い adjective (irregular いい)', na: 'な adjective',
};

// ---------- distractors ----------

/** The same form under the wrong class or the wrong godan row: the mistakes learners actually make. */
function wrongRuleReadings(e: JaEntry, form: string): string[] {
  const out: string[] = [];
  if (e.kind === 'adjective') {
    const f = form as AdjForm;
    const s = ADJ_SUFFIX[f];
    if (e.cls === 'na') out.push(e.r + s.i, e.r + 'だ' + s.na);
    else {
      out.push(e.r + s.na, e.r + s.i, e.r.slice(0, -1) + s.na);
      if (e.cls === 'ii') out.push(e.r.slice(0, -1) + s.i);
    }
    return out;
  }
  const f = form as VerbForm;
  const stem = e.r.slice(0, -1);
  if (e.cls !== 'ichidan') out.push(stem + ICHIDAN_SUFFIX[f]);
  if (e.cls === 'ichidan' || e.cls === 'kuru' || e.cls === 'suru') {
    // する read as a godan verb in す (さない), 来る and ichidan verbs as godan verbs in る (たべらない).
    const asGodan = e.cls === 'suru' ? { ...e, cls: 'godan' as const, r: e.r.slice(0, -1) } : { ...e, cls: 'godan' as const };
    if (GODAN[asGodan.r.slice(-1)]) out.push(godanForm(asGodan, f).r);
  }
  if (e.cls === 'kuru') {
    const base = e.r.slice(0, -2);
    out.push(...['き', 'く', 'こ'].map((k) => base + k + KURU_READING[f].slice(1)));
  }
  if (e.cls === 'godan') {
    const g = GODAN[e.r.slice(-1)];
    if (f === 'te' || f === 'ta') {
      for (const other of Object.values(GODAN)) out.push(stem + other[f]);
      out.push(stem + g.i + (f === 'te' ? 'て' : 'た'));
    } else {
      const { add } = GODAN_ROW[f];
      for (const row of ['i', 'a', 'e', 'o'] as const) out.push(stem + g[row] + add);
      out.push(e.r + add);
    }
  }
  return out;
}

function otherFormReadings(e: JaEntry, form: string): string[] {
  if (e.kind === 'adjective') return ADJ_FORMS.filter((f) => f !== form).map((f) => adjForm(e, f).r);
  return VERB_FORMS.filter((f) => f !== form).flatMap((f) => verbForm(e, f)?.r ?? []);
}

// ---------- engine ----------

export interface JaEngine extends ConjugationEngine {
  entryOf(word: DrillWord): JaEntry | undefined;
}

/** Build the drill engine from the vocabulary list. */
export function buildJaEngine(vocab: readonly Vocab[]): JaEngine {
  const entries = new Map<string, JaEntry>();
  const words: DrillWord[] = [];
  const excluded: Exclusion[] = [];
  const seen = new Set<string>();
  for (const v of vocab) {
    const c = classifyJa(v);
    if (!c) continue;
    if (!c.ok) { excluded.push({ word: v.w, reason: c.reason }); continue; }
    // The same word twice (在る and 有る are both "to be, to have"): drill it once.
    const keys = [`${c.entry.w}|${c.entry.r}`, `${c.entry.r}|${v.m}`];
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    entries.set(v.id, c.entry);
    words.push({ id: v.id, word: c.entry.w, reading: c.entry.r, meaning: v.m, level: v.level, kind: c.entry.kind, group: GROUP[c.entry.cls] });
  }

  const conjugate = (word: DrillWord, formId: string): Conjugated | null => {
    const e = entries.get(word.id);
    if (!e) return null;
    if (e.kind === 'verb') {
      if (!VERB_FORMS.includes(formId as VerbForm)) return null;
      const f = verbForm(e, formId as VerbForm);
      return f && { written: f.w, reading: f.r, accepted: [...new Set([f.w, f.r])], rule: f.rule };
    }
    if (!ADJ_FORMS.includes(formId as AdjForm)) return null;
    const f = adjForm(e, formId as AdjForm);
    return { written: f.w, reading: f.r, accepted: [...new Set([f.w, f.r, ...(f.alt ? [f.alt.w, f.alt.r] : [])])], rule: f.rule };
  };

  const distractors = (word: DrillWord, formId: string): string[] => {
    const e = entries.get(word.id);
    const right = conjugate(word, formId);
    if (!e || !right) return [];
    const accepted = new Set(right.accepted.map(hiragana));
    const out: string[] = [];
    for (const r of [...wrongRuleReadings(e, formId), ...otherFormReadings(e, formId)]) {
      const k = hiragana(r);
      if (!accepted.has(k) && !out.includes(r)) out.push(r);
    }
    return out;
  };

  return { forms: JA_FORMS, words, excluded, conjugate, distractors, entryOf: (w) => entries.get(w.id) };
}

const hiragana = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
