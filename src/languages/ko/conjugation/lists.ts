/**
 * Hand-checked word classes for the Korean conjugation drills (written for this app).
 *
 * The vocabulary list has no part-of-speech data. Verbs and adjectives are the entries that end in 다 and have an
 * English gloss starting with "to". Stems ending in ㅂ, ㄷ, ㅅ and ㅎ can be regular or irregular, so those are
 * only drilled when they are listed here; anything else is left out rather than guessed.
 */

/** ㅂ irregular: ㅂ becomes 우 before a vowel (고맙다 → 고마워요). */
export const B_IRREGULAR: ReadonlySet<string> = new Set([
  '고맙다', '반갑다', '맵다', '춥다', '덥다', '돕다', '어렵다', '쉽다', '가깝다', '뜨겁다', '가볍다', '무겁다', '아름답다',
  '즐겁다', '무섭다', '놀랍다', '부끄럽다', '부럽다', '안타깝다', '자랑스럽다', '외롭다', '괴롭다', '밉다', '그립다',
  '걱정스럽다', '사랑스럽다', '조심스럽다', '굽다', '싱겁다', '자유롭다', '눕다', '줍다', '자연스럽다', '부드럽다', '곱다',
  '어둡다', '차갑다', '귀엽다', '두껍다', '더럽다', '시끄럽다',
]);
/** The two ㅂ irregulars that take 와 instead of 워. */
export const B_TO_WA: ReadonlySet<string> = new Set(['돕다', '곱다']);
/** ㅂ stems that stay regular (잡다 → 잡아요). */
export const B_REGULAR: ReadonlySet<string> = new Set(['잡다', '입다', '뽑다', '집다', '뒤집다', '씹다', '갈아입다', '좁다']);

/** ㄷ irregular: ㄷ becomes ㄹ before a vowel (듣다 → 들어요). 묻다 here is "to ask". */
export const D_IRREGULAR: ReadonlySet<string> = new Set(['걷다', '듣다', '묻다', '알아듣다', '싣다']);
export const D_REGULAR: ReadonlySet<string> = new Set(['받다', '닫다', '믿다', '쏟다', '뻗다', '얻다']);

/** ㅅ irregular: ㅅ drops before a vowel (낫다 → 나아요). */
export const S_IRREGULAR: ReadonlySet<string> = new Set(['낫다', '붓다', '짓다', '젓다']);
export const S_REGULAR: ReadonlySet<string> = new Set(['씻다', '벗다', '웃다']);

/** ㅎ stems that stay regular (좋다 → 좋아요). The ㅎ irregular colour words (빨갛다 → 빨개요) are not drilled. */
export const H_REGULAR: ReadonlySet<string> = new Set([
  '놓다', '넣다', '좋다', '낳다', '사이좋다', '내놓다', '쌓다', '올려놓다', '내려놓다', '닿다',
]);
/** 놓다 and its compounds also shorten 놓아 to 놔. */
export const NOH_SHORT: ReadonlySet<string> = new Set(['놓다', '내놓다', '올려놓다', '내려놓다']);

/** 르 stems that follow the ㅡ rule instead of the 르 irregular (따르다 → 따라요). */
export const REU_REGULAR: ReadonlySet<string> = new Set(['따르다', '들르다']);

/** Words left out on purpose, with the reason. */
export const SKIPPED: Readonly<Record<string, string>> = {
  아니다: 'the negative of 이다, with its own pattern (아니에요)',
  안녕하다: 'used as the greeting 안녕하세요, not conjugated freely',
  계시다: 'honorific verb, already polite',
  잡수시다: 'honorific verb, already polite',
  주무시다: 'honorific verb, already polite',
  뵙다: 'humble verb with special use',
  뵈다: 'humble verb with special use',
  여쭈다: 'humble verb with special use',
  말씀하다: 'honorific verb, used as 말씀하세요',
  않다: 'helper verb, used after another verb (-지 않다)',
  말다: 'helper verb, used after another verb (-지 말다)',
  싶다: 'helper verb, used after another verb (-고 싶다)',
  수많다: 'only used before a noun (수많은)',
  어쩌다: 'mostly used as an adverb (어쩌다가)',
  어떠하다: 'written form of 어떻다',
  이러하다: 'written form of 이렇다',
  그러하다: 'written form of 그렇다',
  어떡하다: 'only used in fixed phrases (어떡해요)',
  의하다: 'only used in fixed patterns (에 의하면)',
  관하다: 'only used in fixed patterns (에 관해)',
  대하다: 'mostly used in fixed patterns (에 대해)',
  위하다: 'mostly used in fixed patterns (을 위해)',
  데리다: 'only used as 데리고 or 데려 before 가다 or 오다',
  이르다: '러 irregular (이르러요), rare',
  푸르다: '러 irregular (푸르러요), rare',
  희다: 'stem vowel ㅢ, rare',
};

