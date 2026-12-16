import { describe, expect, it } from 'vitest';
import { KO_VOCAB } from '../content';
import type { DrillWord } from '../../../features/conjugation/types';
import { buildKoEngine, classifyKo } from './engine';

const engine = buildKoEngine(KO_VOCAB);

function word(dict: string): DrillWord {
  const found = engine.words.find((w) => w.word === dict);
  if (!found) throw new Error(`${dict} is not drillable`);
  return found;
}

/** [dictionary form, present, past, formal] */
type Row = [string, string, string, string];

function expectForms([dict, present, past, formal]: Row) {
  expect(engine.conjugate(word(dict), 'present')?.written).toBe(present);
  expect(engine.conjugate(word(dict), 'past')?.written).toBe(past);
  expect(engine.conjugate(word(dict), 'formal')?.written).toBe(formal);
}

describe('Korean conjugation: regular consonant stems', () => {
  it.each<Row>([
    ['먹다', '먹어요', '먹었어요', '먹습니다'],
    ['받다', '받아요', '받았어요', '받습니다'],
    ['읽다', '읽어요', '읽었어요', '읽습니다'],
    ['앉다', '앉아요', '앉았어요', '앉습니다'],
    ['많다', '많아요', '많았어요', '많습니다'],
    ['괜찮다', '괜찮아요', '괜찮았어요', '괜찮습니다'],
    ['좋다', '좋아요', '좋았어요', '좋습니다'],
    ['넣다', '넣어요', '넣었어요', '넣습니다'],
    ['있다', '있어요', '있었어요', '있습니다'],
    ['없다', '없어요', '없었어요', '없습니다'],
    ['찾다', '찾아요', '찾았어요', '찾습니다'],
    ['잊다', '잊어요', '잊었어요', '잊습니다'],
    ['씻다', '씻어요', '씻었어요', '씻습니다'],
    ['웃다', '웃어요', '웃었어요', '웃습니다'],
    ['잡다', '잡아요', '잡았어요', '잡습니다'],
    ['입다', '입어요', '입었어요', '입습니다'],
    ['좁다', '좁아요', '좁았어요', '좁습니다'],
    ['닫다', '닫아요', '닫았어요', '닫습니다'],
    ['믿다', '믿어요', '믿었어요', '믿습니다'],
    ['얇다', '얇아요', '얇았어요', '얇습니다'],
    ['짧다', '짧아요', '짧았어요', '짧습니다'],
    ['높다', '높아요', '높았어요', '높습니다'],
    ['같다', '같아요', '같았어요', '같습니다'],
  ])('%s → %s, %s, %s', (...row) => expectForms(row));

  it('explains vowel harmony', () => {
    expect(engine.conjugate(word('받다'), 'present')?.rule).toBe('Last vowel ㅏ is bright: add 아, then 요 → 받아요');
    expect(engine.conjugate(word('먹다'), 'present')?.rule).toBe('Last vowel ㅓ is not ㅏ or ㅗ: add 어, then 요 → 먹어요');
  });

  it('accepts 놔요 as well as 놓아요', () => {
    expect(engine.conjugate(word('놓다'), 'present')?.accepted).toEqual(['놓아요', '놔요']);
    expect(engine.conjugate(word('내려놓다'), 'past')?.accepted).toEqual(['내려놓았어요', '내려놨어요']);
  });
});

