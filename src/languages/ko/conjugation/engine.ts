import type { Vocab } from '../../../lib/types';
import type { ConjugationEngine, Conjugated, DrillWord, Exclusion, FormDef, WordKind } from '../../../features/conjugation/types';
import { compose, decompose, type Syllable } from '../hangul';
import {
  ADJECTIVES_GLOSSED_OTHERWISE, B_IRREGULAR, B_REGULAR, B_TO_WA, D_IRREGULAR, D_REGULAR, H_REGULAR, HADA_ONE_SYLLABLE_NOUN,
  NO_NEGATIVE, NO_WANT, NOH_SHORT, REU_REGULAR, S_IRREGULAR, S_REGULAR, SKIPPED, VERBS_GLOSSED_AS_BE, WANT_OK_EOJIDA,
} from './lists';

/**
 * Korean conjugation: polite present (아요/어요 with vowel contraction), past (았/었어요), formal (ㅂ니다/습니다),
 * the 안 negative and 고 싶어요, for regular stems and the ㅂ, ㄷ, ㅅ, 르, ㅡ, ㄹ and 하다 classes.
 * Built from the vocabulary list; the answer is in Hangul, so written form and reading are the same.
 */

export type KoClass = 'hada' | 'vowel' | 'consonant' | 'l' | 'eu' | 'reu' | 'b' | 'd' | 's';

export interface KoEntry {
  word: string;
  /** The word without 다. */
  stem: string;
  cls: KoClass;
  kind: WordKind;
  negative: boolean;
  want: boolean;
}

export const KO_FORMS: readonly FormDef[] = [
  { id: 'present', label: 'Present (polite)', hint: 'I do, it is: the everyday polite ending', step: 1, kinds: ['verb', 'adjective'] },
  { id: 'past', label: 'Past (polite)', hint: 'I did, it was', step: 1, kinds: ['verb', 'adjective'] },
  { id: 'formal', label: 'Formal', hint: 'I do, it is: news, speeches, shops', step: 2, kinds: ['verb', 'adjective'] },
  { id: 'negative', label: 'Negative with 안', hint: 'I do not, it is not', step: 2, kinds: ['verb', 'adjective'] },
  { id: 'want', label: 'Want to (고 싶어요)', hint: 'I want to', step: 3, kinds: ['verb'] },
];
type KoForm = 'present' | 'past' | 'formal' | 'negative' | 'want';
const FORM_IDS: readonly KoForm[] = ['present', 'past', 'formal', 'negative', 'want'];

// ---------- syllables ----------

const last = (s: string): Syllable => {
  const syl = decompose(s.slice(-1));
  if (!syl) throw new Error(`not a Hangul syllable: ${s}`);
  return syl;
};
const setLast = (s: string, change: Partial<Syllable>): string => s.slice(0, -1) + compose({ ...last(s), ...change });
/** Bright vowels (ㅏ ㅗ ㅑ) take 아; all others take 어. ㅑ is kept for 얇다 → 얇아요; no other word has it. */
const BRIGHT = new Set(['ㅏ', 'ㅗ', 'ㅑ']);
const harmony = (vowel: string) => (BRIGHT.has(vowel) ? '아' : '어');

/** Vowel stems: how 아/어 joins the last vowel. */
const CONTRACT: Readonly<Record<string, { to: string; why: string; alt: boolean }>> = {
  ㅏ: { to: 'ㅏ', why: '아 merges into ㅏ', alt: false },
  ㅓ: { to: 'ㅓ', why: '어 merges into ㅓ', alt: false },
  ㅕ: { to: 'ㅕ', why: '어 merges into ㅕ', alt: false },
  ㅐ: { to: 'ㅐ', why: '어 merges into ㅐ', alt: true },
  ㅔ: { to: 'ㅔ', why: '어 merges into ㅔ', alt: true },
  ㅗ: { to: 'ㅘ', why: 'ㅗ + 아 becomes ㅘ', alt: true },
  ㅜ: { to: 'ㅝ', why: 'ㅜ + 어 becomes ㅝ', alt: true },
  ㅣ: { to: 'ㅕ', why: 'ㅣ + 어 becomes ㅕ', alt: true },
  ㅚ: { to: 'ㅙ', why: 'ㅚ + 어 becomes ㅙ', alt: true },
};
const VOWEL_STEM_VOWELS = new Set([...Object.keys(CONTRACT), 'ㅟ']);

