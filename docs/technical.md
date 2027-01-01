# Technical reference

The desktop app uses Tauri 2 and a React frontend. All paths for downloaded files and saved progress below are relative to the Tauri app data directory.
The directory takes its name from the [Tauri identifier](../src-tauri/tauri.conf.json). It is under `%APPDATA%` on Windows, `~/Library/Application Support` on a Mac, and `~/.local/share` on Linux.

## Pronunciation

In **Pronunciation**, **Download and set up** downloads the whisper.cpp release for the system (about 10 MB) and the multilingual `ggml-base.bin` model (148 MB).
[One file](../src-tauri/src/engines.rs) lists the speech and voice downloads for each system, with their hashes.
On Windows the setup adds Microsoft's Visual C++ runtime (2 MB), which whisper.cpp needs and a fresh Windows does not have.
whisper.cpp publishes no Mac program, so the Mac app contains one from [its own build script](../scripts/build-whisper-macos.sh).
**Settings** also offers the 488 MB `small` model. A progress bar tracks setup.
The files stay in `whisper/` for offline use. The app package and repository omit these downloads.

[The recorder](../src/lib/recorder.ts) uses MediaRecorder, decodes the microphone audio, and resamples it into 16 kHz mono, 16-bit WAV.
The Rust [transcribe command](../src-tauri/src/whisper.rs) runs `whisper-cli` with `-l ja` or `-l ko`.

[Scoring](../src/lib/scoring.ts) compares the expected reading with the transcript. Each language has its own rules.

- [Japanese](../src/languages/ja/normalize.ts) uses WanaKana to convert katakana and romaji to hiragana and expands the long vowel mark ー.
  A matching kanji spelling maps to the stored reading. For other kanji, [transcript conversion](../src/languages/ja/readings.ts) uses the target's character alignment and then the vocabulary.
  For example, 私は学生です becomes わたしはがくせいです. The comparison uses morae.
- [Korean](../src/languages/ko/hangul.ts) converts both sides to pronunciation forms before splitting them into letters (jamo).
  Rules cover liaison (연음), nasal assimilation (비음화), ㄹ assimilation, ㅎ aspiration and deletion, palatalization, final consonant neutralization, and tensification.
  For example, 한국말 and 한궁말 have the same pronunciation form.

The score is `round(100 × (1 − Levenshtein distance ÷ longer unit count))`.
An empty target scores zero. The comparison marks each unit as correct, different, missing, or extra.
The score measures the transcript match. It cannot distinguish a speech recognition error from a pronunciation error.

## Audio

Under **Best available**, [chooseSource](../src/lib/audio.ts) builds a list in playback order.

1. **Native recordings** come from Lingua Libre on Wikimedia Commons and from Tatoeba.
   The indexes in `src/data/<lang>/audio.json` map words and sentences to files with speaker and license credits.
   They exclude noncommercial and no-derivatives licenses.
   The Rust command `audio_fetch` accepts recording URLs on `upload.wikimedia.org` and `tatoeba.org`.
   It caches files in `native-audio/`. **Download all recordings** fetches the current language's pack.
2. **Offline voice** uses [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) with int8 ONNX models and ten voice choices.
   The model supports 31 languages. The app enables Japanese and Korean. Japanese words use their kana readings.
   [The Rust binding](../src-tauri/src/sherpa.rs) loads the sherpa-onnx library at runtime with `libloading`.
   The C API avoids the Windows command line's ANSI conversion that can replace Japanese and Korean text with question marks.
   The runtime (10 to 32 MB) and model (129 MB) unpack to about 170 MB in `tts/`.
   **Settings** under **Sound** shows download progress, disk use, and an option to delete the engine.
   [The WAV cache](../src-tauri/src/tts.rs) in `tts-cache/` uses the model, language, voice, speed, and text as its key.
3. **System voices** use `speechSynthesis` if a matching `ja-JP` or `ko-KR` voice exists. On Linux the webview has none.
   They can provide a fallback even when the offline engine is installed.

## Storage

Keep the Tauri identifier and the [storage key](../src/lib/storage.ts) stable.
Changing the identifier hides existing progress and models. Changing the key hides the saved state.
[The Rust progress store](../src-tauri/src/progress_store.rs) reads and writes `progress.json`. The browser uses `localStorage`.
A save writes a temporary file and then renames it over the old one, so a crash cannot leave half a file.
At each start, the app copies the progress it loaded to `progress.backup.json`.
If `progress.json` is damaged, the app keeps a copy as `progress.unreadable-<time>.json`, blocks saving, and offers the backup.

