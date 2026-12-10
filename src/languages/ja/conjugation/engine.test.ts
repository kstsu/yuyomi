import { describe, expect, it } from 'vitest';
import { VOCAB } from '../content';
import type { DrillWord } from '../../../features/conjugation/types';
import { buildJaEngine, classifyJa } from './engine';

const engine = buildJaEngine(VOCAB);

function word(written: string): DrillWord {
  const found = engine.words.find((w) => w.word === written);
  if (!found) throw new Error(`${written} is not drillable`);
  return found;
}

/** [dictionary form, form id, expected written answer, expected reading] */
type Row = [string, string, string, string];

describe('Japanese conjugation: ichidan verbs', () => {
  it.each<Row>([
    ['食べる', 'masu', '食べます', 'たべます'],
    ['食べる', 'nai', '食べない', 'たべない'],
    ['食べる', 'ta', '食べた', 'たべた'],
    ['食べる', 'te', '食べて', 'たべて'],
    ['食べる', 'nakatta', '食べなかった', 'たべなかった'],
    ['食べる', 'mashou', '食べましょう', 'たべましょう'],
    ['食べる', 'potential', '食べられる', 'たべられる'],
    ['食べる', 'volitional', '食べよう', 'たべよう'],
    ['見る', 'te', '見て', 'みて'],
    ['起きる', 'nai', '起きない', 'おきない'],
    ['着る', 'ta', '着た', 'きた'],
    ['寝る', 'masu', '寝ます', 'ねます'],
    ['教える', 'te', '教えて', 'おしえて'],
    ['借りる', 'nakatta', '借りなかった', 'かりなかった'],
    ['降りる', 'volitional', '降りよう', 'おりよう'],
    ['出る', 'potential', '出られる', 'でられる'],
    ['閉める', 'mashou', '閉めましょう', 'しめましょう'],
    ['落ちる', 'te', '落ちて', 'おちて'],
  ])('%s, %s → %s', (dict, form, written, reading) => {
    const out = engine.conjugate(word(dict), form);
    expect(out?.written).toBe(written);
    expect(out?.reading).toBe(reading);
    expect(out?.rule).toContain('Ichidan verb: drop る');
  });
});

