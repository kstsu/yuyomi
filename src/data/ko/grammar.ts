/** Beginner Korean grammar lessons (TOPIK I). Written for this app; sentences are simple textbook-style examples. */
import type { GrammarLesson } from '../../languages/types';

export const KO_GRAMMAR: GrammarLesson[] = [
  {
    id: 'ieyo', title: '이에요 / 예요 — "is"', pattern: 'Noun + 이에요 (after a consonant) / 예요 (after a vowel)',
    explanation: 'This is the everyday polite way to say "X is Y". Use 이에요 if the noun ends in a consonant (batchim): 학생이에요. Use 예요 if it ends in a vowel: 의사예요. Like Japanese, the verb comes last.',
    examples: [
      { ja: '저는 학생이에요.', r: 'jeoneun haksaengieyo.', en: 'I am a student.' },
      { ja: '이거는 사과예요.', r: 'igeoneun sagwayeyo.', en: 'This is an apple.' },
    ],
    quiz: [
      { q: '저는 학생＿＿.', answer: '이에요', options: ['이에요', '예요', '을', '는'], en: 'I am a student.' },
      { q: '제 친구는 의사＿＿.', answer: '예요', options: ['예요', '이에요', '가', '를'], en: 'My friend is a doctor.' },
    ],
  },
  {
    id: 'anieyo', title: '아니에요 — "is not"', pattern: 'Noun + 이/가 아니에요',
    explanation: 'To say "X is not Y", mark the noun with 이 (after a consonant) or 가 (after a vowel) and add 아니에요.',
    examples: [
      { ja: '저는 선생님이 아니에요.', r: 'jeoneun seonsaengnimi anieyo.', en: 'I am not a teacher.' },
      { ja: '이건 커피가 아니에요.', r: 'igeon keopiga anieyo.', en: 'This is not coffee.' },
    ],
    quiz: [
      { q: '저는 가수가 ＿＿.', answer: '아니에요', options: ['아니에요', '이에요', '없어요', '있어요'], en: 'I am not a singer.' },
    ],
  },
  {
    id: 'eun-neun', title: '은 / 는 — topic marker', pattern: 'Noun + 은 (after a consonant) / 는 (after a vowel)',
    explanation: '은/는 marks the topic — what the sentence is about ("as for X"). It is also used to contrast: 저는 커피를 마셔요 (as for me, I drink coffee — others may not).',
    examples: [
      { ja: '저는 한국 사람이에요.', r: 'jeoneun hanguk saramieyo.', en: 'I am Korean.' },
      { ja: '오늘은 날씨가 좋아요.', r: 'oneureun nalssiga joayo.', en: 'The weather is nice today.' },
    ],
    quiz: [
      { q: '저＿＿ 학생이에요.', answer: '는', options: ['는', '은', '를', '이'], en: 'I am a student.' },
      { q: '선생님＿＿ 한국 사람이에요.', answer: '은', options: ['은', '는', '가', '를'], en: 'The teacher is Korean.' },
    ],
  },
  {
    id: 'i-ga', title: '이 / 가 — subject marker', pattern: 'Noun + 이 (after a consonant) / 가 (after a vowel)',
    explanation: '이/가 marks the grammatical subject, often new information or the answer to "who/what?". Question words take 이/가: 누가 왔어요? (Who came?). It is also used with 있어요/없어요 and adjectives describing something: 날씨가 좋아요.',
    examples: [
      { ja: '누가 왔어요?', r: 'nuga wasseoyo?', en: 'Who came?' },
      { ja: '시간이 없어요.', r: 'sigani eopseoyo.', en: "I don't have time." },
    ],
    quiz: [
      { q: '비＿＿ 와요.', answer: '가', options: ['가', '이', '를', '은'], en: "It's raining." },
      { q: '돈＿＿ 없어요.', answer: '이', options: ['이', '가', '을', '는'], en: "I don't have money." },
    ],
  },
  {
    id: 'eul-reul', title: '을 / 를 — object marker', pattern: 'Noun + 을 (after a consonant) / 를 (after a vowel)',
    explanation: '을/를 marks the object — the thing an action is done to: 밥을 먹어요 (eat rice/a meal).',
    examples: [
      { ja: '밥을 먹어요.', r: 'babeul meogeoyo.', en: 'I eat (a meal).' },
      { ja: '커피를 마셔요.', r: 'keopireul masyeoyo.', en: 'I drink coffee.' },
    ],
    quiz: [
      { q: '책＿＿ 읽어요.', answer: '을', options: ['을', '를', '이', '에'], en: 'I read a book.' },
      { q: '영화＿＿ 봐요.', answer: '를', options: ['를', '을', '가', '에서'], en: 'I watch a movie.' },
    ],
  },
  {
    id: 'demonstratives', title: '이 / 그 / 저 — this / that', pattern: '이 + noun / 그 + noun / 저 + noun',
    explanation: '이 = this (near me), 그 = that (near you, or something already mentioned), 저 = that over there. 이것/그것/저것 mean "this thing / that thing", shortened in speech to 이거/그거/저거. 어느 = which.',
    examples: [
      { ja: '이거 얼마예요?', r: 'igeo eolmayeyo?', en: 'How much is this?' },
      { ja: '저 사람은 누구예요?', r: 'jeo sarameun nuguyeyo?', en: 'Who is that person over there?' },
    ],
    quiz: [
      { q: '＿＿ 책은 제 책이에요. (this)', answer: '이', options: ['이', '그', '저', '어느'], en: 'This book is my book.' },
    ],
  },
  {
    id: 'itda', title: '있어요 / 없어요 — have, there is', pattern: 'Noun + 이/가 있어요 / 없어요',
    explanation: '있어요 means "there is / I have"; 없어요 means "there isn\'t / I don\'t have". The same verb covers both existence and possession.',
    examples: [
      { ja: '동생이 있어요.', r: 'dongsaengi isseoyo.', en: 'I have a younger sibling.' },
      { ja: '여기에 화장실이 없어요.', r: 'yeogie hwajangsiri eopseoyo.', en: "There isn't a restroom here." },
    ],
    quiz: [
      { q: '시간이 ＿＿. (have)', answer: '있어요', options: ['있어요', '없어요', '이에요', '아니에요'], en: 'I have time.' },
    ],
  },
  {
    id: 'e', title: '에 — to / at / in (place, time)', pattern: 'Place/Time + 에',
    explanation: '에 marks a destination (학교에 가요 = go to school), the place where something exists (집에 있어요 = is at home), and a point in time (세 시에 = at three o\'clock).',
    examples: [
      { ja: '학교에 가요.', r: 'hakgyoe gayo.', en: 'I go to school.' },
      { ja: '아침 일곱 시에 일어나요.', r: 'achim ilgop sie ireonayo.', en: 'I get up at 7 in the morning.' },
    ],
    quiz: [
      { q: '내일 서울＿＿ 가요.', answer: '에', options: ['에', '에서', '을', '는'], en: 'I go to Seoul tomorrow.' },
    ],
  },
  {
    id: 'eseo', title: '에서 — at (place of action), from', pattern: 'Place + 에서 + action verb',
    explanation: '에서 marks where an action happens: 도서관에서 공부해요 (study at the library). It also means "from" a place: 한국에서 왔어요 (I came from Korea). Compare: 에 for existence/destination, 에서 for actions.',
    examples: [
      { ja: '도서관에서 공부해요.', r: 'doseogwaneseo gongbuhaeyo.', en: 'I study at the library.' },
      { ja: '미국에서 왔어요.', r: 'migugeseo wasseoyo.', en: 'I came from the US.' },
    ],
    quiz: [
      { q: '식당＿＿ 밥을 먹어요.', answer: '에서', options: ['에서', '에', '를', '가'], en: 'I eat at a restaurant.' },
      { q: '집＿＿ 있어요.', answer: '에', options: ['에', '에서', '을', '도'], en: "I'm at home." },
    ],
  },
  {
    id: 'ayo-eoyo', title: '아요 / 어요 — polite present tense', pattern: 'Verb stem + 아요 (stem vowel ㅏ/ㅗ) / 어요 (other vowels)',
    explanation: 'Take the dictionary form (가다, 먹다), drop 다 to get the stem (가, 먹). If the last vowel is ㅏ or ㅗ add 아요, otherwise 어요: 먹다 → 먹어요, 살다 → 살아요. Vowels merge: 가 + 아요 → 가요, 오 + 아요 → 와요, 마시 + 어요 → 마셔요. This 해요-style is the normal polite speech you will use most.',
    examples: [
      { ja: '저는 서울에 살아요.', r: 'jeoneun seoure sarayo.', en: 'I live in Seoul.' },
      { ja: '친구가 와요.', r: 'chinguga wayo.', en: 'A friend is coming.' },
    ],
    quiz: [
      { q: '먹다 → 먹＿＿', answer: '어요', options: ['어요', '아요', '해요', '여요'], en: 'eat → (I) eat' },
      { q: '살다 → 살＿＿', answer: '아요', options: ['아요', '어요', '해요', '와요'], en: 'live → (I) live' },
      { q: '가다 → ＿＿', answer: '가요', options: ['가요', '가아요', '거요', '가어요'], en: 'go → (I) go' },
    ],
  },
  {
    id: 'haeyo', title: '하다 → 해요', pattern: 'Noun + 하다 → 해요',
    explanation: 'Many verbs are a noun + 하다 (do): 공부하다 (study), 일하다 (work), 운동하다 (exercise). 하다 is irregular: 하 + 여요 → 해요.',
    examples: [
      { ja: '매일 한국어를 공부해요.', r: 'maeil hangugeoreul gongbuhaeyo.', en: 'I study Korean every day.' },
      { ja: '주말에 운동해요.', r: 'jumare undonghaeyo.', en: 'I exercise on weekends.' },
    ],
    quiz: [
      { q: '일하다 → 일＿＿', answer: '해요', options: ['해요', '하요', '하어요', '했다'], en: 'work → (I) work' },
    ],
  },
  {
    id: 'past', title: '았어요 / 었어요 — past tense', pattern: 'Stem + 았어요 (ㅏ/ㅗ) / 었어요 (others) / 했어요',
    explanation: 'The past follows the same vowel rule as the present: 먹다 → 먹었어요, 살다 → 살았어요, 가다 → 갔어요, 오다 → 왔어요, 하다 → 했어요.',
    examples: [
      { ja: '어제 영화를 봤어요.', r: 'eoje yeonghwareul bwasseoyo.', en: 'I watched a movie yesterday.' },
      { ja: '아침을 먹었어요.', r: 'achimeul meogeosseoyo.', en: 'I ate breakfast.' },
    ],
    quiz: [
      { q: '어제 학교에 ＿＿. (went)', answer: '갔어요', options: ['갔어요', '가요', '갈 거예요', '가었어요'], en: 'I went to school yesterday.' },
      { q: '숙제를 ＿＿. (did)', answer: '했어요', options: ['했어요', '해요', '하었어요', '할 거예요'], en: 'I did my homework.' },
    ],
  },
  {
    id: 'negation', title: '안 / 지 않아요 — not', pattern: '안 + verb / Stem + 지 않아요',
    explanation: 'Two ways to make a verb negative. Short: put 안 before the verb (안 가요 = don\'t go). Long: stem + 지 않아요 (가지 않아요). They mean the same; the long form is a bit more formal. With 하다 verbs, 안 goes before 하다: 공부 안 해요.',
    examples: [
      { ja: '오늘은 학교에 안 가요.', r: 'oneureun hakgyoe an gayo.', en: "I'm not going to school today." },
      { ja: '고기를 먹지 않아요.', r: 'gogireul meokji anayo.', en: "I don't eat meat." },
    ],
    quiz: [
      { q: '커피를 ＿＿ 마셔요.', answer: '안', options: ['안', '못', '지', '도'], en: "I don't drink coffee." },
      { q: '술을 마시＿＿ 않아요.', answer: '지', options: ['지', '고', '안', '서'], en: "I don't drink alcohol." },
    ],
  },
  {
    id: 'go-sipda', title: '고 싶어요 — want to', pattern: 'Verb stem + 고 싶어요',
    explanation: 'Stem + 고 싶어요 = "I want to…". 한국에 가고 싶어요 (I want to go to Korea). For "don\'t want to" use 고 싶지 않아요.',
    examples: [
      { ja: '한국에 가고 싶어요.', r: 'hanguge gago sipeoyo.', en: 'I want to go to Korea.' },
      { ja: '뭐 먹고 싶어요?', r: 'mwo meokgo sipeoyo?', en: 'What do you want to eat?' },
    ],
    quiz: [
      { q: '물을 마시＿＿ 싶어요.', answer: '고', options: ['고', '지', '서', '면'], en: 'I want to drink water.' },
    ],
  },
  {
    id: 'future', title: '(으)ㄹ 거예요 — will (future / plan)', pattern: 'Stem + ㄹ 거예요 (after a vowel) / 을 거예요 (after a consonant)',
    explanation: 'Use this for plans and the future: 내일 공부할 거예요 (I will study tomorrow), 먹을 거예요 (will eat).',
    examples: [
      { ja: '주말에 친구를 만날 거예요.', r: 'jumare chingureul mannal geoyeyo.', en: 'I will meet a friend this weekend.' },
      { ja: '내일 뭐 할 거예요?', r: 'naeil mwo hal geoyeyo?', en: 'What will you do tomorrow?' },
    ],
    quiz: [
      { q: '내일 책을 읽＿＿ 거예요.', answer: '을', options: ['을', 'ㄹ', '고', '어'], en: 'I will read a book tomorrow.' },
    ],
  },
  {
    id: 'go-and', title: '고 — and (then)', pattern: 'Stem + 고, …',
    explanation: 'Stem + 고 joins two clauses: "…and…". 밥을 먹고 공부해요 (I eat and then study). Tense goes on the last verb.',
    examples: [
      { ja: '샤워하고 잤어요.', r: 'syawohago jasseoyo.', en: 'I showered and went to sleep.' },
      { ja: '이 식당은 싸고 맛있어요.', r: 'i sikdangeun ssago masisseoyo.', en: 'This restaurant is cheap and tasty.' },
    ],
    quiz: [
      { q: '숙제를 하＿＿ 게임을 해요.', answer: '고', options: ['고', '지', '도', '를'], en: 'I do my homework and then play games.' },
    ],
  },
  {
    id: 'hago', title: '하고 / 와 / 과 — and, with', pattern: 'Noun + 하고 / 와 (after a vowel) / 과 (after a consonant)',
    explanation: 'All three join nouns ("A and B") or mean "with": 친구하고 = with a friend. 하고 is the most common in speech; 와/과 are more written.',
    examples: [
      { ja: '빵하고 우유를 샀어요.', r: 'ppanghago uyureul sasseoyo.', en: 'I bought bread and milk.' },
      { ja: '친구와 같이 갔어요.', r: 'chinguwa gachi gasseoyo.', en: 'I went together with a friend.' },
    ],
    quiz: [
      { q: '책＿＿ 펜이 있어요.', answer: '과', options: ['과', '와', '를', '에'], en: 'There is a book and a pen.' },
    ],
  },
  {
    id: 'do', title: '도 — also, too', pattern: 'Noun + 도',
    explanation: '도 means "also". It replaces 은/는, 이/가 and 을/를: 저도 학생이에요 (I\'m a student too).',
    examples: [
      { ja: '저도 커피를 좋아해요.', r: 'jeodo keopireul joahaeyo.', en: 'I like coffee too.' },
      { ja: '사과도 샀어요.', r: 'sagwado sasseoyo.', en: 'I bought apples too.' },
    ],
    quiz: [
      { q: '저＿＿ 가고 싶어요.', answer: '도', options: ['도', '는', '가', '를'], en: 'I want to go too.' },
    ],
  },
  {
    id: 'ui', title: '의 — possessive ("\'s")', pattern: 'Noun + 의 + Noun',
    explanation: '의 shows possession: 친구의 가방 (a friend\'s bag). As a particle it is usually pronounced 에. With pronouns it contracts: 저의 → 제 (my), 나의 → 내 (my, casual), 너의 → 네 (your, casual).',
    examples: [
      { ja: '이건 제 가방이에요.', r: 'igeon je gabangieyo.', en: 'This is my bag.' },
      { ja: '선생님의 책이에요.', r: 'seonsaengnimui chaegieyo.', en: "It's the teacher's book." },
    ],
    quiz: [
      { q: '이건 친구＿＿ 우산이에요.', answer: '의', options: ['의', '에', '이', '를'], en: "This is my friend's umbrella." },
    ],
  },
  {
    id: 'numbers', title: 'Numbers: Sino-Korean vs native Korean', pattern: '일, 이, 삼… / 하나, 둘, 셋…',
    explanation: 'Korean has two number systems. Sino-Korean (일 1, 이 2, 삼 3, 사 4, 오 5, 육 6, 칠 7, 팔 8, 구 9, 십 10) is used for dates, money, minutes, phone numbers and floors. Native Korean (하나 1, 둘 2, 셋 3, 넷 4, 다섯 5, 여섯 6, 일곱 7, 여덟 8, 아홉 9, 열 10) is used for counting things, hours and age. Before a counter, 하나→한, 둘→두, 셋→세, 넷→네: 한 개 (one item), 두 시 (2 o\'clock). So "2:30" is 두 시 삼십 분.',
    examples: [
      { ja: '지금 세 시예요.', r: 'jigeum se siyeyo.', en: "It's three o'clock now." },
      { ja: '사과 두 개 주세요.', r: 'sagwa du gae juseyo.', en: 'Two apples, please.' },
      { ja: '만 원이에요.', r: 'man wonieyo.', en: "It's 10,000 won." },
    ],
    quiz: [
      { q: '지금 ＿＿ 시예요. (2 o\'clock)', answer: '두', options: ['두', '이', '둘', '삼'], en: "It's two o'clock." },
      { q: '오늘은 ＿＿월 오일이에요. (March 5)', answer: '삼', options: ['삼', '세', '셋', '석'], en: 'Today is March 5th.' },
      { q: '고양이가 ＿＿ 마리 있어요. (one)', answer: '한', options: ['한', '일', '하나', '첫'], en: 'There is one cat.' },
    ],
  },
  {
    id: 'seyo', title: '(으)세요 — please / honorific', pattern: 'Stem + 세요 (after a vowel) / 으세요 (after a consonant)',
    explanation: '(으)세요 is a polite request: 앉으세요 (please sit), 가세요 (please go). It is also the honorific present tense for talking about someone you respect: 어디 가세요? (Where are you going?) 주세요 = "please give me", the most useful word when shopping.',
    examples: [
      { ja: '여기 앉으세요.', r: 'yeogi anjeuseyo.', en: 'Please sit here.' },
      { ja: '물 좀 주세요.', r: 'mul jom juseyo.', en: 'Some water, please.' },
    ],
    quiz: [
      { q: '천천히 말해 주＿＿.', answer: '세요', options: ['세요', '으세요', '어요', '고'], en: 'Please speak slowly.' },
      { q: '책을 읽＿＿.', answer: '으세요', options: ['으세요', '세요', '어요', '고'], en: 'Please read the book.' },
    ],
  },
  {
    id: 'formal', title: '습니다 / ㅂ니다 — formal polite style', pattern: 'Stem + 습니다 (after a consonant) / ㅂ니다 (after a vowel)',
    explanation: 'The formal polite style is used in news, presentations, the military, customer service and first meetings: 감사합니다, 반갑습니다. Questions end in 습니까 / ㅂ니까. In daily conversation the softer 아요/어요 style is more common; both are polite.',
    examples: [
      { ja: '만나서 반갑습니다.', r: 'mannaseo bangapseumnida.', en: 'Pleased to meet you.' },
      { ja: '저는 회사에 다닙니다.', r: 'jeoneun hoesae danimnida.', en: 'I work at a company.' },
    ],
    quiz: [
      { q: '먹다 → 먹＿＿', answer: '습니다', options: ['습니다', 'ㅂ니다', '어요', '세요'], en: 'eat (formal)' },
      { q: '가다 → ＿＿', answer: '갑니다', options: ['갑니다', '가습니다', '가요다', '갔니다'], en: 'go (formal)' },
    ],
  },
  {
    id: 'ege', title: '에게 / 한테 — to (a person)', pattern: 'Person + 에게 / 한테',
    explanation: 'Use 에게 or 한테 (more casual) for "to" a person or animal: 친구한테 전화해요 (I call my friend). For places use 에.',
    examples: [
      { ja: '동생한테 선물을 줬어요.', r: 'dongsaenghante seonmureul jwosseoyo.', en: 'I gave my younger sibling a present.' },
      { ja: '선생님에게 질문했어요.', r: 'seonsaengnimege jilmunhaesseoyo.', en: 'I asked the teacher a question.' },
    ],
    quiz: [
      { q: '엄마＿＿ 전화했어요.', answer: '한테', options: ['한테', '에서', '를', '에'], en: 'I called my mom.' },
    ],
  },
  {
    id: 'jiman', title: '지만 — but', pattern: 'Stem + 지만, …',
    explanation: 'Stem + 지만 = "…but…": 한국어는 어렵지만 재미있어요 (Korean is difficult but fun).',
    examples: [
      { ja: '한국어는 어렵지만 재미있어요.', r: 'hangugeoneun eoryeopjiman jaemiisseoyo.', en: 'Korean is difficult but fun.' },
      { ja: '비싸지만 샀어요.', r: 'bissajiman sasseoyo.', en: "It was expensive, but I bought it." },
    ],
    quiz: [
      { q: '피곤하＿＿ 운동했어요.', answer: '지만', options: ['지만', '고', '서', '면'], en: 'I was tired, but I exercised.' },
    ],
  },
];