describe('Korean conjugation: vowel stems and contraction', () => {
  it.each<Row>([
    ['가다', '가요', '갔어요', '갑니다'],
    ['사다', '사요', '샀어요', '삽니다'],
    ['만나다', '만나요', '만났어요', '만납니다'],
    ['서다', '서요', '섰어요', '섭니다'],
    ['건너다', '건너요', '건넜어요', '건넙니다'],
    ['켜다', '켜요', '켰어요', '켭니다'],
    ['보내다', '보내요', '보냈어요', '보냅니다'],
    ['세다', '세요', '셌어요', '셉니다'],
    ['오다', '와요', '왔어요', '옵니다'],
    ['나오다', '나와요', '나왔어요', '나옵니다'],
    ['보다', '봐요', '봤어요', '봅니다'],
    ['주다', '줘요', '줬어요', '줍니다'],
    ['배우다', '배워요', '배웠어요', '배웁니다'],
    ['바꾸다', '바꿔요', '바꿨어요', '바꿉니다'],
    ['마시다', '마셔요', '마셨어요', '마십니다'],
    ['기다리다', '기다려요', '기다렸어요', '기다립니다'],
    ['가르치다', '가르쳐요', '가르쳤어요', '가르칩니다'],
    ['다니다', '다녀요', '다녔어요', '다닙니다'],
    ['되다', '돼요', '됐어요', '됩니다'],
    ['쉬다', '쉬어요', '쉬었어요', '쉽니다'],
    ['바뀌다', '바뀌어요', '바뀌었어요', '바뀝니다'],
  ])('%s → %s, %s, %s', (...row) => expectForms(row));

  it('accepts the long forms where they are standard', () => {
    expect(engine.conjugate(word('보다'), 'present')?.accepted).toContain('보아요');
    expect(engine.conjugate(word('되다'), 'present')?.accepted).toContain('되어요');
    expect(engine.conjugate(word('마시다'), 'past')?.accepted).toContain('마시었어요');
    expect(engine.conjugate(word('보내다'), 'present')?.accepted).toContain('보내어요');
  });

  it('does not accept 오아요 for 오다 or 가아요 for 가다', () => {
    expect(engine.conjugate(word('오다'), 'present')?.accepted).toEqual(['와요']);
    expect(engine.conjugate(word('가다'), 'present')?.accepted).toEqual(['가요']);
  });

  it('explains contraction', () => {
    expect(engine.conjugate(word('마시다'), 'present')?.rule).toBe('ㅣ + 어 becomes ㅕ, then 요 → 마셔요');
    expect(engine.conjugate(word('보다'), 'past')?.rule).toBe('ㅗ + 아 becomes ㅘ, then ㅆ어요 → 봤어요');
  });
});

describe('Korean conjugation: 하다', () => {
  it.each<Row>([
    ['하다', '해요', '했어요', '합니다'],
    ['공부하다', '공부해요', '공부했어요', '공부합니다'],
    ['좋아하다', '좋아해요', '좋아했어요', '좋아합니다'],
    ['피곤하다', '피곤해요', '피곤했어요', '피곤합니다'],
    ['깨끗하다', '깨끗해요', '깨끗했어요', '깨끗합니다'],
    ['일하다', '일해요', '일했어요', '일합니다'],
  ])('%s → %s, %s, %s', (...row) => expectForms(row));

  it('names the rule', () => {
    expect(engine.conjugate(word('공부하다'), 'present')?.rule).toBe('하다 verb: 하 + 여 becomes 해, then 요 → 공부해요');
  });

  it('tells 하다 verbs from 하다 adjectives', () => {
    expect(word('공부하다').group).toBe('하다 verb');
    expect(word('피곤하다').group).toBe('하다 adjective');
    expect(word('피곤하다').kind).toBe('adjective');
  });

  it.each(['입원하다', '당황하다', '만족하다', '염려하다', '위치하다'])('%s is a verb even though its gloss starts with "to be"', (dict) => {
    expect(word(dict).kind).toBe('verb');
    expect(word(dict).group).toBe('하다 verb');
  });

  it('puts 안 after the noun of 입원하다 and gives it a want form', () => {
    expect(engine.conjugate(word('입원하다'), 'negative')?.written).toBe('입원 안 해요');
    expect(engine.conjugate(word('입원하다'), 'want')?.written).toBe('입원하고 싶어요');
  });
});

