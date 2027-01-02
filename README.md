<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/yuyomi-logo-dark.svg">
    <img src="docs/assets/yuyomi-logo.svg" width="80" height="80" alt="A sitting cat with its tail curled around it">
  </picture>
</p>

<h1 align="center">yuyomi</h1>

<p align="center">
  <strong>Learn Japanese and Korean from zero, on your own computer.</strong><br>
  A free app for Windows, Mac, and Linux with flashcards, writing practice, short stories, and a pronunciation check.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-1b1c1e" alt="Platforms: Windows, macOS, and Linux">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1b1c1e" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/languages-Japanese%20%C2%B7%20Korean-1b1c1e" alt="Languages: Japanese and Korean">
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#install">Install</a> ·
  <a href="#using-yuyomi">Using yuyomi</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#contributing">Contributing</a>
</p>

<p align="center">
  <a href="docs/assets/yuyomi-trailer.mp4"><img src="docs/assets/yuyomi-trailer.webp" width="100%" alt="yuyomi trailer: one word, cat, learned in Japanese and Korean through the app, until both words become the cat logo"></a><br>
  <sub><a href="docs/assets/yuyomi-trailer.mp4">Watch the trailer with sound</a> (1 minute)</sub>
</p>

yuyomi is for complete beginners in Japanese or Korean. You study offline without an account, and your progress stays on your computer.

The name is made up. In Japanese, 裕 + 読み suggests "easy reading".
In Korean, 유요미 sounds like a cute nickname, as in 귀요미 ("cutie").

## Features

<p align="center">
  <a href="docs/assets/today.png"><img src="docs/assets/today.png" width="48%" alt="The Today page with one Study now button, and the open menu: one Japanese character for each area"></a>
  <a href="docs/assets/flashcards.png"><img src="docs/assets/flashcards.png" width="48%" alt="A flashcard: the Japanese word for blue on the left, its meaning, an example, and four ratings on the right"></a>
</p>
<p align="center">
  <a href="docs/assets/kana.png"><img src="docs/assets/kana.png" width="48%" alt="Kana trainer: a large hiragana letter with a Draw it button, beside the table of basic sounds"></a>
  <a href="docs/assets/hangul.png"><img src="docs/assets/hangul.png" width="48%" alt="Hangul trainer: a large Korean consonant with a Draw it button, beside the letters and their sounds"></a>
</p>

