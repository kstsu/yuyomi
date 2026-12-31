<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/yuyomi-logo-dark.svg">
    <img src="docs/assets/yuyomi-logo.svg" width="104" height="104" alt="yuyomi logo: a sitting cat with its tail curled around it">
  </picture>
</p>

<h1 align="center">yuyomi</h1>

<p align="center">
  <strong>Learn Japanese and Korean from zero, on your own PC.</strong><br>
  A calm desktop app with spaced repetition, stroke-order practice, graded reading and an offline pronunciation check.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-Windows%2011-c8372d" alt="Platform: Windows 11">
  <img src="https://img.shields.io/badge/license-MIT-c8372d" alt="License: MIT">
  <img src="https://img.shields.io/badge/built%20with-Tauri%202%20%C2%B7%20React%20%C2%B7%20TypeScript-c8372d" alt="Built with Tauri 2, React and TypeScript">
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#install">Install</a> ·
  <a href="#build-from-source">Build from source</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#contributing">Contributing</a>
</p>

---

yuyomi is a made-up name: "easy reading" in Japanese (裕 + 読み), while in Korean 유요미 sounds like a cute nickname,
as in 귀요미 ("cutie").

The app is for complete beginners in **Japanese** or **Korean**. It runs offline,
needs no account and keeps your progress on your PC. One button on the Today page runs a daily session of about 15 minutes:
the reviews that are due, a few new words, one listening question and one sentence to say out loud.

## Why yuyomi

- **It starts at zero.** Hiragana, katakana and Hangul come first, with stroke order you draw and the app checks.
- **It remembers for you.** FSRS spaced repetition decides what to review and when.
- **It listens.** Your pronunciation is scored sound by sound with Whisper, running on your own PC.
- **No Japanese or Korean keyboard needed.** Romaji and romanization turn into kana and Hangul as you type.
- **It stays out of the way.** Review cards from any app with a global hotkey, or look up a word you selected anywhere.
- **It's light.** A release build uses about 130 MB of memory at idle, so it fits small PCs.
- **It's private.** No account and no analytics. Your progress never leaves your computer.

## Features

### Start from zero

- **Getting started**: a welcome wizard, a step-by-step learning path that says what to do today (Japanese: hiragana → katakana → words → grammar → kanji; Korean: Hangul → words → particles and endings → TOPIK I), and a help page with FAQs.
- **Script trainers**:
  - Japanese: hiragana and katakana tables (including dakuten and combinations), quizzes, KanjiVG stroke-order animation, and a drawing canvas that checks each stroke.
  - Korean: Hangul letters (basic, double and compound), quizzes, a syllable-block builder, and animated stroke diagrams with a drawing canvas.
- **Typing without a Japanese or Korean keyboard**: romaji turns into kana and Revised Romanization into Hangul as you type, in every answer field. You can switch to your own IME at any time.

### Study and remember