describe('Korean conjugation: irregular stems', () => {
  it.each<Row>([
    ['고맙다', '고마워요', '고마웠어요', '고맙습니다'],
    ['춥다', '추워요', '추웠어요', '춥습니다'],
    ['덥다', '더워요', '더웠어요', '덥습니다'],
    ['맵다', '매워요', '매웠어요', '맵습니다'],
    ['어렵다', '어려워요', '어려웠어요', '어렵습니다'],
    ['쉽다', '쉬워요', '쉬웠어요', '쉽습니다'],
    ['아름답다', '아름다워요', '아름다웠어요', '아름답습니다'],
    ['눕다', '누워요', '누웠어요', '눕습니다'],
    ['굽다', '구워요', '구웠어요', '굽습니다'],
    ['돕다', '도와요', '도왔어요', '돕습니다'],
    ['곱다', '고와요', '고왔어요', '곱습니다'],
  ])('ㅂ irregular %s → %s, %s, %s', (...row) => {
    expectForms(row);
    expect(word(row[0]).group).toBe('ㅂ irregular');
  });

  it.each<Row>([
    ['듣다', '들어요', '들었어요', '듣습니다'],
    ['걷다', '걸어요', '걸었어요', '걷습니다'],
    ['묻다', '물어요', '물었어요', '묻습니다'],
    ['알아듣다', '알아들어요', '알아들었어요', '알아듣습니다'],
    ['싣다', '실어요', '실었어요', '싣습니다'],
  ])('ㄷ irregular %s → %s, %s, %s', (...row) => expectForms(row));

  it.each<Row>([
    ['낫다', '나아요', '나았어요', '낫습니다'],
    ['짓다', '지어요', '지었어요', '짓습니다'],
    ['붓다', '부어요', '부었어요', '붓습니다'],
    ['젓다', '저어요', '저었어요', '젓습니다'],
  ])('ㅅ irregular %s → %s, %s, %s', (...row) => expectForms(row));

  it.each<Row>([
    ['모르다', '몰라요', '몰랐어요', '모릅니다'],
    ['부르다', '불러요', '불렀어요', '부릅니다'],
    ['다르다', '달라요', '달랐어요', '다릅니다'],
    ['빠르다', '빨라요', '빨랐어요', '빠릅니다'],
    ['고르다', '골라요', '골랐어요', '고릅니다'],
    ['자르다', '잘라요', '잘랐어요', '자릅니다'],
    ['오르다', '올라요', '올랐어요', '오릅니다'],
    ['배부르다', '배불러요', '배불렀어요', '배부릅니다'],
    ['머무르다', '머물러요', '머물렀어요', '머무릅니다'],
    ['서두르다', '서둘러요', '서둘렀어요', '서두릅니다'],
  ])('르 irregular %s → %s, %s, %s', (...row) => expectForms(row));

  it.each<Row>([
    ['쓰다', '써요', '썼어요', '씁니다'],
    ['크다', '커요', '컸어요', '큽니다'],
    ['끄다', '꺼요', '껐어요', '끕니다'],
    ['아프다', '아파요', '아팠어요', '아픕니다'],
    ['바쁘다', '바빠요', '바빴어요', '바쁩니다'],
    ['나쁘다', '나빠요', '나빴어요', '나쁩니다'],
    ['예쁘다', '예뻐요', '예뻤어요', '예쁩니다'],
    ['슬프다', '슬퍼요', '슬펐어요', '슬픕니다'],
    ['모으다', '모아요', '모았어요', '모읍니다'],
    ['담그다', '담가요', '담갔어요', '담급니다'],
    ['따르다', '따라요', '따랐어요', '따릅니다'],
    ['들르다', '들러요', '들렀어요', '들릅니다'],
  ])('ㅡ drop %s → %s, %s, %s', (...row) => expectForms(row));

  it.each<Row>([
    ['살다', '살아요', '살았어요', '삽니다'],
    ['만들다', '만들어요', '만들었어요', '만듭니다'],
    ['알다', '알아요', '알았어요', '압니다'],
    ['놀다', '놀아요', '놀았어요', '놉니다'],
    ['열다', '열어요', '열었어요', '엽니다'],
    ['길다', '길어요', '길었어요', '깁니다'],
    ['멀다', '멀어요', '멀었어요', '멉니다'],
    ['힘들다', '힘들어요', '힘들었어요', '힘듭니다'],
  ])('ㄹ stem %s → %s, %s, %s', (...row) => expectForms(row));

  it('explains the irregular rules', () => {
    expect(engine.conjugate(word('춥다'), 'present')?.rule).toContain('ㅂ becomes 우');
    expect(engine.conjugate(word('듣다'), 'present')?.rule).toContain('ㄷ becomes ㄹ');
    expect(engine.conjugate(word('낫다'), 'present')?.rule).toContain('ㅅ drops');
    expect(engine.conjugate(word('모르다'), 'present')?.rule).toContain('르 becomes ㄹ + 라');
    expect(engine.conjugate(word('살다'), 'formal')?.rule).toBe('ㄹ stem: ㄹ drops before ㅂ, add ㅂ니다 → 삽니다');
  });
});