Each `state.progress[lang]` holds card schedules, script statistics, grammar results, and daily activity.
The `decks` list holds each deck ID, name, enabled state, and card count.
The `cards` map uses `c:<deck>:<card>` for custom cards.
**Today**, **Quick review**, and nudges can count reviews without loading card text.

[The Rust deck store](../src-tauri/src/deck_store.rs) reads `decks/<lang>.json` on demand.
Version 1 has a `decks` object that maps deck IDs to arrays of cards.
Each card contains `id`, `front`, and `back`. The fields `reading` and `notes` are optional.
If a file cannot be read, the app blocks overwrites.
Starting over in **Decks** keeps the old file as `decks/<lang>.unreadable-<time>.json`.

[Limits per language](../src/lib/customDecks.ts) are 50 decks, 10,000 cards, and 2,000,000 characters of card text.
Deck names stop at 60 characters. Fronts and readings stop at 200 each, backs and notes at 500 each.

[The Anki importer](../src-tauri/src/anki.rs) runs in Rust outside the webview.
It limits the package to 256 MiB, the unpacked collection to 512 MiB, and processing to 60 seconds.
It extracts only the collection to a private temporary directory and cleans up after the import.
SQLite opens the collection read-only with restricted operations.
Supported formats are `anki2`, `anki21`, and zstd-compressed `anki21b`.

## Desktop windows

The [mini window](../src-tauri/src/desktop/mini.rs) opens on demand and closes by destroying its webview.
Its [separate entry point](../mini.html) avoids loading the main app bundle.
Only the main window's store writes progress.

The mini window requests due cards and sends ratings and new cards through `mini_send`.
Rust relays known request kinds in `mini:request`. The main window answers with `mini:response`.
[Both ends validate messages](../src/lib/miniProtocol.ts).
The [mini permissions](../src-tauri/capabilities/mini.json) allow event listeners but prohibit event emission.
While the main window loads, the mini window retries for a few seconds. Then it offers **Try again** or **Open yuyomi**.

## Memory use

An earlier Windows 11 release build measured about 130 MB of private memory at idle on **Today**, including WebView2.
After a visit to each section, usage settled at 160 to 175 MB. The idle renderer stayed below about 65 MB.
Before the WebView2 changes, the same test measured about 240 MB idle and 350 MB at peak.
The GPU process alone used 110 to 170 MB. Speech synthesis added about 260 MB while the model was loaded.
These measurements describe that run. Hardware and WebView2 versions can affect the results.

[WebView2 settings](../src-tauri/tauri.conf.json) disable GPU acceleration, run the network service in process, and request smaller caches through low-end device mode.
[The language registry](../src/languages/index.ts) keeps the active language and loads recording indexes on demand.
The trainers load stroke data when needed.
The voice engine becomes eligible for release after two idle minutes. Rust checks every 20 seconds.
The [sound effects](../src/lib/sounds.ts) close their audio context after 30 seconds of silence or when the window hides.

With the app running, `powershell -File scripts/measure-ram.ps1` lists Rust, renderer, GPU, and utility processes.
Use `-Watch -IntervalSec 10` for samples and `-RootPid <id>` to select one instance when a development build also runs.
[The script](../scripts/measure-ram.ps1) reports private committed bytes and working sets. Shared pages can count toward several working sets.

## Project structure

The following directories contain the main parts of the app.

- [src/lib](../src/lib) contains scheduling with `ts-fsrs`, scoring, activity, storage, speech, and recording.
  The files `nav.ts`, `color.ts`, and `sounds.ts` define the menu, palette and contrast, and feedback sounds.
  The optional tutor interface has an inactive implementation.
- [src/components](../src/components) contains the title bar, menu, two-half page layout, motion helpers, icons, stroke animation, drawing canvas, and voice check.
- [src/features](../src/features) contains the shared study pages, onboarding, settings, help, and app information.
- [src/languages](../src/languages) contains the language interface, lazy loaders, script trainers, and pronunciation rules.
  Japanese includes the kanji browser. Korean includes jamo rules and romanization.
- [src/data](../src/data) contains the JSON data and grammar lessons for each language.
- [src-tauri](../src-tauri) handles the tray, window lifecycle, notifications, speech, and the poster save dialog through `save_png`.
- [scripts/build-data.mjs](../scripts/build-data.mjs) rebuilds course data. See the [contribution guide](../CONTRIBUTING.md#rebuild-course-data).