describe('Japanese conjugation: godan verbs', () => {
  it.each<Row>([
    ['会う', 'masu', '会います', 'あいます'],
    ['会う', 'nai', '会わない', 'あわない'],
    ['会う', 'te', '会って', 'あって'],
    ['会う', 'potential', '会える', 'あえる'],
    ['会う', 'volitional', '会おう', 'あおう'],
    ['買う', 'nakatta', '買わなかった', 'かわなかった'],
    ['使う', 'te', '使って', 'つかって'],
    ['歌う', 'volitional', '歌おう', 'うたおう'],
    ['習う', 'masu', '習います', 'ならいます'],
    ['書く', 'masu', '書きます', 'かきます'],
    ['書く', 'nai', '書かない', 'かかない'],
    ['書く', 'te', '書いて', 'かいて'],
    ['書く', 'ta', '書いた', 'かいた'],
    ['書く', 'potential', '書ける', 'かける'],
    ['書く', 'volitional', '書こう', 'かこう'],
    ['聞く', 'te', '聞いて', 'きいて'],
    ['置く', 'ta', '置いた', 'おいた'],
    ['歩く', 'te', '歩いて', 'あるいて'],
    ['泳ぐ', 'te', '泳いで', 'およいで'],
    ['泳ぐ', 'masu', '泳ぎます', 'およぎます'],
    ['脱ぐ', 'ta', '脱いだ', 'ぬいだ'],
    ['急ぐ', 'te', '急いで', 'いそいで'],
    ['話す', 'te', '話して', 'はなして'],
    ['話す', 'nai', '話さない', 'はなさない'],
    ['話す', 'potential', '話せる', 'はなせる'],
    ['貸す', 'ta', '貸した', 'かした'],
    ['待つ', 'te', '待って', 'まって'],
    ['待つ', 'nai', '待たない', 'またない'],
    ['待つ', 'masu', '待ちます', 'まちます'],
    ['待つ', 'volitional', '待とう', 'まとう'],
    ['持つ', 'ta', '持った', 'もった'],
    ['立つ', 'te', '立って', 'たって'],
    ['死ぬ', 'te', '死んで', 'しんで'],
    ['死ぬ', 'ta', '死んだ', 'しんだ'],
    ['死ぬ', 'nai', '死なない', 'しなない'],
    ['遊ぶ', 'te', '遊んで', 'あそんで'],
    ['遊ぶ', 'nai', '遊ばない', 'あそばない'],
    ['遊ぶ', 'potential', '遊べる', 'あそべる'],
    ['呼ぶ', 'ta', '呼んだ', 'よんだ'],
    ['飲む', 'te', '飲んで', 'のんで'],
    ['飲む', 'ta', '飲んだ', 'のんだ'],
    ['飲む', 'masu', '飲みます', 'のみます'],
    ['飲む', 'volitional', '飲もう', 'のもう'],
    ['読む', 'te', '読んで', 'よんで'],
    ['乗る', 'te', '乗って', 'のって'],
    ['乗る', 'nai', '乗らない', 'のらない'],
    ['分かる', 'masu', '分かります', 'わかります'],
    ['降る', 'te', '降って', 'ふって'],
    ['もらう', 'te', 'もらって', 'もらって'],
  ])('%s, %s → %s', (dict, form, written, reading) => {
    const out = engine.conjugate(word(dict), form);
    expect(out?.written).toBe(written);
    expect(out?.reading).toBe(reading);
    expect(out?.rule).toMatch(/^Godan verb ending in/);
  });

  it.each<Row>([
    ['帰る', 'masu', '帰ります', 'かえります'],
    ['帰る', 'te', '帰って', 'かえって'],
    ['帰る', 'nai', '帰らない', 'かえらない'],
    ['入る', 'te', '入って', 'はいって'],
    ['入る', 'masu', '入ります', 'はいります'],
    ['走る', 'ta', '走った', 'はしった'],
    ['知る', 'te', '知って', 'しって'],
    ['知る', 'nakatta', '知らなかった', 'しらなかった'],
    ['切る', 'te', '切って', 'きって'],
    ['要る', 'nai', '要らない', 'いらない'],
  ])('-iru/-eru godan trap %s, %s → %s', (dict, form, written, reading) => {
    const out = engine.conjugate(word(dict), form);
    expect(out?.written).toBe(written);
    expect(out?.reading).toBe(reading);
    expect(word(dict).group).toBe('Godan verb');
  });

  it('keeps 切る (godan, cut) and 着る (ichidan, wear) apart', () => {
    expect(engine.conjugate(word('切る'), 'te')?.reading).toBe('きって');
    expect(engine.conjugate(word('着る'), 'te')?.reading).toBe('きて');
  });

  it.each<Row>([
    ['行く', 'te', '行って', 'いって'],
    ['行く', 'ta', '行った', 'いった'],
    ['行く', 'masu', '行きます', 'いきます'],
    ['行く', 'nai', '行かない', 'いかない'],
  ])('行く: %s, %s → %s', (dict, form, written, reading) => {
    const out = engine.conjugate(word(dict), form);
    expect(out?.written).toBe(written);
    expect(out?.reading).toBe(reading);
  });

  it('explains the 行く exception', () => {
    expect(engine.conjugate(word('行く'), 'te')?.rule).toContain('行く is the exception');
  });

  it.each<Row>([
    ['在る', 'nai', 'ない', 'ない'],
    ['在る', 'nakatta', 'なかった', 'なかった'],
    ['在る', 'masu', '在ります', 'あります'],
    ['在る', 'te', '在って', 'あって'],
  ])('ある: %s, %s → %s', (dict, form, written, reading) => {
    const out = engine.conjugate(word(dict), form);
    expect(out?.written).toBe(written);
    expect(out?.reading).toBe(reading);
  });
});

