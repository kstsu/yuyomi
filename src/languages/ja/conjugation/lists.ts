/**
 * Hand-checked word classes for the Japanese conjugation drills (written for this app).
 *
 * The vocabulary list (JLPT N5/N4 from open-anki-jlpt-decks) has no part-of-speech data, so verbs are found by
 * their English gloss ("to ...") and reading, and classified by their ending. Endings that can belong to two
 * classes are only drilled when the word is listed here; anything else is left out rather than guessed.
 * Keys are the written form as it appears in src/data/ja/vocab.json (after WRITTEN_FIXES).
 */

/** Verbs ending in -iru or -eru that are ichidan (drop る). Checked one by one against a dictionary. */
export const ICHIDAN_IRU_ERU: ReadonlySet<string> = new Set([
  '開ける', '上げる', '浴びる', '入れる', '生まれる', '起きる', '教える', '覚える', '降りる', '掛ける', 'かける',
  '借りる', '消える', '着る', '答える', '閉める', '締める', '食べる', '疲れる', 'つける', '勤める', '出かける', 'できる',
  '出る', '並べる', '寝る', '晴れる', '見せる', '見る', '忘れる', '生きる', '聞こえる', '比べる', '建てる', '過ぎる',
  '止める', '壊れる', '揺れる', '落ちる', '迎える', '捕まえる', '逃げる', '投げる', '受ける', '間違える', '足りる',
  '痩せる', '決める', '調べる', '捨てる', '知らせる', '始める', '立てる', 'くれる', '漬ける', '増える', '届ける',
  '育てる', '連れる', '片付ける', '暮れる', '変える', '見える', '折れる', '伝える', 'あげる', '尋ねる', '負ける',
  '見つける', '下りる', '似る', '慣れる', '褒める', '遅れる', '集める', '焼ける', '冷える', '続ける', '割れる',
  'いじめる', '濡れる', '倒れる', '考える', '植える', '汚れる', '取り替える', '訪ねる', '下げる', '乗り換える', '別れる',
]);

/** Verbs that end in -iru or -eru but are godan (帰る → 帰ります). The classic trap list. */
export const GODAN_IRU_ERU: ReadonlySet<string> = new Set(['要る', '帰る', '切る', '知る', '入る', '走る', '滑る']);

/** Verbs whose English gloss does not start with "to", found by reading the list. */
export const EXTRA_VERBS: ReadonlySet<string> = new Set(['かかる', '始まる', '捨てる']);

/** Honorific and humble verbs: special forms and special use, so they are not drilled. */
export const KEIGO: ReadonlySet<string> = new Set([
  'いらっしゃる', 'なさる', 'おっしゃる', 'くださる', '致す', '申す', '参る', 'おる', '伺う', 'うかがう', '召し上がる',
  '申し上げる', '差し上げる', 'おいでになる', 'いただく', '頂く', '拝見する', '承知する',
]);

/** Other verbs left out on purpose, with the reason. */
export const SKIPPED_VERBS: Readonly<Record<string, string>> = {
  居る: 'the list glosses it as humble; plain いる is usually written in kana',
};

/**
 * Old or shortened spellings in the list, fixed so the conjugated forms are written correctly
 * (落る would give 落ます instead of 落ちます). Keyed by "written|reading".
 */
export const WRITTEN_FIXES: Readonly<Record<string, string>> = {
  '落る|おちる': '落ちる',
  '終る|おわる': '終わる',
  '曲る|まがる': '曲がる',
  '楽む|たのしむ': '楽しむ',
  '落す|おとす': '落とす',
  '下る|さがる': '下がる',
  '堅; 硬; 固い|かたい': '固い',
};

/**
 * Verbs that describe what happens rather than what someone does (it rains, it breaks, I can hear). Their
 * "let's", volitional and potential forms are not natural, so only the other forms are drilled.
 * A "written|reading" key picks one reading of a spelling (開く is あく here, not ひらく).
 */
export const NON_VOLITIONAL: ReadonlySet<string> = new Set([
  '在る', '有る', '要る', '分かる', 'できる', '見える', '聞こえる', '困る', '曇る', '降る', '咲く', '鳴く', '鳴る', '光る', '沸く',
  '乾く', '治る', '直る', '空く', '決まる', '始まる', '止む', '見つかる', '続く', '点く', '済む', '込む', 'かかる', '違う',
  '閉まる', '無くなる', '亡くなる', '驚く', '太る', '生まれる', '疲れる', '晴れる', '過ぎる', '壊れる', '揺れる', '落ちる',
  '足りる', '増える', '暮れる', '折れる', '似る', '遅れる', '焼ける', '冷える', '割れる', '濡れる', '倒れる', '汚れる',
  '消える', 'くれる', 'びっくりする', '故障する', 'けがする', '心配する', '開く|あく', '知る', '死ぬ',
]);

/** い adjectives in the list (checked by hand: nouns such as 匂い or お祝い, and 嫌い, a な adjective, are not here). */
export const I_ADJECTIVES: ReadonlySet<string> = new Set([
  '青い', '赤い', '明るい', '暖かい', '新しい', '暑い', '熱い', '厚い', '危ない', '甘い', '忙しい', '痛い', '薄い', 'うるさい',
  '美味しい', '多い', '大きい', '遅い', '重い', '面白い', '辛い', '軽い', '可愛い', '黄色い', '汚い', '暗い', '黒い', '寒い',
  '白い', '少ない', '涼しい', '狭い', '高い', '楽しい', '小さい', '近い', 'つまらない', '冷たい', '強い', '遠い', '長い',
  '温い', '早い', '速い', '低い', '広い', '太い', '古い', '欲しい', '細い', 'まずい', '丸い', '短い', '難しい', '易しい',
  '安い', '弱い', '若い', '悪い', '苦い', '柔らかい', '厳しい', '深い', '悲しい', '浅い', '怖い', '恥ずかしい', '美しい',
  '素晴らしい', 'おかしい', '細かい', '珍しい', '寂しい', '凄い', 'ひどい', 'うまい', '正しい', '固い', '眠い', '優しい', '嬉しい',
]);

/** いい and its compounds use the stem よ (よくない, よかった). */
export const II_ADJECTIVES: ReadonlySet<string> = new Set(['いい']);

/**
 * な adjectives in the list. Words that are mostly nouns or adverbs in use (結構, 確か, 失礼, 色々) are left out.
 */
export const NA_ADJECTIVES: ReadonlySet<string> = new Set([
  '綺麗', '静か', '有名', '元気', '便利', '不便', '親切', '簡単', '大切', '丈夫', '大丈夫', '嫌い', '好き', '大好き', '上手',
  '下手', '暇', 'にぎやか', '大変', '同じ', '安全', '危険', '必要', '自由', '特別', '普通', '複雑', '適当', '熱心', '真面目',
  '無理', '十分', '大事', '盛ん', '丁寧', '邪魔', '変', 'だめ', '嫌',
]);