describe('Korean conjugation: negative and want', () => {
  it.each([
    ['먹다', '안 먹어요'],
    ['가다', '안 가요'],
    ['춥다', '안 추워요'],
    ['피곤하다', '안 피곤해요'],
    ['좋아하다', '안 좋아해요'],
    ['하다', '안 해요'],
    ['공부하다', '공부 안 해요'],
    ['일하다', '일 안 해요'],
    ['운동하다', '운동 안 해요'],
    ['되다', '안 돼요'],
  ])('%s → %s', (dict, negative) => {
    expect(engine.conjugate(word(dict), 'negative')?.written).toBe(negative);
  });

  it('also accepts 안 before a noun + 하다 verb', () => {
    expect(engine.conjugate(word('공부하다'), 'negative')?.accepted).toContain('안 공부해요');
  });

  it.each(['있다', '없다', '알다', '모르다', '재미있다', '잘하다', '시작되다'])('%s has no 안 negative', (dict) => {
    expect(engine.conjugate(word(dict), 'negative')).toBeNull();
  });

  it.each([
    ['먹다', '먹고 싶어요'],
    ['살다', '살고 싶어요'],
    ['듣다', '듣고 싶어요'],
    ['돕다', '돕고 싶어요'],
    ['공부하다', '공부하고 싶어요'],
    ['알다', '알고 싶어요'],
    ['헤어지다', '헤어지고 싶어요'],
  ])('%s → %s', (dict, want) => {
    expect(engine.conjugate(word(dict), 'want')?.written).toBe(want);
  });

  it.each(['춥다', '피곤하다', '있다', '모르다', '시작되다', '커지다', '죽다'])('%s has no want form', (dict) => {
    expect(engine.conjugate(word(dict), 'want')).toBeNull();
  });
});

describe('Korean conjugation: what is left out', () => {
  it('does not guess ㅂ, ㄷ, ㅅ or ㅎ stems that are not in the checked lists', () => {
    expect(classifyKo({ id: 't-2', w: '업다', r: '업다', m: 'to carry on the back', level: 3 })).toEqual({
      ok: false, reason: expect.stringContaining('ㅂ stem'),
    });
    expect(classifyKo({ id: 't-4', w: '긋다', r: '긋다', m: 'to draw (a line)', level: 3 })).toEqual({
      ok: false, reason: expect.stringContaining('ㅅ stem'),
    });
  });

  it('lists irregular and special words as excluded, with reasons', () => {
    const excluded = new Map(engine.excluded.map((e) => [e.word, e.reason]));
    expect(excluded.get('빨갛다')).toMatch(/ㅎ irregular/);
    expect(excluded.get('아니다')).toBeDefined();
    expect(excluded.get('않다')).toMatch(/helper/);
    expect(excluded.get('계시다')).toMatch(/honorific/);
    expect(excluded.get('이르다')).toMatch(/러 irregular/);
    expect(engine.words.some((w) => w.word === '빨갛다')).toBe(false);
  });

  it('ignores nouns and phrases', () => {
    expect(classifyKo({ id: 't-5', w: '학교', r: '학교', m: 'school', level: 1 })).toBeNull();
    expect(classifyKo({ id: 't-6', w: '배가 고프다', r: '배가 고프다', m: 'to be hungry', level: 1 })).toBeNull();
  });
});

describe('Korean conjugation: the whole list', () => {
  it('has plenty of verbs and adjectives to drill', () => {
    expect(engine.words.filter((w) => w.kind === 'verb').length).toBeGreaterThan(400);
    expect(engine.words.filter((w) => w.kind === 'adjective').length).toBeGreaterThan(100);
  });

  it('gives every form in Hangul, with a rule that ends in the answer', () => {
    for (const w of engine.words) {
      for (const f of engine.forms.filter((form) => form.kinds.includes(w.kind))) {
        const out = engine.conjugate(w, f.id);
        if (!out) continue;
        expect(out.written, `${w.word} ${f.id}`).toMatch(/^[가-힣 ]+$/);
        expect(out.rule.endsWith(`→ ${out.written}`), `${w.word} ${f.id}`).toBe(true);
      }
    }
  });

  it('offers at least three wrong choices that are never a right answer', () => {
    const squash = (s: string) => s.replace(/\s+/g, '');
    for (const w of engine.words) {
      for (const f of engine.forms.filter((form) => form.kinds.includes(w.kind))) {
        const out = engine.conjugate(w, f.id);
        if (!out) continue;
        const wrong = engine.distractors(w, f.id);
        expect(wrong.length, `${w.word} ${f.id}`).toBeGreaterThanOrEqual(3);
        const right = new Set(out.accepted.map(squash));
        for (const d of wrong) expect(right.has(squash(d)), `${w.word} ${f.id}: ${d}`).toBe(false);
      }
    }
  });

  it('puts the classic mistakes among the choices', () => {
    expect(engine.distractors(word('먹다'), 'present')).toContain('먹아요');
    expect(engine.distractors(word('듣다'), 'present')).toContain('듣어요');
    expect(engine.distractors(word('춥다'), 'present')).toContain('춥어요');
    expect(engine.distractors(word('모르다'), 'present')).toContain('모르아요');
    expect(engine.distractors(word('살다'), 'formal')).toContain('살습니다');
  });
});