interface Infinitive {
  /** The 아/어 form (먹어, 마셔, 해): present = + 요, past = + ㅆ어요. */
  inf: string;
  /** A second correct spelling (보아 next to 봐). */
  alt?: string;
  /** The rule, without the result. */
  why: string;
}

/** The 아/어 form of a stem, which the present and past are built on. */
export function infinitive(e: KoEntry): Infinitive {
  const { stem } = e;
  const s = last(stem);
  switch (e.cls) {
    case 'hada':
      return { inf: stem.slice(0, -1) + '해', why: '하다 verb: 하 + 여 becomes 해' };
    case 'b': {
      const wa = B_TO_WA.has(e.word);
      return {
        inf: setLast(stem, { t: '' }) + (wa ? '와' : '워'),
        why: wa ? 'ㅂ irregular: ㅂ becomes 오, and 오 + 아 becomes 와' : 'ㅂ irregular: ㅂ becomes 우, and 우 + 어 becomes 워',
      };
    }
    case 'd':
      return { inf: setLast(stem, { t: 'ㄹ' }) + harmony(s.v), why: `ㄷ irregular: ㄷ becomes ㄹ before a vowel, add ${harmony(s.v)}` };
    case 's':
      return { inf: setLast(stem, { t: '' }) + harmony(s.v), why: `ㅅ irregular: ㅅ drops before a vowel and the vowels do not merge, add ${harmony(s.v)}` };
    case 'reu': {
      const before = last(stem.slice(0, -1));
      const add = BRIGHT.has(before.v) ? '라' : '러';
      return { inf: setLast(stem.slice(0, -1), { t: 'ㄹ' }) + add, why: `르 irregular: 르 becomes ㄹ + ${add}` };
    }
    case 'eu': {
      const prev = stem.length > 1 ? last(stem.slice(0, -1)).v : '';
      const v = BRIGHT.has(prev) ? 'ㅏ' : 'ㅓ';
      const why = stem.length > 1
        ? `ㅡ drops before 아/어; the vowel before it is ${prev}, so ${v === 'ㅏ' ? '아' : '어'}`
        : 'ㅡ drops before 어';
      return { inf: setLast(stem, { v }), why };
    }
    case 'vowel': {
      if (s.v === 'ㅟ') return { inf: stem + '어', why: 'ㅟ does not merge: add 어' };
      const c = CONTRACT[s.v];
      // 오다 and its compounds only shorten (와요, never 오아요).
      const alt = c.alt && !(s.v === 'ㅗ' && s.l === 'ㅇ') ? stem + harmony(s.v) : undefined;
      return { inf: setLast(stem, { v: c.to }), ...(alt ? { alt } : {}), why: c.why };
    }
    case 'l':
    case 'consonant': {
      const add = harmony(s.v);
      const why = BRIGHT.has(s.v) ? `Last vowel ${s.v} is bright: add 아` : `Last vowel ${s.v} is not ㅏ or ㅗ: add 어`;
      return { inf: stem + add, ...(NOH_SHORT.has(e.word) ? { alt: stem.slice(0, -1) + '놔' } : {}), why };
    }
  }
}

const past = (inf: string) => setLast(inf, { t: 'ㅆ' }) + '어요';