/** Words without a natural plain negative with 안 (있다 → 없다, 알다 → 모르다) or where 안 goes elsewhere (배 안 고파요). */
export const NO_NEGATIVE: ReadonlySet<string> = new Set([
  '있다', '없다', '맛있다', '맛없다', '재미있다', '재미없다', '멋있다', '틀림없다', '소용없다', '알다', '모르다',
  '못하다', '잘하다', '잘못하다', '안되다', '잘되다', '잘못되다', '오래되다', '잘살다', '사이좋다', '배고프다', '배부르다',
  '밤새다', '밤늦다', '화나다', '생각나다', '기억나다', '소문나다', '춤추다', '꿈꾸다', '잠자다', '잠들다', '병들다',
  '다하다', '그만하다', '계속하다', '한잔하다', '답하다', '잘생기다', '미안하다', '죄송하다', '감사하다', '실례하다',
]);

/** 하다 verbs with a one-syllable noun that take 안 between noun and 하다 (말 안 해요). */
export const HADA_ONE_SYLLABLE_NOUN: ReadonlySet<string> = new Set(['일하다', '말하다']);

/** Glossed "to be ..." but verbs in Korean (늦다 → 늦는다). */
export const VERBS_GLOSSED_AS_BE: ReadonlySet<string> = new Set([
  '늦다', '틀리다', '모자라다', '잘생기다', '잘하다', '못하다', '감사하다', '실례하다', '긴장하다', '조심하다', '담당하다',
  '활동하다', '유행하다', '앓다', '그만하다', '잘살다', '입원하다', '당황하다', '만족하다', '염려하다', '위치하다',
]);
/** Adjectives whose gloss does not start with "to be". */
export const ADJECTIVES_GLOSSED_OTHERWISE: ReadonlySet<string> = new Set(['아프다', '싫다', '그립다', '맛없다', '서투르다', '답답하다', '어색하다', '사이좋다']);

/** Verbs whose "I want to" form is odd or unkind to drill: things that happen to you rather than things you do. */
export const NO_WANT: ReadonlySet<string> = new Set([
  '있다', '없다', '죽다', '잃다', '늙다', '다치다', '썩다', '병들다', '미치다', '모르다', '지치다', '생기다', '틀리다', '늦다',
  '익다', '식다', '앓다', '끓다', '얼다', '젖다', '떨리다', '넘치다', '나다', '끝나다', '남다', '늘다', '줄다', '피다', '끼다',
  '열리다', '놀라다', '화나다', '생각나다', '기억나다', '소문나다', '걸리다', '들리다', '들려오다', '흘러가다', '흘러나오다',
  '생겨나다', '늘어나다', '쌓이다', '섞이다', '놓이다', '담기다', '풀리다', '울리다', '잡히다', '먹히다', '읽히다', '쓰이다',
  '불리다', '팔리다', '막히다', '닫히다', '보이다', '바뀌다', '뛰다', '사라지다', '모자라다', '잘생기다', '태어나다', '잃어버리다',
  '잊어버리다', '닿다', '마르다', '흐르다', '떠오르다', '오래되다', '안되다', '잘되다', '잘못되다', '못하다',
  '잘못하다', '자라다', '자라나다', '나타나다', '싫어하다', '미워하다', '슬퍼하다', '발생하다', '발달하다', '속하다',
  '관련하다', '의미하다', '상하다', '지다', '찌다', '그치다', '실패하다', '놓치다', '흘리다', '죽이다', '졸다', '떨어뜨리다',
  '부딪치다', '떨다', '통하다', '변하다', '변화하다', '포함하다', '빠지다',
  '긴장하다', '감사하다', '실례하다', '유행하다', '당황하다', '염려하다', '위치하다',
]);
/** -어지다 verbs ("to become") have no want form, except these, which are things people choose to do. */
export const WANT_OK_EOJIDA: ReadonlySet<string> = new Set(['헤어지다']);