describe('Japanese conjugation: irregular verbs', () => {
  it.each<Row>([
    ['する', 'masu', 'します', 'します'],
    ['する', 'nai', 'しない', 'しない'],
    ['する', 'te', 'して', 'して'],
    ['する', 'potential', 'できる', 'できる'],
    ['する', 'volitional', 'しよう', 'しよう'],
    ['勉強する', 'te', '勉強して', 'べんきょうして'],
    ['勉強する', 'potential', '勉強できる', 'べんきょうできる'],
    ['結婚する', 'ta', '結婚した', 'けっこんした'],
    ['散歩する', 'mashou', '散歩しましょう', 'さんぽしましょう'],
    ['運動する', 'masu', '運動します', 'うんどうします'],
    ['来る', 'masu', '来ます', 'きます'],
    ['来る', 'nai', '来ない', 'こない'],
    ['来る', 'ta', '来た', 'きた'],
    ['来る', 'te', '来て', 'きて'],
    ['来る', 'nakatta', '来なかった', 'こなかった'],
    ['来る', 'potential', '来られる', 'こられる'],
    ['来る', 'volitional', '来よう', 'こよう'],
  ])('%s, %s → %s', (dict, form, written, reading) => {
    const out = engine.conjugate(word(dict), form);
    expect(out?.written).toBe(written);
    expect(out?.reading).toBe(reading);
  });

  it('names the class of する and 来る', () => {
    expect(word('する').group).toBe('Irregular verb (する)');
    expect(word('勉強する').group).toBe('Irregular verb (する)');
    expect(word('来る').group).toBe('Irregular verb (来る)');
  });
});

describe('Japanese conjugation: adjectives', () => {
  it.each<Row>([
    ['高い', 'adj-nai', '高くない', 'たかくない'],
    ['高い', 'adj-ta', '高かった', 'たかかった'],
    ['高い', 'adj-nakatta', '高くなかった', 'たかくなかった'],
    ['高い', 'adj-te', '高くて', 'たかくて'],
    ['大きい', 'adj-ta', '大きかった', 'おおきかった'],
    ['いい', 'adj-nai', 'よくない', 'よくない'],
    ['いい', 'adj-ta', 'よかった', 'よかった'],
    ['いい', 'adj-nakatta', 'よくなかった', 'よくなかった'],
    ['いい', 'adj-te', 'よくて', 'よくて'],
    ['静か', 'adj-nai', '静かじゃない', 'しずかじゃない'],
    ['静か', 'adj-ta', '静かだった', 'しずかだった'],
    ['静か', 'adj-nakatta', '静かじゃなかった', 'しずかじゃなかった'],
    ['静か', 'adj-te', '静かで', 'しずかで'],
    ['好き', 'adj-ta', '好きだった', 'すきだった'],
    ['嫌い', 'adj-nai', '嫌いじゃない', 'きらいじゃない'],
    ['綺麗', 'adj-te', '綺麗で', 'きれいで'],
  ])('%s, %s → %s', (dict, form, written, reading) => {
    const out = engine.conjugate(word(dict), form);
    expect(out?.written).toBe(written);
    expect(out?.reading).toBe(reading);
  });

  it('accepts では as well as じゃ for な adjectives', () => {
    expect(engine.conjugate(word('静か'), 'adj-nai')?.accepted).toContain('静かではない');
    expect(engine.conjugate(word('静か'), 'adj-nakatta')?.accepted).toContain('しずかではなかった');
  });

  it('treats 嫌い and 綺麗 as な adjectives even though they end in い', () => {
    expect(word('嫌い').group).toBe('な adjective');
    expect(word('綺麗').group).toBe('な adjective');
    expect(word('いい').group).toBe('い adjective (irregular いい)');
  });

  it('does not give adjectives verb forms, or verbs adjective forms', () => {
    expect(engine.conjugate(word('高い'), 'te')).toBeNull();
    expect(engine.conjugate(word('食べる'), 'adj-nai')).toBeNull();
  });
});

