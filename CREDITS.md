# Credits & licenses

This app's own code is MIT-licensed. Bundled data keeps its original license; data under
CC BY-SA is redistributed under the same license (the files in `src/data/` derived from it).

## Japanese (`src/data/ja/`)

| Data | Source | License |
|---|---|---|
| Stroke order for kana and kanji (`strokes.json`) | [KanjiVG](https://kanjivg.tagaini.net) © 2009–2026 Ulrich Apel and contributors | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| Kanji meanings and on/kun readings (`kanji.json`) | KANJIDIC2 © [Electronic Dictionary Research and Development Group](https://www.edrdg.org/edrdg/licence.html), via [davidluzgouveia/kanji-data](https://github.com/davidluzgouveia/kanji-data) (MIT) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| JLPT level assignments | Jonathan Waller's JLPT resources, [tanos.co.uk](http://www.tanos.co.uk/jlpt/) | CC BY |
| N5/N4 vocabulary (`vocab.json`) | [open-anki-jlpt-decks](https://github.com/jamsinclair/open-anki-jlpt-decks) (MIT), from Jonathan Waller's lists with JMdict glosses (EDRDG) | CC BY / CC BY-SA 4.0 |
| Example sentences (`vocab-examples.json`), grammar lessons (`grammar.ts`) | Written for this app | MIT |

The kanji example words are vocabulary entries from the list above that contain the kanji.

## Korean (`src/data/ko/`)

| Data | Source | License |
|---|---|---|
| Vocabulary, English glosses, example sentences (`vocab.json`) | [PZDA](https://github.com/munhkuu/pzda) by Undarmaa Munkhtulkhuur | MIT |
| Headwords and difficulty grades | 국립국어원 「한국어 학습용 어휘 목록」 (2003), National Institute of Korean Language | Korea Open Government License (공공누리) Type 1 |
| Grammar lessons (`grammar.ts`), hangul stroke diagrams (`src/languages/ko/strokes.ts`), sound-change rules and romanization (`hangul.ts`) | Written for this app | MIT |

공공누리 notice: 이 저작물은 공공누리 제1유형에 따라 국립국어원의 공공저작물 「한국어 학습용 어휘 목록」(2003)을
이용하였으며, 해당 저작물은 국립국어원 누리집(https://www.korean.go.kr)에서 무료로 내려받을 수 있습니다.

Grade A is treated as TOPIK 1–2 and grade B as TOPIK 3–4. This is an estimate (PZDA's mapping); the
NIKL list has grades, not TOPIK levels.

## Software

- [Tauri](https://tauri.app) (MIT/Apache-2.0), [React](https://react.dev) (MIT), [Vite](https://vite.dev) (MIT)
- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT): FSRS scheduling
- [WanaKana](https://github.com/WaniKani/WanaKana) (MIT): kana conversion
- [whisper.cpp](https://github.com/ggml-org/whisper.cpp) (MIT) and [OpenAI Whisper](https://github.com/openai/whisper) models (MIT). Both are downloaded at runtime and not bundled.
- Noto Sans JP / Noto Sans KR via [Fontsource](https://fontsource.org) (SIL Open Font License 1.1)