function formal(e: KoEntry): { out: string; why: string } {
  const s = last(e.stem);
  if (e.cls === 'l') return { out: setLast(e.stem, { t: 'ㅂ' }) + '니다', why: 'ㄹ stem: ㄹ drops before ㅂ, add ㅂ니다' };
  if (!s.t) return { out: setLast(e.stem, { t: 'ㅂ' }) + '니다', why: 'Stem ends in a vowel: add ㅂ니다' };
  return { out: e.stem + '습니다', why: 'Stem ends in a consonant: add 습니다' };
}

/** 하다 verbs made from a noun put 안 before 하다 (공부 안 해요); the rest put 안 before the word. */
function negativeSplit(e: KoEntry): string | null {
  if (e.cls !== 'hada' || e.kind !== 'verb' || e.stem === '하') return null;
  const noun = e.stem.slice(0, -1);
  // 좋아하다, 슬퍼하다: feelings, 안 좋아해요.
  if (/[아어워퍼뻐]$/.test(noun)) return null;
  if (noun.length >= 2 || HADA_ONE_SYLLABLE_NOUN.has(e.word)) return noun;
  return null;
}

interface Built { out: string; alts: string[]; rule: string }

function build(e: KoEntry, form: KoForm): Built | null {
  const i = infinitive(e);
  switch (form) {
    case 'present': {
      const out = i.inf + '요';
      return { out, alts: i.alt ? [i.alt + '요'] : [], rule: `${i.why}, then 요 → ${out}` };
    }
    case 'past': {
      const out = past(i.inf);
      return { out, alts: i.alt ? [past(i.alt)] : [], rule: `${i.why}, then ㅆ어요 → ${out}` };
    }
    case 'formal': {
      const f = formal(e);
      return { out: f.out, alts: [], rule: `${f.why} → ${f.out}` };
    }
    case 'negative': {
      if (!e.negative) return null;
      const present = i.inf + '요';
      const noun = negativeSplit(e);
      if (noun) {
        const out = `${noun} 안 해요`;
        return { out, alts: [`안 ${present}`], rule: `Noun + 하다: 안 goes before 하다 → ${out}` };
      }
      const out = `안 ${present}`;
      return { out, alts: i.alt ? [`안 ${i.alt}요`] : [], rule: `Put 안 before the polite present → ${out}` };
    }
    case 'want': {
      if (!e.want) return null;
      const out = `${e.stem}고 싶어요`;
      return { out, alts: [], rule: `Add 고 싶어요 to the stem (the word without 다) → ${out}` };
    }
  }
}

// ---------- classification ----------

type Classified = { ok: true; entry: KoEntry } | { ok: false; reason: string } | null;

const PASSIVE_GLOSS = /^to be (\w{3,}(ed|en)|born|heard|sold|caught|felt|held|built|put|hung|cut|made|drawn|read|written|eaten|known|shut|left)\b/;
/** "to get cold", "to become known": things that happen, not chosen. */
const HAPPENS_GLOSS = /^to (get|become) (?!up\b|off\b|along\b|rid\b)/;

function kindOf(word: string, gloss: string): WordKind {
  if (ADJECTIVES_GLOSSED_OTHERWISE.has(word)) return 'adjective';
  // 되다 verbs ("to be decided") and feelings shown (기뻐하다, to show joy) are verbs whatever the gloss says.
  if (VERBS_GLOSSED_AS_BE.has(word) || word.endsWith('되다') || /[아어워퍼뻐]하다$/.test(word)) return 'verb';
  if (!/^to be /.test(gloss)) return 'verb';
  // "to be tired" is an adjective (피곤하다); "to be used" outside 하다 words is a passive verb (쓰이다).
  return word.endsWith('하다') || !PASSIVE_GLOSS.test(gloss) ? 'adjective' : 'verb';
}

