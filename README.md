<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/yuyomi-logo-dark.svg">
    <img src="docs/assets/yuyomi-logo.svg" width="80" height="80" alt="A sitting cat with its tail curled around it">
  </picture>
</p>

<h1 align="center">yuyomi</h1>

<p align="center">
  A Windows 11 desktop app for complete beginners in Japanese or Korean.<br>
  Study offline without an account. Your progress stays on your PC.
</p>

<a name="install"></a>

<p align="center">
  <strong>There is no installer yet.</strong> The only way to get yuyomi is to <a href="#build-from-source">build it from source</a>.
</p>

<p align="center">
  <a href="docs/assets/kana.png"><img src="docs/assets/kana.png" width="48%" alt="Japanese kana trainer with the basic hiragana sounds and their romaji"></a>
  <a href="docs/assets/hangul.png"><img src="docs/assets/hangul.png" width="48%" alt="Korean Hangul trainer with basic consonants and their romanized sounds"></a>
</p>

<a name="why-yuyomi"></a>

yuyomi is a made-up name. In Japanese, 裕 + 読み suggests "easy reading".
In Korean, 유요미 sounds like a cute nickname, as in 귀요미 ("cutie").

## Features

<a name="start-from-zero"></a>

Start with the [letters and sounds](docs/study.md#writing-and-typing). Watch the strokes, draw each character, and check your work.
Type with a Latin keyboard or use your own Japanese or Korean input method.

| Course content | Japanese | Korean |
| --- | --- | --- |
| Writing | Hiragana, katakana, and 245 kanji | Hangul letters and syllable blocks |
| Vocabulary | 1,384 words at JLPT N5 and N4 | 3,011 words at NIKL grades A and B |
| Grammar | 27 N5 lessons | 24 beginner lessons |
| Graded reading | 10 stories | 10 stories |

<a name="study-and-remember"></a>

On **Today**, choose **Study now** for a session of about 15 minutes. Review due cards first, then add new ones up to your daily limit.
Your ratings tell the FSRS spaced repetition scheduler when to show each card again.
You can also [make or import decks](#own-decks).

<a name="read-listen-and-speak"></a>

With audio and speech set up, the session ends with a listening question and a sentence to repeat.
The [pronunciation check](docs/technical.md#pronunciation) compares a local Whisper transcript with the expected reading.
Choose **Finish later** to save your place.

<a name="see-your-progress"></a>

Open **Record** to see your study days, streak, and upcoming reviews. Switch languages at any time.
Each language keeps its own progress.

## Build from source

### Prerequisites (Windows 11)

Install the [Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/) and Node.js.

- Use [Node.js](https://nodejs.org/) 24.15.0 with npm. Earlier Node 24 releases do not meet all locked dependency requirements.
- In [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/), select **Desktop development with C++**. Include MSVC and the Windows 10 or 11 SDK.
- Run [rustup-init.exe](https://rustup.rs/) with the stable `x86_64-pc-windows-msvc` toolchain.
- Windows 11 includes the WebView2 Runtime.

### Run

In the [yuyomi repository](https://github.com/kstsu/yuyomi), open **Code** and choose **Download ZIP**.
Extract the archive and open PowerShell in the repository root.
Install the dependencies and start the desktop app with hot reload.

```powershell
npm ci
npm run tauri dev
```

To build your own NSIS and MSI installers, stop the development app and run `npm run tauri build`.
Tauri writes the installers under `src-tauri/target/release/bundle/`.

## Using yuyomi

<a name="getting-around"></a>
<a name="make-it-yours"></a>

Follow the **Learning path** on **Today** or use the [study guide](docs/study.md) for navigation, keyboard shortcuts, and settings.

<a name="desktop-extras"></a>

While yuyomi runs, `Ctrl+Alt+K` opens **Quick review**. Select a word and press `Ctrl+Alt+L` to **Look up** its meaning.
In a terminal, copy the word yourself and use **Look up clipboard** in the tray.
See [desktop shortcuts and limits](docs/study.md#desktop-shortcuts) for clipboard behavior and reminders.

## Privacy

yuyomi has no accounts, analytics, or tracking. The lessons work offline.
Audio setup needs an internet connection to download the optional voice and speech models.
Native recordings download on first play. To save them in advance, choose **Download all recordings** in **Settings** under **Audio**.

**Look up** sends `Ctrl+C` and tries to restore your clipboard. Windows clipboard history and cloud sync can keep a copy of the selection.
Turn those options off before you look up private text.

<a name="data-storage"></a>
<a name="own-decks"></a>

Under **Settings**, use **Backup** to export or restore progress and deck cards as JSON.
See [deck imports](docs/study.md#cards-and-decks) and [local storage](docs/technical.md#storage).

## Known limitations

Higher levels add no vocabulary beyond the courses above. **Look up** searches the bundled lists.
Whisper can mishear a single letter. Try a word or the example syllable.
See [course limits](docs/study.md#course-limits) and [Windows limitations](docs/study.md#windows-limitations).

## How it works

The [technical reference](docs/technical.md) covers pronunciation, audio, storage, the desktop windows, and memory use.
The app uses Tauri 2, React, and TypeScript.

## Contributing

Corrections to lessons, stories, and translations are welcome, especially from native speakers.
For changes larger than a small fix, open an issue first.
See the [contribution guide](CONTRIBUTING.md) for checks, data sources, and [how to add a language](CONTRIBUTING.md#add-a-language).

## Reporting issues

[Open an issue](https://github.com/kstsu/yuyomi/issues/new/choose) for a bug, a feature, a new language, or a content correction.

## License

The [MIT license](LICENSE) covers the code, app icons, and cat logos.
The [data credits and licenses](CREDITS.md) cover the course material and audio.
The Japanese files `strokes.json`, `kanji.json`, and `vocab.json` under `src/data/ja` retain their share-alike terms when you redistribute or adapt them.