- **Study now**: one button on Today runs a calm daily session of about 15 minutes (due reviews, new cards up to the daily limit, one listening question, one sentence to say) and ends with a short summary. Each part counts in the study record exactly like doing it on its own page; leaving halfway keeps everything done so far.
- **Flashcards** with FSRS spaced repetition (Again/Hard/Good/Easy, a daily new-card limit, keyboard keys `Space` and `1`–`4`).
- **Your own decks**: make decks of your own cards (front, back, optional reading and notes), or import an Anki package (`.apkg`, desktop app) or a CSV/TSV file. They are studied, scheduled and counted like the built-in cards, and each deck can be turned off. See [Data storage and own decks](#data-storage).
- **Conjugation drills** (Grammar > Conjugation), made from the word list: Japanese verb and adjective forms (ます, ない, た, て and more) and Korean polite present, past, formal, 안 negative and 고 싶어요, with the rule shown after each answer. Multiple choice for beginners, typing for everyone else.
- **Content**:
  - Japanese: JLPT N5 and N4 vocabulary (1,384 words), 245 kanji with readings, example words and stroke order, and 27 N5 grammar lessons.
  - Korean: 3,011 words with example sentences (beginner and intermediate) and 24 beginner grammar lessons.

### Read, listen and speak

- **Graded reading**: 10 short stories per language, written with the app's own word lists. Each shows how many of its words you know, the most readable come first, and any word opens its reading, meaning and level with "Add to my cards". Furigana and romanization toggles, per-sentence translations, and audio for one sentence or the whole story.
- **Audio that doesn't depend on Windows voices**: native-speaker recordings (Lingua Libre, Tatoeba) where available, then a free offline voice engine (Supertonic 3, Japanese + Korean) downloaded on first use, then OS voices as a last resort. Listening quizzes use the same chain.
- **Pronunciation check** with local Whisper, offline and free. It scores 0–100 and marks each sound (Japanese morae, Korean letters).
- **Shadowing**: listen to an example sentence of your level, repeat it straight away, and get the same sound-by-sound score.
- **Pitch accent** (Japanese): a thin line over the high sounds of each word, with a mark where the pitch drops, in the vocabulary list and on flashcards. Data from UniDic; turn it off in Settings.

### See your progress

- **Study record**: a year of hanko-style stamps (or plain squares), with Month and Day views, streaks, daily goals and totals, for one language or all of them. Hover a stamp to see what you learned that day. It also shows a 7-day review forecast ("You'll have 32 reviews tomorrow") and quiet milestones, such as all hiragana learned or 100 words.
- **Notes**: a one-sentence-a-day journal that suggests recent words and highlights the ones you know, and a mistakes notebook (間違いノート / 오답 노트) that collects missed answers by day so you can practice them.
- **Year poster**: Record → "Make my year poster" draws your year (stamps, streak, totals and the characters you learned) and saves it as a PNG, in a light or dark look.

### Make it yours

- **Search everything**: `Ctrl+F` (or the search icon on the rail) finds vocabulary, kanji and grammar by meaning, romaji or romanization, kana, Hangul or kanji, and jumps to the item.
- **Soft sounds** for right and wrong answers, card flips and the daily goal. They are synthesized in the app (no audio files) and can be turned off or made quieter in Settings → Sounds.
- **Your accent color**: seal red by default, five more presets or any hex color, checked for contrast. System, Dark and Light themes.
- System **tray** icon ("Study now"), a daily **reminder** notification, **levels**, and progress export and import as JSON.
- **Desktop extras** (Windows): a quick review window on a global hotkey, look up of selected text in any app, optional gentle nudges when cards are due, and starting with Windows. See [Desktop extras](#desktop-extras).

## Install

yuyomi has no installer yet. For now, [build it from source](#build-from-source).

## Build from source

### Prerequisites (Windows 11)

1. **Node.js** 20+ (tested with Node 24): https://nodejs.org
2. **Rust** (stable, MSVC toolchain): https://rustup.rs → run `rustup-init.exe`, accept the default `x86_64-pc-windows-msvc`.
3. **Microsoft C++ Build Tools**: https://visualstudio.microsoft.com/visual-cpp-build-tools/ → select **"Desktop development with C++"** (MSVC + Windows 10/11 SDK).
4. **WebView2 Runtime**: already included in Windows 11.
5. (Optional) Windows Japanese/Korean speech voices are only a last-resort fallback. The app downloads its own offline voice instead (Settings → Audio).

See also https://tauri.app/start/prerequisites/.

### Run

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
npm run lint    # ESLint (typescript-eslint + react-hooks)
npm run data    # re-download and regenerate src/data/*/ from the upstream sources (needs internet)
```

## Using yuyomi

### Getting around

The app has its own title bar (drag it to move the window, double-click it to maximize) and a thin rail of characters on the right
instead of a sidebar. Each character is one section; hover it or focus it with the keyboard to see its name.

| Japanese | Korean | Section | What is in it |
|---|---|---|---|
| 今 | 오늘 | Today | the "Study now" button for the daily session, the day's counts, your study record, the learning path |
| 学 | 공부 | Study | flashcards, your own decks, vocabulary, graded reading, kana or Hangul trainer, kanji |
| 文 | 문법 | Grammar | lessons and quizzes |
| 聞 | 듣기 | Listen | listening practice |
| 話 | 발음 | Speak | pronunciation practice and shadowing |
| 記 | 노트 | Notes | journal and mistakes notebook |
| 暦 | 기록 | Record | the study record by year, month and day, and the year poster |

Settings, Help and About are the small icons at the bottom of the rail, and the language switch is at the top. Sections with more
than one page show them as a row of text links above the page.

Keyboard: `Ctrl+1` to `Ctrl+7` open the seven sections, the arrow keys move between rail items, and `Tab` reaches everything.

### Desktop extras

These work while yuyomi runs, including when it is closed to the system tray. Settings > Desktop turns each one on or
off and changes the keys; the keys are re-registered at once, and keys Windows refuses (another app holds them) are
reported next to the field.

| Default keys | What happens |
|---|---|
| `Ctrl+Alt+K` | **Quick review**: a small window opens in the bottom-right corner with up to 20 due cards. `Space` shows the answer, `1` to `4` rate it, `Esc` closes. Ratings are saved exactly like on the Flashcards page. With nothing due it says "All caught up". |
| `Ctrl+Alt+L` | **Look up**: select a Japanese or Korean word in any app and press the keys. The window opens next to the mouse with the reading, meaning, level, a play button and "Add to my cards". Inflected forms are traced back (食べました → 食べる, 먹었어요 → 먹다). |

The tray menu has **Quick review** and **Look up clipboard** (looks up what is already copied, without copying anything).

How look up reads the selection: on the key press only, yuyomi saves the clipboard, sends `Ctrl+C` to the active app, waits
up to 600 ms for the copy, reads at most 64 characters of text, and puts the saved clipboard back (marked so it is not added
to clipboard history a second time). If the copy arrives later than that (Remote Desktop, a busy browser), yuyomi keeps the
saved clipboard 3 more seconds, puts it back when the copy lands and shows the late selection. If the clipboard cannot be
put back, the look up window says so. The text is shown as plain text, never saved and never logged. If the clipboard holds
something it cannot keep safely (over 8 MB, or only formats that cannot be copied back), it does not copy at all and asks
you to use Look up clipboard instead.

In a terminal (Windows Terminal, Command Prompt, PowerShell, Git Bash, ConEmu, PuTTY, WezTerm) `Ctrl+C` stops the running
program, so yuyomi sends no keys there and looks up what is already on the clipboard: copy the word first, then press
the keys.

**Gentle nudges** (off by default) send a notification when cards are due and you are at your computer: at most 3 a day, at
least 90 minutes apart, never in quiet hours (22:00 to 08:00), never while you present or use an app full screen, and not
while yuyomi itself is in front. Clicking one opens quick review. They are off by default because a notification nobody
asked for is not gentle; the daily reminder (on by default) already covers "you have not studied today", and the two share
one clock so you never get both within the nudge gap. Nudges and the daily reminder are scheduled in Rust with one timer
that wakes every 5 minutes at most (or exactly at the reminder time), not in the web page.

**Start with Windows** (off by default) adds a Startup apps entry named yuyomi that starts the app with `--minimized`:
straight to the tray, with no window flashing up. Opening yuyomi yourself still shows the window. Windows keeps this
setting, so it is not part of the progress export.

How it is built: one mini window (`mini.html`, its own small entry that does not load the app bundle) is created when needed
and destroyed when it closes, so nothing stays in memory. The main window's store is the only writer of progress: the mini
window asks it for due cards and sends ratings and new cards through the `mini_send` command, which Rust relays only for
known request kinds (`mini:request`), and the main window answers with `mini:response` events (see
`src/lib/miniProtocol.ts`). Both sides validate every message. If the main window is still starting, the mini window
retries for a few seconds and then offers Try again or Open yuyomi. The mini window has its own capability file
(`src-tauri/capabilities/mini.json`) with only the permissions it needs: it can listen for events but not emit them.

## How it works

The details below are for the curious and for contributors.

<details>
<summary><strong>Pronunciation checking</strong></summary>

1. The frontend records the microphone (MediaRecorder), decodes it and resamples it to **16 kHz mono 16-bit WAV** (`src/lib/recorder.ts`).
2. The WAV is sent to the Rust command `transcribe` (`src-tauri/src/whisper.rs`). Rust runs the prebuilt **whisper.cpp `whisper-cli.exe`** with `-l ja` or `-l ko`.
3. **First use:** the Pronunciation page offers "Download and set up". This downloads the whisper.cpp Windows x64 release (~9 MB) and the multilingual `ggml-base.bin` model (~148 MB; `small` ~488 MB is selectable in Settings). It shows a progress bar and saves everything to `%APPDATA%\com.learnjapanese.desktop\whisper\`. Nothing large is bundled or committed. After that it works offline.
4. Scoring (`src/lib/scoring.ts`, language rules in `src/languages/*`):
   - **Japanese:** the target's kana reading and the transcript are converted to hiragana with WanaKana (katakana and romaji too, and ー is expanded). For kanji targets the stored reading is used, and a transcript that matches the kanji spelling is mapped to the reading. Other kanji in the transcript are read with the target's own kanji-to-kana alignment and then the vocabulary (`src/languages/ja/readings.ts`), so a sentence Whisper writes as 私は学生です is compared as わたしはがくせいです. They are then split into morae and compared with Levenshtein distance.
   - **Korean:** both sides are converted to their **pronunciation form**. The rules are liaison 연음, nasal assimilation 비음화, ㄹ assimilation, ㅎ aspiration and dropping, palatalization, final-consonant neutralization and tensification. Then they are split into letters (jamo) and compared. Correct speech is not marked wrong just because the spelling differs from the sound (한국말 = [한궁말]).
   - Score = 100 × (1 − distance / max length). Each unit is marked ok / wrong / missing / extra. You can replay the TTS reference and your own recording.

</details>

<details>
<summary><strong>Audio</strong></summary>

Order (see `src/lib/audio.ts`, `chooseSource`):
1. **Native recording.** `src/data/<lang>/audio.json` maps words and sentences to openly licensed recordings with speaker credits. These are Lingua Libre files on Wikimedia Commons and Tatoeba audio; NC/ND licenses are excluded. Files are fetched on demand by the Rust command `audio_fetch` (host allowlist: upload.wikimedia.org, tatoeba.org) and cached in `%APPDATA%\com.learnjapanese.desktop\native-audio\`. Settings → Audio → "Download native audio pack" fetches them all for offline use.
2. **Offline voice engine.** [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) (int8 ONNX, 31 languages including Japanese and Korean, 10 voices) runs through the sherpa-onnx C API.
   - Rust loads `sherpa-onnx-c-api.dll` at runtime with `libloading` (`src-tauri/src/sherpa.rs`). The CLI isn't used because it receives its text through the ANSI code page on Windows, which turns Japanese/Korean into `???`.
   - First use downloads the runtime (~32 MB) and the model (~129 MB), with a progress bar. They unpack to ~170 MB in `...\tts\`.
   - Generated audio is cached as WAV in `...\tts-cache\`, keyed by model, language, voice, speed and text.
   - Japanese words are spoken from their kana reading, so kanji are read correctly.
   - You can download or delete it, and see the disk size, in Settings → Audio.
3. **OS speechSynthesis**, only if no engine is installed and a ja-JP / ko-KR voice exists.

`npm run data` (or `node scripts/build-data.mjs audio` for just the audio manifests) re-matches recordings to the vocabulary and sentences.
Upstream sources are pinned to commit SHAs (listed in `CREDITS.md`); downloads are cached in `.cache/`, pass `--refresh` to ignore the cache. The Tatoeba step needs `curl`, `tar` and `bzip2` on your PATH.

`npm run lint` runs ESLint through `eslint-ts6-shim.cjs`: typescript-eslint does not support the TypeScript 7 compiler yet, so ESLint loads the TS 6 API from `@typescript/typescript6`. Remove the shim once typescript-eslint supports TS 7.

</details>

<a name="data-storage"></a>

<details>
<summary><strong>Data storage and own decks</strong></summary>

The app was renamed from "Learn Japanese" to yuyomi, but the Tauri identifier (`com.learnjapanese.desktop` in `src-tauri/tauri.conf.json`) and the storage key (`learn-japanese-state` in `src/lib/storage.ts`) keep the old name on purpose. The identifier decides the app data folder, so changing either would hide existing progress and downloaded models. (`tauri.conf.json` is plain JSON and cannot hold a comment, hence this note.)

Progress is stored by `tauri-plugin-store` in `progress.json` in the app data directory. In a plain browser it uses
`localStorage` instead. Each language has its own SRS cards, letter stats, grammar results and daily activity
(`state.progress[lang]`). The heatmap can show one language or all of them combined. Use Settings → Backup to export or import JSON.

<a name="own-decks"></a>

**Own decks**

The deck list (`progress[lang].decks`: id, name, on/off and card count) and the review schedules of own cards
(`progress[lang].cards`, ids `c:<deck>:<card>`) live in the main save, so Today, quick review and nudges count them
without reading anything else. The card text lives in its own file, `decks/<lang>.json` in the app data directory
(`{ "version": 1, "decks": { "<deck id>": [{ "id", "front", "back", "reading"?, "notes"? }] } }`), written by Rust
(`src-tauri/src/deck_store.rs`) and only read when a page needs it. A file that cannot be read is never overwritten; Decks
offers to start over, which keeps the old file as `decks/<lang>.unreadable-<time>.json`.

Limits per language: 50 decks, 10,000 cards and 2,000,000 characters of card text. Names are cut at 60 characters, the
front at 200, the back at 500, the reading at 200 and the notes at 500.

Anki packages are opened in Rust (`src-tauri/src/anki.rs`), never in the webview: at most 256 MB per package and 512 MB
unpacked, 60 seconds, and only the collection file is unpacked, to a private temporary folder that is always deleted.
The collection is read with SQLite in a locked-down, read-only mode. `anki2`, `anki21` and zstd-compressed `anki21b`
collections are supported.

</details>

<details>
<summary><strong>Memory use</strong></summary>

The app is meant to fit small PCs. In a release build (WebView2 included, Windows 11) it uses about **130 MB** of private
memory idle on Today, about **160-175 MB** after browsing every section, and it settles back to that level instead of
growing. The renderer process stays under about 65 MB at idle. For comparison, the same build without the settings below
used about 240 MB idle and about 350 MB at its peak. Speaking with the offline voice loads a ~260 MB model into the app
process; it is released again after two minutes without use.

What keeps it small:

- WebView2 runs with GPU acceleration off (`--disable-gpu` in `additionalBrowserArgs` in `src-tauri/tauri.conf.json`). The GPU
  process alone took 110-170 MB; the animations and the theme blend run just as smoothly on the CPU.
  The network service runs in-process, and low-end-device mode keeps Chromium's caches small.
- Only the active language's data is held. Recording indexes and stroke-order data load when first needed.
- The sound effects' audio context is closed after 30 seconds without a sound, and when the window is hidden.

Measure it yourself: start the app, then run `powershell -File scripts/measure-ram.ps1` (add `-Watch -IntervalSec 10` to
sample, `-RootPid <id>` when a dev build is also running). It lists every process of the app (Rust, WebView2 renderer,
GPU, utilities) with private memory and working set. Private memory is what Task Manager's "Memory" column shows;
working set includes pages shared with other processes.

</details>

<details>
<summary><strong>Project structure</strong></summary>

```
src/
  lib/                 generic core: SRS (ts-fsrs), scoring, heatmap/streaks, storage, TTS, recorder, whisper client
  lib/ai/              AiService interface (no-op in v1; plug in a cloud tutor later)
  components/          shared UI: title bar, rail, sub-navigation, motion helpers, icons, stroke animation, drawing canvas, voice check
  lib/nav.ts           rail sections and their characters
  lib/color.ts         palette, accent presets and contrast checks
  lib/sounds.ts        synthesized feedback sounds (Web Audio)
  features/<feature>/  generic pages: dashboard (Today), path, flashcards, vocab, grammar, listening, pronunciation, notes (journal, mistakes), activity (Record, poster), settings, help, about, onboarding
  languages/
    types.ts           LanguageConfig interface
    index.ts           registry: small metadata list plus lazy loaders (each language's data is a separate chunk)
    ja/                Japanese config, kana trainer, kanji browser, kana normalizer
    ko/                Korean config, Hangul trainer, hangul.ts (jamo, sound rules, romanization)
  data/ja, data/ko     curated JSON + grammar lessons
src-tauri/             Rust: tray, close-to-tray, notifications, whisper download/transcribe, save_png (poster Save dialog)
scripts/build-data.mjs regenerates src/data from upstream sources
```

</details>

<details>
<summary><strong>Adding a new language</strong></summary>

1. Add the id to `LangId` in `src/lib/types.ts`.
2. Put the data in `src/data/<id>/`: `vocab.json` (`{id, w, r, m, level, ex?}`) and `grammar.ts` (`GrammarLesson[]`). Record the sources in `CREDITS.md`.
3. Create `src/languages/<id>/index.tsx` that exports a `LanguageConfig` (see `src/languages/types.ts`). It needs:
   - names, scripts, the exam framework (`exams`) and the learner `levels`
   - `ttsLocale` and `whisperLanguage`
   - `normalize` / `toUnits` for pronunciation scoring, plus `romanize`
   - `decks` and `cardView` for flashcards
   - the learning `path`, `pathIntro`, `faq`, `stats` and `credits`
   - any script-trainer pages as `modules` (they appear under Study automatically)
   - optionally rail characters for the new language in `src/lib/nav.ts` (`glyph`); without them the rail shows the first letter of the English label
4. Register it in `src/languages/index.ts` (an entry in `LANGUAGES` and a lazy loader).
5. Allow the Whisper language code in `src-tauri/src/whisper.rs` (`transcribe`).
6. Add a font for the script if needed (`src/fonts.css`), and add unit tests for the normalizer and rules.

The dashboard, flashcards, grammar engine, listening, pronunciation UI, heatmap and settings are generic and need no changes.

</details>

<details>
<summary><strong>Tests</strong></summary>

`npm test` runs Vitest on:
- FSRS scheduling and the study queue
- kana conversion and pronunciation scoring
- jamo decomposition, Korean sound-change rules, romanization and scoring
- heatmap aggregation, streaks and month grids, the year poster data
- accent colors and contrast, rail sections, journal word matching and the mistakes notebook, sounds
- progress-file validation and migration, save/load safety, audio playback races, SRS details
- link opening, kana normalization with Whisper-style input
- stroke checking
- the Study now session (step order, skips and their notes, the card cap, the summary, the Today button text), example
  sentences for shadowing, reading kanji in Whisper transcripts as kana, the audio and speech-engine checks
- the romaji and romanization typing converters and answer matching
- Japanese and Korean conjugation (table tests over real words for every class and irregular) and the drill logic
- global hotkey validation and the recorder, desktop settings validation, the mini window protocol (validation, timeouts,
  retries), the main window's answers to it (due cards, ratings, new cards), look up matching

`cargo test` (in `src-tauri`) covers hotkey parsing and pausing, nudge and reminder rules (quiet hours across midnight,
daily maximum, gap, idle and presentation states, the clock being set back), clipboard text sanitizing and capping, the
look up copy (terminal windows, the key sequence, the copy timeout and grace period, the snapshot cap, restore retries),
script detection, Japanese and Korean dictionary forms, and mini window placement and requests.

</details>

## Privacy

Everything runs on your PC. yuyomi has no account, no analytics and no tracking, and your progress never leaves the
computer: it is saved in the app's data folder (see [Data storage](#data-storage)).

Pronunciation checking (Whisper) and the offline voice (Supertonic) run locally. The internet is only used for:
- downloading those two engines and their models, once, when you choose to set them up in Settings;
- native-speaker recordings from Wikimedia Commons and Tatoeba, fetched when a word is played and then cached.

Look up reads your selection through the clipboard, puts your clipboard back afterwards and never saves or sends what
you looked up.

Because Look up copies the selection with a simulated `Ctrl+C`, the selected text can also show up in Windows clipboard
history (`Win+V`) and, if you turned it on, in the cloud clipboard that syncs between your devices. yuyomi puts your
clipboard back, but it cannot remove an entry Windows has already recorded. If that matters to you, turn those Windows
features off or clear the history after looking up something private.

## Known limitations

- Look up copies with a simulated `Ctrl+C`. Apps running as administrator ignore it when yuyomi is not elevated, and a
  few apps map `Ctrl+C` to something else; use Look up clipboard there. Terminals are recognized by their window and get
  no keys, but a terminal inside another app (the VS Code terminal, Tabby, Hyper) looks like that app: there, `Ctrl+C`
  with nothing selected stops the running program, so copy first and use Look up clipboard. The clipboard is put back with its
  ordinary formats (text, rich text, images, file lists); app-private and handle-based formats some programs add (for
  example parts of an Office copy) are not, so pasting afterwards may give plain text or an image instead. If nothing on
  the clipboard could be put back, yuyomi does not copy at all.
- On keyboard layouts where `Ctrl+Alt` acts as AltGr (Polish, German and others), `Ctrl+Alt+letter` may type a character
  instead; pick other keys in Settings > Desktop.
- Some newer Windows apps (Notepad on Windows 11, for example) show their Alt key hints when `Ctrl+Alt` is let go. If
  those hints are still showing, the app ignores the copy and look up finds nothing; press `Esc` and try again, or pick
  a hotkey without Alt, such as `Ctrl+Shift+L`.
- Windows only reports a click on a nudge while the notification is on screen; clicking it later in the notification
  center opens yuyomi instead of quick review. Nudge counts reset when the app restarts.
- Look up covers the app's own word lists (about 1,400 Japanese words and 245 kanji, about 3,000 Korean words), not a full
  dictionary.
- Reminders only fire while the app is running. Closing the window hides it to the tray; use the tray menu → Quit to exit
  (it saves the last change first, waiting at most 5 seconds).
- Japanese data covers N5 and N4. Korean covers NIKL grades A and B (≈TOPIK 1–4). Higher levels can be selected but add no new words yet.
- Only about 50 Japanese N5 words have example sentences. All Korean words have one.
- Korean stroke diagrams are simplified geometric shapes written for this app, not calligraphic references.
- Own decks: Anki imports take the first two fields of each note as text only (no pictures, sounds or scheduling), one
  card per note, and cloze notes become plain text. The Settings backup includes the deck cards.
- Whisper can mis-hear very short utterances, such as a single kana or letter. Speak a word, or the example syllable.

## Contributing

Contributions are welcome, especially corrections to the lessons, stories and translations from native speakers.

1. Open an issue first for anything bigger than a small fix (see below), so the idea can be discussed.
2. Fork the repository, create a branch, and follow [Build from source](#build-from-source).
3. Before opening a pull request, run `npm test`, `npm run lint` and `npm run build`. If you changed Rust code, also
   run `cargo clippy --all-targets` and `cargo test` in `src-tauri`.
4. Keep the app light on memory: load new pages and data only when they are opened, and avoid heavy dependencies.
5. Any new data needs a source and a license that allows redistribution; add it to [CREDITS.md](CREDITS.md).

## Reporting issues

Found a bug, a mistake in the lessons, or have an idea? Open a new issue and pick the matching form:

- **Bug report**: something isn't working
- **Feature request**: an idea or improvement
- **New language request**: a language you'd like added
- **Content error**: a wrong reading, translation, sentence or recording

For questions and help, please use GitHub Discussions. The forms live in `.github/ISSUE_TEMPLATE/`.

## License

The application code is released under the [MIT License](LICENSE).

The bundled data keeps its own licenses (details in [CREDITS.md](CREDITS.md)):

- **KanjiVG** stroke data: CC BY-SA 3.0
- **KANJIDIC2 / JMdict** (EDRDG): CC BY-SA
- **NIKL Korean learner vocabulary list**: Korea Open Government License (KOGL) Type 1
- **UniDic** pitch accent positions: BSD 3-clause (full text in `src/data/ja/LICENSE-unidic.txt`)
- **Audio recordings** (Lingua Libre, Tatoeba): per file, shown next to the player

Share-alike scope: `src/data/ja/strokes.json`, `src/data/ja/kanji.json` and `src/data/ja/vocab.json` are derived from CC BY-SA sources
and stay under CC BY-SA when you redistribute them or build on them. The MIT license covers the rest of the code, not these data files.

The app icons in `src-tauri/icons` and the logo files in `docs/assets` were made for this project and are covered by its MIT license.