function classOf(word: string, stem: string): KoClass | { reason: string } {
  if (word.endsWith('하다')) return 'hada';
  const s = last(stem);
  switch (s.t) {
    case '':
      if (s.v === 'ㅡ') {
        if (s.l === 'ㄹ' && stem.length > 1 && !REU_REGULAR.has(word)) return 'reu';
        return 'eu';
      }
      return VOWEL_STEM_VOWELS.has(s.v) ? 'vowel' : { reason: `stem vowel ${s.v}, rare` };
    case 'ㅂ':
      if (B_IRREGULAR.has(word)) return 'b';
      return B_REGULAR.has(word) ? 'consonant' : { reason: 'ㅂ stem (regular or irregular) not in the checked lists' };
    case 'ㄷ':
      if (D_IRREGULAR.has(word)) return 'd';
      return D_REGULAR.has(word) ? 'consonant' : { reason: 'ㄷ stem (regular or irregular) not in the checked lists' };
    case 'ㅅ':
      if (S_IRREGULAR.has(word)) return 's';
      return S_REGULAR.has(word) ? 'consonant' : { reason: 'ㅅ stem (regular or irregular) not in the checked lists' };
    case 'ㅎ':
      return H_REGULAR.has(word) ? 'consonant' : { reason: 'ㅎ irregular (빨갛다 → 빨개요), not part of these drills' };
    case 'ㄹ':
      return 'l';
    default:
      return 'consonant';
  }
}

function wantsWantForm(word: string, kind: WordKind, gloss: string): boolean {
  if (kind !== 'verb' || NO_WANT.has(word) || (/^to be /.test(gloss) && !VERBS_GLOSSED_AS_BE.has(word)) || HAPPENS_GLOSS.test(gloss)) return false;
  if (word.endsWith('되다') && word !== '되다') return false;
  // -어지다 / -아지다: "to become", "to get".
  if (word.endsWith('지다') && word.length >= 3 && !WANT_OK_EOJIDA.has(word)) {
    const before = last(word.slice(0, -2));
    if (!before.t && ['ㅓ', 'ㅏ', 'ㅕ', 'ㅐ', 'ㅝ', 'ㅘ'].includes(before.v)) return false;
  }
  return true;
}