- **Writing.** Watch the strokes of each letter, [draw it yourself](docs/study.md#writing-and-typing), and see every stroke checked.
- **Daily session.** One button starts about 15 minutes of study with due cards, new cards, a listening question, and a sentence to say.
- **Flashcards.** The FSRS spaced repetition scheduler uses your ratings to decide when you see each card again. You can also [make or import decks](docs/study.md#cards-and-decks), including Anki packages.
- **Short stories.** Select any word in a story to see its reading, meaning, and level.
- **Pronunciation check.** Record a word and see which sounds matched. The speech model [runs on your PC](docs/technical.md#pronunciation).
- **Typing.** Romaji turns into kana and romanized Korean turns into Hangul as you type. Your own input method works too.
- **Look up.** Select a word in any app and press `Ctrl+Alt+L` to see what it means.
- **Study record.** See your study days, streak, and upcoming reviews. Japanese and Korean keep separate progress.

### Course content

| | Japanese | Korean |
| --- | --- | --- |
| Writing | Hiragana, katakana, and 245 kanji | Hangul letters and syllable blocks |
| Vocabulary | 1,384 words at JLPT N5 and N4 | 3,011 words at NIKL grades A and B |
| Grammar | 27 N5 lessons | 24 beginner lessons |
| Graded reading | 10 stories | 10 stories |

## Install

| System | Download |
| --- | --- |
| Windows 10 or 11, 64-bit | [yuyomi-windows-setup.exe](https://github.com/kstsu/yuyomi/releases/latest/download/yuyomi-windows-setup.exe) |
| macOS 13.3 or newer, Apple silicon or Intel | [yuyomi-mac.dmg](https://github.com/kstsu/yuyomi/releases/latest/download/yuyomi-mac.dmg) |
| Ubuntu 22.04, Debian 12, or newer, 64-bit | [yuyomi-linux.deb](https://github.com/kstsu/yuyomi/releases/latest/download/yuyomi-linux.deb) |
| Fedora, 64-bit | [yuyomi-linux.rpm](https://github.com/kstsu/yuyomi/releases/latest/download/yuyomi-linux.rpm) |
| Other 64-bit Linux | [yuyomi-linux.AppImage](https://github.com/kstsu/yuyomi/releases/latest/download/yuyomi-linux.AppImage) |

Older versions and release notes are on the [releases page](https://github.com/kstsu/yuyomi/releases).

yuyomi is not code-signed yet, so Windows and macOS warn you the first time. Only continue if you downloaded the file from this repository.

**Windows**

1. Open the downloaded file.
2. If you see **Windows protected your PC**, choose **More info**, then **Run anyway**.
3. Follow the installer.

**macOS**

1. Open the `.dmg` and drag yuyomi to **Applications**.
2. Open yuyomi. macOS refuses the first time, so close the message.
3. Go to **System Settings**, **Privacy & Security**, and choose **Open Anyway** next to yuyomi.

**Linux**

Open a terminal in your downloads folder and run the commands for your file.

```sh
# Ubuntu and Debian
sudo apt install ./yuyomi-linux.deb

# Fedora
sudo dnf install ./yuyomi-linux.rpm

# Other systems: no installation, it starts directly
chmod +x yuyomi-linux.AppImage
./yuyomi-linux.AppImage
```

When yuyomi opens, choose your language and level on the welcome screen.
To update, download the newest file and install it again. Your progress stays.

Some features [work differently on Mac and Linux](docs/study.md#mac-and-linux).

To run the newest code instead, [build yuyomi from source](#build-from-source).

## Using yuyomi

Open the **Menu** to move between pages. Point at a character to see its English name, or switch the menu to English in **Settings**, under **Appearance**.
Follow the **Learning path** on **Today** or use the [study guide](docs/study.md) for navigation, keyboard shortcuts, and settings.

While yuyomi runs, `Ctrl+Alt+K` opens **Quick review**. Select a word and press `Ctrl+Alt+L` to **Look up** its meaning.
In a terminal, copy the word yourself and use **Look up clipboard** in the tray.
See [desktop shortcuts and limits](docs/study.md#desktop-shortcuts) for clipboard behavior and reminders.

## Privacy

yuyomi has no accounts, analytics, or tracking. The lessons work offline.
Audio setup needs an internet connection to download the optional voice and speech models.
Native recordings download on first play. To save them in advance, choose **Download all recordings** in **Settings** under **Sound**.
Download requests carry the app's name, its version, and a link to this repository, and nothing about you.

On Windows, **Look up** sends `Ctrl+C` and tries to restore your clipboard. Windows clipboard history and cloud sync can keep a copy of the selection.
Turn those options off before you look up private text.

Under **Settings**, use **Backup** to export or restore progress and deck cards as JSON.
See [deck imports](docs/study.md#cards-and-decks) and [local storage](docs/technical.md#storage).

## Known limitations

Higher levels add no vocabulary beyond the courses above. **Look up** also knows about 22,000 other common Japanese words and some everyday Korean expressions, but these have no flashcards.
Whisper can mishear a single letter. Try a word or the example syllable.
See [course limits](docs/study.md#course-limits) and [Windows limitations](docs/study.md#windows-limitations).

## How it works

The [technical reference](docs/technical.md) covers pronunciation, audio, storage, the desktop windows, and memory use.
The app uses Tauri 2, React, and TypeScript.

## Build from source

### Prerequisites

Install the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your system and Node.js.

- Use [Node.js](https://nodejs.org/) 24.15.0 with npm. Earlier Node 24 releases do not meet all locked dependency requirements.
- **Windows:** In [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/), select **Desktop development with C++**. Include MSVC and the Windows 10 or 11 SDK.
  Run [rustup-init.exe](https://rustup.rs/) with the stable `x86_64-pc-windows-msvc` toolchain.
  Windows 10 also needs the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Windows 11 includes it.
- **macOS:** Install [CMake](https://cmake.org/download/) and both Rust targets, `aarch64-apple-darwin` and `x86_64-apple-darwin`.
  Run `sh scripts/build-whisper-macos.sh` once. It builds the speech program that the app contains.

### Run

Clone the repository, install the dependencies, and start the desktop app with hot reload.

```sh
git clone https://github.com/kstsu/yuyomi.git
cd yuyomi
npm ci
npm run tauri dev
```

To build your own installers, stop the development app and run `npm run tauri build`.
For one Mac app that runs on Apple silicon and Intel, add `-- --target universal-apple-darwin`.
Tauri writes the installers under `src-tauri/target/release/bundle/`.

## Contributing

Corrections to lessons, stories, and translations are welcome, especially from native speakers.
For changes larger than a small fix, open an issue first.
See the [contribution guide](CONTRIBUTING.md) for checks, data sources, and [how to add a language](CONTRIBUTING.md#add-a-language).

## Reporting issues

[Open an issue](https://github.com/kstsu/yuyomi/issues/new/choose) for a bug, a feature, a new language, or a content correction.

## License

The [MIT license](LICENSE) covers the code, app icons, and cat logos.
The [data credits and licenses](CREDITS.md) cover the course material, the audio, and the trailer.
The Japanese files `strokes.json`, `kanji.json`, and `vocab.json` under `src/data/ja` retain their share-alike terms when you redistribute or adapt them.
