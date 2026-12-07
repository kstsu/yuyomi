# Learn Japanese & Korean

An offline desktop app for complete beginners learning **Japanese** and **Korean**. It is built with
Tauri 2, React and TypeScript.

- **Getting started**: a welcome wizard, a step-by-step learning path that says what to do today (Japanese: hiragana → katakana → words → grammar → kanji; Korean: Hangul → words → particles and endings → TOPIK I), and a help page with FAQs.
- **Script trainers**:
  - Japanese: hiragana and katakana tables (including dakuten and combinations), quizzes, KanjiVG stroke-order animation, and a drawing canvas that checks each stroke.
  - Korean: Hangul letters (basic, double and compound), quizzes, a syllable-block builder, and animated stroke diagrams with a drawing canvas.
- **Flashcards** with FSRS spaced repetition (Again/Hard/Good/Easy, a daily new-card limit, keyboard keys `Space` and `1`–`4`).
- **Content**:
  - Japanese: JLPT N5 and N4 vocabulary (1,384 words), 245 kanji with readings, example words and stroke order, and 27 N5 grammar lessons.
  - Korean: 3,011 words with example sentences (beginner and intermediate) and 24 beginner grammar lessons.
- **Listening** quizzes using your OS text-to-speech voices.
- **Pronunciation check** with local Whisper, offline and free. It scores 0–100 and marks each sound (Japanese morae, Korean letters).
- **Activity heatmap** in the style of GitHub, with Year, Month and Day views. Also streaks, daily goal rings and totals. You can view one language or all of them.
- System **tray** icon ("Study now"), a daily **reminder** notification, **levels**, and progress export and import as JSON.

## Prerequisites (Windows 11)

1. **Node.js** 20+ (tested with Node 24) — https://nodejs.org
2. **Rust** (stable, MSVC toolchain) — https://rustup.rs → run `rustup-init.exe`, accept the default `x86_64-pc-windows-msvc`.
3. **Microsoft C++ Build Tools** — https://visualstudio.microsoft.com/visual-cpp-build-tools/ → select **"Desktop development with C++"** (MSVC + Windows 10/11 SDK).
4. **WebView2 Runtime** — already included in Windows 11.
5. **Japanese / Korean voices** for audio: Settings → Time & language → Language & region → Add a language → 日本語 and/or 한국어, with "Text-to-speech" checked. Restart the app afterwards.

See also https://tauri.app/start/prerequisites/.

## Run

```bash
npm install
npm run tauri dev      # desktop app with hot reload
npm run tauri build    # installer in src-tauri/target/release/bundle/
```

Other scripts:

```bash
npm run dev     # frontend only in a browser (no mic transcription, tray or notifications)
npm run build   # type-check + production frontend build
npm test        # Vitest unit tests
npm run data    # re-download and regenerate src/data/*/ from the upstream sources (needs internet)
```

## How pronunciation checking works