/** Is this vocabulary entry a verb or adjective we can drill, and of which class? Null: not a candidate at all. */
export function classifyKo(v: Vocab): Classified {
  const word = v.w.trim();
  if (!/^[가-힣]+다$/.test(word) || word.length < 2 || !/^to /.test(v.m)) return null;
  const skip = SKIPPED[word];
  if (skip) return { ok: false, reason: skip };
  if (/helper|auxiliary|\(after/i.test(v.m)) return { ok: false, reason: 'helper verb, used after another verb' };
  if (/honorific|humble/i.test(v.m)) return { ok: false, reason: 'honorific or humble verb with special use' };
  const stem = word.slice(0, -1);
  const cls = classOf(word, stem);
  if (typeof cls !== 'string') return { ok: false, reason: cls.reason };
  const kind = kindOf(word, v.m);
  const negative = !NO_NEGATIVE.has(word) && !(word.endsWith('되다') && word !== '되다');
  return { ok: true, entry: { word, stem, cls, kind, negative, want: wantsWantForm(word, kind, v.m) } };
}

const GROUP: Readonly<Record<KoClass, string>> = {
  hada: '하다', vowel: 'Vowel stem', consonant: 'Consonant stem', l: 'ㄹ stem', eu: 'ㅡ stem',
  reu: '르 irregular', b: 'ㅂ irregular', d: 'ㄷ irregular', s: 'ㅅ irregular',
};
const groupOf = (e: KoEntry) => (e.cls === 'hada' ? `하다 ${e.kind}` : GROUP[e.cls]);

// ---------- distractors ----------

/** The 아/어 forms learners produce by applying the wrong rule. */
function wrongInfinitives(e: KoEntry): string[] {
  const { stem } = e;
  const s = last(stem);
  const out: string[] = [];
  const other = harmony(s.v) === '아' ? '어' : '아';
  switch (e.cls) {
    case 'hada':
      out.push(stem + '아', stem.slice(0, -1) + '하어', stem);
      break;
    case 'vowel':
      // The other vowel, or no merging at all (가아요); an accepted long form is filtered out later.
      out.push(stem + other, stem + harmony(s.v));
      if (s.v === 'ㅣ') out.push(setLast(stem, { v: 'ㅑ' }));
      break;
    case 'eu':
    case 'reu': {
      // ㅡ kept (아프어요), or dropped with the wrong vowel (아퍼요, 몰러요, 모라요).
      const inf = infinitive(e).inf;
      const flip = last(inf).v === 'ㅏ' ? 'ㅓ' : 'ㅏ';
      out.push(stem + '어', stem + '아', setLast(inf, { v: flip }));
      if (e.cls === 'reu') out.push(setLast(stem, { v: last(inf).v }));
      break;
    }
    default:
      // Regular: the other vowel. Irregulars: treated as regular, which is the usual mistake.
      out.push(stem + other, stem + harmony(s.v));
  }
  return out;
}

function wrongForms(e: KoEntry, form: KoForm): string[] {
  const wrong = wrongInfinitives(e);
  switch (form) {
    case 'present': return wrong.map((w) => w + '요');
    case 'past': return wrong.map(past);
    case 'negative': return wrong.map((w) => `안 ${w}요`);
    case 'want': return [`${infinitive(e).inf}고 싶어요`, `${e.stem}고 싶아요`, `${e.stem}고 싶었어요`];
    case 'formal': {
      const s = last(e.stem);
      if (!s.t) return [e.stem + '습니다', e.stem + '읍니다'];
      const out = [e.stem + '읍니다', e.stem + '니다'];
      if (e.cls === 'l') out.push(e.stem + '습니다');
      else out.push(setLast(e.stem, { t: 'ㅂ' }) + '니다');
      return out;
    }
  }
}

// ---------- engine ----------

export interface KoEngine extends ConjugationEngine {
  entryOf(word: DrillWord): KoEntry | undefined;
}

const squash = (s: string) => s.replace(/\s+/g, '');

/** Build the drill engine from the vocabulary list. */
export function buildKoEngine(vocab: readonly Vocab[]): KoEngine {
  const entries = new Map<string, KoEntry>();
  const words: DrillWord[] = [];
  const excluded: Exclusion[] = [];
  const seen = new Set<string>();
  for (const v of vocab) {
    const c = classifyKo(v);
    if (!c) continue;
    const word = v.w.trim();
    if (seen.has(word)) continue;
    seen.add(word);
    if (!c.ok) { excluded.push({ word, reason: c.reason }); continue; }
    entries.set(v.id, c.entry);
    words.push({ id: v.id, word, reading: word, meaning: v.m, level: v.level, kind: c.entry.kind, group: groupOf(c.entry) });
  }

  const conjugate = (word: DrillWord, formId: string): Conjugated | null => {
    const e = entries.get(word.id);
    if (!e || !FORM_IDS.includes(formId as KoForm)) return null;
    if (!KO_FORMS.find((f) => f.id === formId)!.kinds.includes(e.kind)) return null;
    const b = build(e, formId as KoForm);
    return b && { written: b.out, reading: b.out, accepted: [b.out, ...b.alts], rule: b.rule };
  };

  const distractors = (word: DrillWord, formId: string): string[] => {
    const e = entries.get(word.id);
    const right = conjugate(word, formId);
    if (!e || !right) return [];
    const accepted = new Set(right.accepted.map(squash));
    const others = FORM_IDS.filter((f) => f !== formId).flatMap((f) => build(e, f)?.out ?? []);
    const out: string[] = [];
    for (const d of [...wrongForms(e, formId as KoForm), ...others]) {
      if (!accepted.has(squash(d)) && !out.some((o) => squash(o) === squash(d))) out.push(d);
    }
    return out;
  };

  return { forms: KO_FORMS, words, excluded, conjugate, distractors, entryOf: (w) => entries.get(w.id) };
}