describe('Japanese conjugation: what is left out', () => {
  it.each(['在る', '分かる', '降る', '知る', '死ぬ', 'できる'])('%s has no "let\'s" or potential form', (dict) => {
    expect(engine.conjugate(word(dict), 'mashou')).toBeNull();
    expect(engine.conjugate(word(dict), 'potential')).toBeNull();
    expect(engine.conjugate(word(dict), 'volitional')).toBeNull();
    expect(engine.conjugate(word(dict), 'masu')).not.toBeNull();
  });

  it('drills 開く read ひらく (hold an event) with a "let\'s" form, and 開く read あく without', () => {
    const hiraku = engine.words.find((w) => w.reading === 'ひらく')!;
    const aku = engine.words.find((w) => w.word === '開く' && w.reading === 'あく')!;
    expect(engine.conjugate(hiraku, 'mashou')?.reading).toBe('ひらきましょう');
    expect(engine.conjugate(aku, 'mashou')).toBeNull();
  });

  it('does not guess -iru/-eru verbs that are not in the checked lists', () => {
    expect(classifyJa({ id: 't-1', w: '減る', r: 'へる', m: 'to decrease', level: 4 })).toEqual({
      ok: false, reason: expect.stringContaining('-iru or -eru'),
    });
  });

  it('lists honorific verbs, affixes and phrases as excluded', () => {
    const excluded = new Map(engine.excluded.map((e) => [e.word, e.reason]));
    expect(excluded.get('いらっしゃる')).toMatch(/honorific/);
    expect(excluded.get('召し上がる')).toMatch(/honorific/);
    expect(excluded.get('～始める')).toMatch(/affix/);
    expect(excluded.get('居る')).toBeDefined();
  });

  it('ignores nouns and other words that are not verbs or adjectives', () => {
    expect(engine.words.some((w) => w.word === '雨')).toBe(false);
    expect(classifyJa({ id: 't-2', w: '雨', r: 'あめ', m: 'rain', level: 5 })).toBeNull();
  });

  it('drills each word once (在る and 有る are the same verb)', () => {
    expect(engine.words.filter((w) => w.reading === 'ある')).toHaveLength(1);
  });

  it('fixes old spellings in the list so forms are written right', () => {
    expect(engine.conjugate(word('終わる'), 'masu')?.written).toBe('終わります');
    expect(engine.conjugate(word('楽しむ'), 'te')?.written).toBe('楽しんで');
  });
});

describe('Japanese conjugation: the whole list', () => {
  it('has plenty of verbs and adjectives to drill', () => {
    expect(engine.words.filter((w) => w.kind === 'verb').length).toBeGreaterThan(200);
    expect(engine.words.filter((w) => w.kind === 'adjective').length).toBeGreaterThan(100);
  });

  it('gives every word all its forms in kana, with a rule that ends in the answer', () => {
    for (const w of engine.words) {
      for (const f of engine.forms.filter((form) => form.kinds.includes(w.kind))) {
        const out = engine.conjugate(w, f.id);
        if (!out) continue;
        expect(out.reading, `${w.word} ${f.id}`).toMatch(/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u);
        expect(out.rule.endsWith(out.written) || out.rule.includes(`→ ${out.written}`), `${w.word} ${f.id}`).toBe(true);
      }
    }
  });

  it('offers at least three wrong choices that are never a right answer', () => {
    const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
    for (const w of engine.words) {
      for (const f of engine.forms.filter((form) => form.kinds.includes(w.kind))) {
        const out = engine.conjugate(w, f.id);
        if (!out) continue;
        const wrong = engine.distractors(w, f.id);
        expect(wrong.length, `${w.word} ${f.id}`).toBeGreaterThanOrEqual(3);
        const right = new Set(out.accepted.map(toHira));
        for (const d of wrong) expect(right.has(toHira(d)), `${w.word} ${f.id}: ${d}`).toBe(false);
      }
    }
  });

  it('puts the classic wrong-rule mistakes among the choices', () => {
    expect(engine.distractors(word('帰る'), 'te')).toContain('かえて');
    expect(engine.distractors(word('食べる'), 'nai')).toContain('たべらない');
    expect(engine.distractors(word('行く'), 'te')).toContain('いいて');
    expect(engine.distractors(word('高い'), 'adj-nai')).toContain('たかいじゃない');
  });
});
