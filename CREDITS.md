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
| Extra words for Look up (`lookup.tsv`) | JMdict © [Electronic Dictionary Research and Development Group](https://www.edrdg.org/edrdg/licence.html), the common words, via [scriptin/jmdict-simplified](https://github.com/scriptin/jmdict-simplified). Shortened and rebuilt by `scripts/build-lookup.mjs`, which adds a few words written for this app. | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Pitch accent positions (`pitch.json`) | [UniDic](https://clrd.ninjal.ac.jp/unidic/) for Contemporary Written Japanese 3.1.0, accent type (`aType`) of the lexicon. Copyright (c) 2011-2021, The UniDic Consortium. Only the entries for this app's vocabulary are kept, rebuilt by `scripts/build-pitch.mjs`. | BSD 3-clause (UniDic is tri-licensed GPL v2 / LGPL v2.1 / BSD; the BSD option is used). Full text: [`src/data/ja/LICENSE-unidic.txt`](src/data/ja/LICENSE-unidic.txt) |
| Example sentences (`vocab-examples.json`), grammar lessons (`grammar.ts`) | Written for this app | MIT |
| Conjugation rules and checked verb and adjective lists (`src/languages/ja/conjugation/`) | Written for this app | MIT |
| Graded reading stories and their translations (`stories.json`) | Written for this app, using only words of the N5/N4 list above (stories store word ids, not glosses) | MIT |

The kanji example words are vocabulary entries from the list above that contain the kanji.

## Korean (`src/data/ko/`)

| Data | Source | License |
|---|---|---|
| Vocabulary, English glosses, example sentences (`vocab.json`) | [PZDA](https://github.com/munhkuu/pzda) by Undarmaa Munkhtulkhuur | MIT |
| Headwords and difficulty grades | 국립국어원 「한국어 학습용 어휘 목록」 (2003), National Institute of Korean Language | Korea Open Government License (공공누리) Type 1 |
| Everyday expressions for Look up (`lookup.tsv`) | Written for this app | MIT |
| Grammar lessons (`grammar.ts`), hangul stroke diagrams (`src/languages/ko/strokes.ts`), sound-change rules and romanization (`hangul.ts`) | Written for this app | MIT |
| Romanization-to-Hangul typing converter (`src/languages/ko/romanInput.ts`) | Written for this app | MIT |
| Conjugation rules and checked verb and adjective lists (`src/languages/ko/conjugation/`) | Written for this app | MIT |
| Graded reading stories and their translations (`stories.json`) | Written for this app, using only words of the list above (stories store word ids, not glosses) | MIT |

공공누리 notice: 이 저작물은 공공누리 제1유형에 따라 국립국어원의 공공저작물 「한국어 학습용 어휘 목록」(2003)을
이용하였으며, 해당 저작물은 국립국어원 누리집(https://www.korean.go.kr)에서 무료로 내려받을 수 있습니다.

Grade A is treated as TOPIK 1–2 and grade B as TOPIK 3–4. This is an estimate (PZDA's mapping); the
NIKL list has grades, not TOPIK levels.

## Pinned upstream versions (`scripts/build-data.mjs`)

The data scripts download from fixed commits, so a rebuild gives the same data:

| Source | Commit |
|---|---|
| [munhkuu/pzda](https://github.com/munhkuu/pzda) | `261e8ae808b743c64a29f43ec91d586ea655a4c6` |
| [davidluzgouveia/kanji-data](https://github.com/davidluzgouveia/kanji-data) | `00fd7079c3890f430759536f91aa5e854ec0ca4f` |
| [jamsinclair/open-anki-jlpt-decks](https://github.com/jamsinclair/open-anki-jlpt-decks) | `1ad66734417aca9dbcca6b2d5ee440cb13ab3ba0` |
| [KanjiVG/kanjivg](https://github.com/KanjiVG/kanjivg) | `9b39713b8901dbd8ac7fc69d27935168e3e44553` |

`scripts/build-lookup.mjs` downloads release `3.6.2+20261228215504` of jmdict-simplified and checks its SHA-256.

Pinned on 2026-12-07 (the then-current default branch heads). Native-audio manifests are matched against the live
Lingua Libre category and the Tatoeba weekly export on the day the manifest is built.

## Share-alike files

`src/data/ja/strokes.json` (KanjiVG, CC BY-SA 3.0), `src/data/ja/kanji.json` (KANJIDIC2, CC BY-SA 4.0) `src/data/ja/vocab.json`
and `src/data/ja/lookup.tsv` (JMdict, CC BY-SA 4.0) are derived from CC BY-SA sources: if you redistribute them or a modified version, keep them under
the same license and credit the sources. The MIT license of the code does not cover these files.

## Audio

### Native-speaker recordings (not bundled; downloaded on demand)
- **Lingua Libre** word recordings hosted on [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Lingua_Libre_pronunciation-jpn)
  ([Korean](https://commons.wikimedia.org/wiki/Category:Lingua_Libre_pronunciation-kor)). Only files licensed CC0, CC BY or CC BY-SA are used.
- **Tatoeba** sentence audio ([tatoeba.org](https://tatoeba.org)). Only recordings licensed CC0 1.0, CC BY 4.0 or CC BY-SA 4.0 are used. NC/ND recordings are skipped.
- Each recording's speaker, license and source page are stored in `src/data/<lang>/audio.json`. The app shows them next to the play button and links to the file page.
  The recordings keep their original licenses and are not modified.

### Offline voice engine (downloaded on first use, not bundled)
- [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) by Supertone Inc. The sample code is MIT; the **model is under the OpenRAIL-M license**,
  which allows use and redistribution but carries use-based restrictions (no harmful or deceptive uses, e.g. impersonation).
  The model is downloaded from the [sherpa-onnx tts-models release](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models) (int8 ONNX export).
- [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache-2.0) runtime with [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT).

## Trailer (`docs/assets/yuyomi-trailer.*`)

The trailer uses work by other people. The MIT license of this repository does not cover it.

- Music: "Focus on Yourself" by Eugenio Mininni, [Mixkit license](https://mixkit.co/license/). The click, key, pencil, whoosh, and pop sounds are from Mixkit too.
- Voices for 猫 ([葵心](https://commons.wikimedia.org/wiki/Category:Lingua_Libre_pronunciation-jpn)) and 고양이 ([호로조](https://commons.wikimedia.org/wiki/Category:Lingua_Libre_pronunciation-kor)): Lingua Libre on Wikimedia Commons, CC0, trimmed.

## Software

- [Tauri](https://tauri.app) (MIT/Apache-2.0), [React](https://react.dev) (MIT), [Vite](https://vite.dev) (MIT)
- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT): FSRS scheduling
- [WanaKana](https://github.com/WaniKani/WanaKana) (MIT): kana conversion
- [whisper.cpp](https://github.com/ggml-org/whisper.cpp) (MIT) and [OpenAI Whisper](https://github.com/openai/whisper) models (MIT). Both are downloaded at runtime and not bundled, except that the Mac app contains whisper.cpp.
- [Geist](https://vercel.com/font), Noto Sans JP and Noto Sans KR via [Fontsource](https://fontsource.org) (SIL Open Font License 1.1)
- [Phosphor Icons](https://phosphoricons.com) (MIT): interface icons, including the window controls in the title bar
- [Motion](https://motion.dev) (MIT): interface animation
- [tauri-plugin-dialog](https://github.com/tauri-apps/plugins-workspace/tree/v2/plugins/dialog) (MIT/Apache-2.0): the native Save dialog for the year poster
- [tauri-plugin-global-shortcut](https://github.com/tauri-apps/plugins-workspace/tree/v2/plugins/global-shortcut) (MIT/Apache-2.0): the quick review and look up hotkeys
- [tauri-plugin-autostart](https://github.com/tauri-apps/plugins-workspace/tree/v2/plugins/autostart) (MIT/Apache-2.0): starting at sign-in
- [windows-sys](https://github.com/microsoft/windows-rs) (MIT/Apache-2.0): clipboard, keyboard input, idle time and presentation state for look up and nudges
- [arboard](https://github.com/1Password/arboard) (MIT/Apache-2.0) and [chrono](https://github.com/chronotope/chrono) (MIT/Apache-2.0): clipboard and local time on Mac and Linux
- Microsoft Visual C++ runtime: downloaded with the speech engine on Windows, under [Microsoft's license terms](https://visualstudio.microsoft.com/license-terms/). Not bundled.
- [rusqlite](https://github.com/rusqlite/rusqlite) (MIT) with the bundled [SQLite](https://sqlite.org) (public domain): reading Anki packages
- [ruzstd](https://github.com/KillingSpark/zstd-rs) (MIT): unpacking newer Anki packages
- [tempfile](https://github.com/Stebalien/tempfile) (MIT/Apache-2.0): the private temporary folder used while importing
- Feedback sounds are synthesized in the app with the Web Audio API; there are no audio files to credit.