1. The frontend records the microphone (MediaRecorder), decodes it and resamples it to **16 kHz mono 16-bit WAV** (`src/lib/recorder.ts`).
2. The WAV is sent to the Rust command `transcribe` (`src-tauri/src/whisper.rs`). Rust runs the prebuilt **whisper.cpp `whisper-cli.exe`** with `-l ja` or `-l ko`.
3. **First use:** the Pronunciation page offers "Download and set up". This downloads the whisper.cpp Windows x64 release (~9 MB) and the multilingual `ggml-base.bin` model (~148 MB; `small` ~488 MB is selectable in Settings). It shows a progress bar and saves everything to `%APPDATA%\com.learnjapanese.desktop\whisper\`. Nothing large is bundled or committed. After that it works offline.
4. Scoring (`src/lib/scoring.ts`, language rules in `src/languages/*`):
   - **Japanese:** the target's kana reading and the transcript are converted to hiragana with WanaKana (katakana and romaji too, and ー is expanded). For kanji targets the stored reading is used, and a transcript that matches the kanji spelling is mapped to the reading. They are then split into morae and compared with Levenshtein distance.
   - **Korean:** both sides are converted to their **pronunciation form**. The rules are liaison 연음, nasal assimilation 비음화, ㄹ assimilation, ㅎ aspiration and dropping, palatalization, final-consonant neutralization and tensification. Then they are split into letters (jamo) and compared. Correct speech is not marked wrong just because the spelling differs from the sound (한국말 = [한궁말]).
   - Score = 100 × (1 − distance / max length). Each unit is marked ok / wrong / missing / extra. You can replay the TTS reference and your own recording.

## Data storage

Progress is stored by `tauri-plugin-store` in `progress.json` in the app data directory. In a plain browser it uses
`localStorage` instead. Each language has its own SRS cards, letter stats, grammar results and daily activity
(`state.progress[lang]`). The heatmap can show one language or all of them combined. Use Settings → Backup to export or import JSON.

## Project structure

```
src/
  lib/                 generic core: SRS (ts-fsrs), scoring, heatmap/streaks, storage, TTS, recorder, whisper client
  lib/ai/              AiService interface (no-op in v1; plug in a cloud tutor later)
  components/          shared UI: stroke animation, drawing canvas, rings, voice check
  features/<feature>/  generic pages: dashboard, path, flashcards, vocab, grammar, listening, pronunciation, activity, settings, help, about, onboarding
  languages/
    types.ts           LanguageConfig interface
    index.ts           registry
    ja/                Japanese config, kana trainer, kanji browser, kana normalizer
    ko/                Korean config, Hangul trainer, hangul.ts (jamo, sound rules, romanization)
  data/ja, data/ko     curated JSON + grammar lessons
src-tauri/             Rust: tray, close-to-tray, notifications, whisper download/transcribe
scripts/build-data.mjs regenerates src/data from upstream sources
```

## Adding a new language

1. Add the id to `LangId` in `src/lib/types.ts`.
2. Put the data in `src/data/<id>/`: `vocab.json` (`{id, w, r, m, level, ex?}`) and `grammar.ts` (`GrammarLesson[]`). Record the sources in `CREDITS.md`.
3. Create `src/languages/<id>/index.tsx` that exports a `LanguageConfig` (see `src/languages/types.ts`). It needs:
   - names, scripts, the exam framework (`exams`) and the learner `levels`
   - `ttsLocale` and `whisperLanguage`
   - `normalize` / `toUnits` for pronunciation scoring, plus `romanize`
   - `decks` and `cardView` for flashcards
   - the learning `path`, `pathIntro`, `faq`, `stats` and `credits`
   - any script-trainer pages as `modules` (they appear in the sidebar automatically)
4. Register it in `src/languages/index.ts`.
5. Allow the Whisper language code in `src-tauri/src/whisper.rs` (`transcribe`).
6. Add a font for the script if needed (`src/main.tsx`), and add unit tests for the normalizer and rules.

The dashboard, flashcards, grammar engine, listening, pronunciation UI, heatmap and settings are generic and need no changes.

## Tests

`npm test` runs Vitest on:
- FSRS scheduling and the study queue
- kana conversion and pronunciation scoring
- jamo decomposition, Korean sound-change rules, romanization and scoring
- heatmap aggregation, streaks and month grids
- stroke checking

## Known limitations

- Reminders only fire while the app is running. Closing the window hides it to the tray; use the tray menu → Quit to exit.
- Japanese data covers N5 and N4. Korean covers NIKL grades A and B (≈TOPIK 1–4). Higher levels can be selected but add no new words yet.
- Only about 50 Japanese N5 words have example sentences. All Korean words have one.
- Korean stroke diagrams are simplified geometric shapes written for this app, not calligraphic references.
- Whisper can mis-hear very short utterances, such as a single kana or letter. Speak a word, or the example syllable.
