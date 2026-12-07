/** ~25 N5 grammar lessons. Written for this app; sentences are simple textbook-style examples. */
import type { GrammarLesson } from '../../languages/types';

export const GRAMMAR: GrammarLesson[] = [
  {
    id: 'desu', title: 'X は Y です — "X is Y"', pattern: 'Noun は Noun です',
    explanation: 'です is the polite "is / am / are". は (written with the hiragana "ha" but pronounced "wa") marks the topic: what you are talking about. Japanese puts the verb at the end of the sentence.',
    examples: [
      { ja: 'わたしは がくせいです。', r: 'watashi wa gakusei desu.', en: 'I am a student.' },
      { ja: 'これは ほんです。', r: 'kore wa hon desu.', en: 'This is a book.' },
      { ja: 'たなかさんは せんせいです。', r: 'tanaka-san wa sensei desu.', en: 'Mr./Ms. Tanaka is a teacher.' },
    ],
    quiz: [
      { q: 'わたし＿＿ がくせいです。', answer: 'は', options: ['は', 'を', 'に', 'で'], en: 'I am a student.' },
      { q: 'これは ほん＿＿。', answer: 'です', options: ['です', 'ます', 'か', 'の'], en: 'This is a book.' },
    ],
  },
  {
    id: 'ja-arimasen', title: 'じゃありません — "is not"', pattern: 'Noun じゃありません / ではありません',
    explanation: 'To make です negative, use じゃありません (casual-polite) or ではありません (a bit more formal). Both mean "is not".',
    examples: [
      { ja: 'わたしは せんせいじゃありません。', r: 'watashi wa sensei ja arimasen.', en: 'I am not a teacher.' },
      { ja: 'これは みずではありません。', r: 'kore wa mizu dewa arimasen.', en: 'This is not water.' },
    ],
    quiz: [
      { q: 'わたしは いしゃ＿＿。', answer: 'じゃありません', options: ['じゃありません', 'でした', 'ですか', 'ません'], en: 'I am not a doctor.' },
    ],
  },
  {
    id: 'ka', title: 'か — making questions', pattern: 'Sentence + か',
    explanation: 'Add か to the end of a polite sentence to make it a yes/no question. No question mark is needed in Japanese (but you will often see one).',
    examples: [
      { ja: 'がくせいですか。', r: 'gakusei desu ka.', en: 'Are you a student?' },
      { ja: 'これは なんですか。', r: 'kore wa nan desu ka.', en: 'What is this?' },
    ],
    quiz: [
      { q: 'にほんじんです＿＿。', answer: 'か', options: ['か', 'は', 'が', 'を'], en: 'Are you Japanese?' },
    ],
  },
  {
    id: 'no', title: 'の — possession / linking nouns', pattern: 'Noun の Noun',
    explanation: 'の links two nouns. Most often it means "\'s" (possession): わたしの = my. It can also describe: にほんごの ほん = a Japanese-language book.',
    examples: [
      { ja: 'わたしの ほんです。', r: 'watashi no hon desu.', en: 'It is my book.' },
      { ja: 'にほんごの せんせい', r: 'nihongo no sensei', en: 'a Japanese teacher' },
    ],
    quiz: [
      { q: 'これは わたし＿＿ かばんです。', answer: 'の', options: ['の', 'は', 'を', 'に'], en: 'This is my bag.' },
    ],
  },
  {
    id: 'kosoado', title: 'これ・それ・あれ・どれ — this / that', pattern: 'これ / それ / あれ / どれ',
    explanation: 'これ = this (near me), それ = that (near you), あれ = that over there (far from both), どれ = which one? Before a noun use この / その / あの / どの: この ほん = this book.',
    examples: [
      { ja: 'それは なんですか。', r: 'sore wa nan desu ka.', en: 'What is that?' },
      { ja: 'あの ひとは だれですか。', r: 'ano hito wa dare desu ka.', en: 'Who is that person?' },
    ],
    quiz: [
      { q: '＿＿ ほんは わたしのです。', answer: 'この', options: ['この', 'これ', 'ここ', 'こう'], en: 'This book is mine.' },
    ],
  },
  {
    id: 'mo', title: 'も — "also / too"', pattern: 'Noun も',
    explanation: 'も replaces は (or が / を) to mean "also". わたしも がくせいです = I am a student too.',
    examples: [
      { ja: 'わたしも がくせいです。', r: 'watashi mo gakusei desu.', en: 'I am also a student.' },
      { ja: 'ねこも すきです。', r: 'neko mo suki desu.', en: 'I like cats too.' },
    ],
    quiz: [
      { q: 'たなかさんは せんせいです。やまださん＿＿ せんせいです。', answer: 'も', options: ['も', 'は', 'の', 'か'], en: 'Mr. Tanaka is a teacher. Mr. Yamada is also a teacher.' },
    ],
  },
  {
    id: 'masu', title: 'Verb ます form — polite present/future', pattern: 'Verb-ます',
    explanation: 'Polite verbs end in ます. The same form covers present habits and the future: たべます = (I) eat / will eat. Japanese has no separate future tense.',
    examples: [
      { ja: 'まいにち パンを たべます。', r: 'mainichi pan o tabemasu.', en: 'I eat bread every day.' },
      { ja: 'あした がっこうへ いきます。', r: 'ashita gakkou e ikimasu.', en: 'I will go to school tomorrow.' },
    ],
    quiz: [
      { q: 'まいにち コーヒーを のみ＿＿。', answer: 'ます', options: ['ます', 'です', 'ません', 'ました'], en: 'I drink coffee every day.' },
    ],
  },
  {
    id: 'masen', title: 'ません — polite negative', pattern: 'Verb-ません',
    explanation: 'Change ます to ません to say you do not / will not do something.',
    examples: [
      { ja: 'おさけを のみません。', r: 'osake o nomimasen.', en: 'I do not drink alcohol.' },
      { ja: 'あした がっこうへ いきません。', r: 'ashita gakkou e ikimasen.', en: 'I will not go to school tomorrow.' },
    ],
    quiz: [
      { q: 'わたしは にくを たべ＿＿。', answer: 'ません', options: ['ません', 'ます', 'ました', 'です'], en: 'I do not eat meat.' },
    ],
  },
  {
    id: 'mashita', title: 'ました / ませんでした — past', pattern: 'Verb-ました / Verb-ませんでした',
    explanation: 'Past tense: ます → ました (did), ません → ませんでした (did not).',
    examples: [
      { ja: 'きのう えいがを みました。', r: 'kinou eiga o mimashita.', en: 'I watched a movie yesterday.' },
      { ja: 'あさごはんを たべませんでした。', r: 'asagohan o tabemasen deshita.', en: 'I did not eat breakfast.' },
    ],
    quiz: [
      { q: 'きのう ともだちに あい＿＿。', answer: 'ました', options: ['ました', 'ます', 'ません', 'でした'], en: 'I met a friend yesterday.' },
      { q: 'けさ コーヒーを のみ＿＿。', answer: 'ませんでした', options: ['ませんでした', 'ません', 'でした', 'ます'], en: "I didn't drink coffee this morning." },
    ],
  },
  {
    id: 'wo', title: 'を — direct object', pattern: 'Noun を Verb',
    explanation: 'を (pronounced "o") marks the thing the action is done to: パンを たべます = eat bread.',
    examples: [
      { ja: 'みずを のみます。', r: 'mizu o nomimasu.', en: 'I drink water.' },
      { ja: 'ほんを よみます。', r: 'hon o yomimasu.', en: 'I read a book.' },
    ],
    quiz: [
      { q: 'テレビ＿＿ みます。', answer: 'を', options: ['を', 'に', 'へ', 'が'], en: 'I watch TV.' },
    ],
  },
  {
    id: 'ni-e', title: 'に / へ — direction "to"', pattern: 'Place に/へ 行きます・来ます・帰ります',
    explanation: 'With movement verbs (いく go, くる come, かえる return), に or へ marks the destination. へ is pronounced "e".',
    examples: [
      { ja: 'がっこうへ いきます。', r: 'gakkou e ikimasu.', en: 'I go to school.' },
      { ja: 'うちに かえります。', r: 'uchi ni kaerimasu.', en: 'I go home.' },
    ],
    quiz: [
      { q: 'にほん＿＿ いきます。', answer: 'へ', options: ['へ', 'を', 'で', 'が'], en: 'I will go to Japan.' },
    ],
  },
  {
    id: 'ni-time', title: 'に — specific time', pattern: 'Time に Verb',
    explanation: 'Use に after specific times (7じに = at 7 o\'clock, にちようびに = on Sunday). Do NOT use に with relative words like きょう (today), あした (tomorrow), まいにち (every day).',
    examples: [
      { ja: '7じに おきます。', r: 'shichi-ji ni okimasu.', en: 'I get up at 7.' },
      { ja: 'にちようびに テニスを します。', r: 'nichiyoubi ni tenisu o shimasu.', en: 'I play tennis on Sunday.' },
    ],
    quiz: [
      { q: '11じ＿＿ ねます。', answer: 'に', options: ['に', 'を', 'で', 'の'], en: 'I go to bed at 11.' },
    ],
  },
  {
    id: 'de-place', title: 'で — place of action', pattern: 'Place で Verb',
    explanation: 'で marks where an action happens: としょかんで べんきょうします = study at the library. (Compare に, which marks where something exists or where you go.)',
    examples: [
      { ja: 'レストランで ばんごはんを たべます。', r: 'resutoran de bangohan o tabemasu.', en: 'I eat dinner at a restaurant.' },
      { ja: 'こうえんで あそびます。', r: 'kouen de asobimasu.', en: 'I play in the park.' },
    ],
    quiz: [
      { q: 'としょかん＿＿ ほんを よみます。', answer: 'で', options: ['で', 'に', 'へ', 'を'], en: 'I read books at the library.' },
    ],
  },
  {
    id: 'de-means', title: 'で — by means of', pattern: 'Tool/Transport で Verb',
    explanation: 'で also marks the tool or method: でんしゃで いきます = go by train; はしで たべます = eat with chopsticks.',
    examples: [
      { ja: 'バスで がっこうへ いきます。', r: 'basu de gakkou e ikimasu.', en: 'I go to school by bus.' },
      { ja: 'にほんごで はなします。', r: 'nihongo de hanashimasu.', en: 'I speak in Japanese.' },
    ],
    quiz: [
      { q: 'でんしゃ＿＿ かいしゃへ いきます。', answer: 'で', options: ['で', 'を', 'が', 'の'], en: 'I go to the office by train.' },
    ],
  },
  {
    id: 'to', title: 'と — "and" / "with"', pattern: 'Noun と Noun / Person と Verb',
    explanation: 'と joins nouns in a complete list ("A and B") and also means "together with": ともだちと = with a friend.',
    examples: [
      { ja: 'パンと たまごを かいました。', r: 'pan to tamago o kaimashita.', en: 'I bought bread and eggs.' },
      { ja: 'ともだちと えいがを みます。', r: 'tomodachi to eiga o mimasu.', en: 'I watch a movie with a friend.' },
    ],
    quiz: [
      { q: 'かぞく＿＿ りょこうします。', answer: 'と', options: ['と', 'を', 'は', 'か'], en: 'I travel with my family.' },
    ],
  },
  {
    id: 'wa-ga', title: 'は vs が', pattern: 'Topic は … / Subject が …',
    explanation: 'は sets the topic ("as for X…"); が points out the subject, often new information or the answer to "who/what?". Question words like だれ and なに take が, never は: だれが きましたか. が is also used with すき (like), わかる (understand), ある/いる (exist).',
    examples: [
      { ja: 'だれが きましたか。', r: 'dare ga kimashita ka.', en: 'Who came?' },
      { ja: 'わたしは ねこが すきです。', r: 'watashi wa neko ga suki desu.', en: 'I like cats.' },
    ],
    quiz: [
      { q: 'だれ＿＿ きましたか。', answer: 'が', options: ['が', 'は', 'を', 'で'], en: 'Who came?' },
      { q: 'わたしは すし＿＿ すきです。', answer: 'が', options: ['が', 'を', 'に', 'で'], en: 'I like sushi.' },
    ],
  },
  {
    id: 'aru-iru', title: 'あります / います — there is', pattern: 'Place に Thing が あります / Living thing が います',
    explanation: 'あります is for things and plants; います is for people and animals. The place takes に.',
    examples: [
      { ja: 'つくえの うえに ほんが あります。', r: 'tsukue no ue ni hon ga arimasu.', en: 'There is a book on the desk.' },
      { ja: 'にわに いぬが います。', r: 'niwa ni inu ga imasu.', en: 'There is a dog in the garden.' },
    ],
    quiz: [
      { q: 'へやに ねこが ＿＿。', answer: 'います', options: ['います', 'あります', 'です', 'します'], en: 'There is a cat in the room.' },
      { q: 'かばんの なかに さいふが ＿＿。', answer: 'あります', options: ['あります', 'います', 'いきます', 'です'], en: 'There is a wallet in the bag.' },
    ],
  },
  {
    id: 'i-adj', title: 'い-adjectives', pattern: 'Adj-い です / Adj-くないです / Adj-かったです',
    explanation: 'Adjectives ending in い (たかい, おおきい) conjugate themselves: negative たかくない, past たかかった, past negative たかくなかった. Add です to be polite. Exception: いい (good) → よくない, よかった.',
    examples: [
      { ja: 'この ほんは おもしろいです。', r: 'kono hon wa omoshiroi desu.', en: 'This book is interesting.' },
      { ja: 'きのうは さむくなかったです。', r: 'kinou wa samukunakatta desu.', en: "It wasn't cold yesterday." },
    ],
    quiz: [
      { q: 'この りんごは たか＿＿です。(not expensive)', answer: 'くない', options: ['くない', 'じゃない', 'かった', 'い'], en: 'This apple is not expensive.' },
      { q: 'てんきが よ＿＿です。(was good)', answer: 'かった', options: ['かった', 'くない', 'いでした', 'い'], en: 'The weather was good.' },
    ],
  },
  {
    id: 'na-adj', title: 'な-adjectives', pattern: 'Adj です / Adj な Noun / Adj じゃありません',
    explanation: 'な-adjectives (しずか quiet, げんき healthy, きれい pretty, すき liked) behave like nouns: しずかです, しずかじゃありません, しずかでした. Before a noun add な: しずかな まち = a quiet town. Note きれい ends in い but is a な-adjective!',
    examples: [
      { ja: 'この まちは しずかです。', r: 'kono machi wa shizuka desu.', en: 'This town is quiet.' },
      { ja: 'きれいな はなですね。', r: 'kirei na hana desu ne.', en: "What a pretty flower, isn't it?" },
    ],
    quiz: [
      { q: 'しずか＿＿ へやです。', answer: 'な', options: ['な', 'の', 'い', 'く'], en: 'It is a quiet room.' },
    ],
  },
  {
    id: 'te-form', title: 'て-form — linking actions', pattern: 'Verb-て, Verb',
    explanation: 'The て-form links actions in order ("do A and then B"). Group 2 (る-verbs): drop る, add て (たべる → たべて). Group 1 endings: う/つ/る → って, む/ぶ/ぬ → んで, く → いて, ぐ → いで, す → して. Exceptions: いく → いって, する → して, くる → きて.',
    examples: [
      { ja: 'あさ おきて、シャワーを あびます。', r: 'asa okite, shawaa o abimasu.', en: 'In the morning I get up and take a shower.' },
      { ja: 'ほんを よんで、ねました。', r: 'hon o yonde, nemashita.', en: 'I read a book and went to sleep.' },
    ],
    quiz: [
      { q: 'のむ → ＿＿', answer: 'のんで', options: ['のんで', 'のみて', 'のって', 'のいて'], en: 'te-form of "drink"' },
      { q: 'かく → ＿＿', answer: 'かいて', options: ['かいて', 'かって', 'かんで', 'かきて'], en: 'te-form of "write"' },
      { q: 'いく → ＿＿', answer: 'いって', options: ['いって', 'いいて', 'いきて', 'いんで'], en: 'te-form of "go"' },
    ],
  },
  {
    id: 'te-kudasai', title: '～てください — please do', pattern: 'Verb-て ください',
    explanation: 'て-form + ください politely asks someone to do something.',
    examples: [
      { ja: 'ここに なまえを かいてください。', r: 'koko ni namae o kaite kudasai.', en: 'Please write your name here.' },
      { ja: 'ちょっと まってください。', r: 'chotto matte kudasai.', en: 'Please wait a moment.' },
    ],
    quiz: [
      { q: 'もう いちど いって＿＿。', answer: 'ください', options: ['ください', 'います', 'でした', 'たい'], en: 'Please say it once more.' },
    ],
  },
  {
    id: 'te-iru', title: '～ている — ongoing action / state', pattern: 'Verb-て います',
    explanation: 'て-form + いる shows an action in progress (たべています = am eating) or a continuing state (すんでいます = live (in); けっこんしています = am married).',
    examples: [
      { ja: 'いま テレビを みています。', r: 'ima terebi o mite imasu.', en: 'I am watching TV now.' },
      { ja: 'とうきょうに すんでいます。', r: 'toukyou ni sunde imasu.', en: 'I live in Tokyo.' },
    ],
    quiz: [
      { q: 'いま あめが ふって＿＿。', answer: 'います', options: ['います', 'あります', 'ください', 'です'], en: 'It is raining now.' },
    ],
  },
  {
    id: 'te-mo-ii', title: '～てもいいです — permission', pattern: 'Verb-て も いいですか',
    explanation: 'て-form + もいいです = "it\'s OK to…". As a question it asks for permission: しゃしんを とってもいいですか = May I take a photo?',
    examples: [
      { ja: 'ここで しゃしんを とってもいいですか。', r: 'koko de shashin o tottemo ii desu ka.', en: 'May I take photos here?' },
      { ja: 'まどを あけてもいいですよ。', r: 'mado o aketemo ii desu yo.', en: 'You may open the window.' },
    ],
    quiz: [
      { q: 'はいっ＿＿ いいですか。', answer: 'ても', options: ['ても', 'ては', 'たい', 'たら'], en: 'May I come in?' },
    ],
  },
  {
    id: 'tai', title: '～たい — want to', pattern: 'Verb-stem たい です',
    explanation: 'Replace ます with たい to say what you want to do: たべます → たべたいです (I want to eat). たい conjugates like an い-adjective: たべたくないです (don\'t want to eat).',
    examples: [
      { ja: 'にほんへ いきたいです。', r: 'nihon e ikitai desu.', en: 'I want to go to Japan.' },
      { ja: 'きょうは なにも したくないです。', r: 'kyou wa nani mo shitakunai desu.', en: "I don't want to do anything today." },
    ],
    quiz: [
      { q: 'すしを たべ＿＿です。', answer: 'たい', options: ['たい', 'ます', 'て', 'ない'], en: 'I want to eat sushi.' },
    ],
  },
  {
    id: 'mashou', title: '～ましょう / ～ませんか — let\'s / won\'t you?', pattern: 'Verb-ましょう / Verb-ませんか',
    explanation: 'ましょう = "let\'s…". ませんか is a polite invitation: "won\'t you … (with me)?".',
    examples: [
      { ja: 'いっしょに たべましょう。', r: 'issho ni tabemashou.', en: "Let's eat together." },
      { ja: 'こんど えいがを みませんか。', r: 'kondo eiga o mimasen ka.', en: "Would you like to see a movie sometime?" },
    ],
    quiz: [
      { q: 'じゃあ、いき＿＿。', answer: 'ましょう', options: ['ましょう', 'ません', 'たい', 'ました'], en: "Well then, let's go." },
    ],
  },
  {
    id: 'kara-made', title: 'から / まで — from / until', pattern: 'A から B まで',
    explanation: 'から = from (a time or place), まで = until / as far as.',
    examples: [
      { ja: 'ぎんこうは 9じから 3じまでです。', r: 'ginkou wa ku-ji kara san-ji made desu.', en: 'The bank is open from 9 to 3.' },
      { ja: 'うちから えきまで あるきます。', r: 'uchi kara eki made arukimasu.', en: 'I walk from home to the station.' },
    ],
    quiz: [
      { q: 'しごとは 9じ＿＿ 5じまでです。', answer: 'から', options: ['から', 'まで', 'に', 'で'], en: 'Work is from 9 to 5.' },
    ],
  },
  {
    id: 'ne-yo', title: 'ね / よ — sentence-ending particles', pattern: 'Sentence + ね / よ',
    explanation: 'ね seeks agreement ("…, isn\'t it?"). よ adds emphasis or tells the listener something new ("…, you know!").',
    examples: [
      { ja: 'いい てんきですね。', r: 'ii tenki desu ne.', en: "Nice weather, isn't it?" },
      { ja: 'この みせは やすいですよ。', r: 'kono mise wa yasui desu yo.', en: 'This shop is cheap, you know.' },
    ],
    quiz: [
      { q: 'さむいです＿＿。(seeking agreement)', answer: 'ね', options: ['ね', 'よ', 'か', 'を'], en: "It's cold, isn't it?" },
    ],
  },
];
