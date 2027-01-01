# Contributing to yuyomi

For a small fix, start with a branch. For larger changes, [open an issue](https://github.com/kstsu/yuyomi/issues/new/choose) to discuss the idea first.
The [issue forms](.github/ISSUE_TEMPLATE) cover bugs, feature requests, language requests, and content errors.

## Prepare a change

1. Fork [yuyomi](https://github.com/kstsu/yuyomi) and create a branch in your fork.
2. Follow [Build from source](README.md#build-from-source).
3. Find the relevant module in the [project structure](docs/technical.md#project-structure).
4. Load new pages and large data files only when needed. Avoid heavy dependencies. Check [memory use](docs/technical.md#memory-use) for changes that affect idle processes.
5. For new data, verify that the license permits redistribution. Add the source and license to [CREDITS.md](CREDITS.md).

For frontend work, `npm run dev` starts Vite in a browser. Use the desktop build for microphone transcription, tray actions, and notifications.

## Check a change

Before opening a pull request, run these commands at the repository root.

```powershell
npm test
npm run lint
npm run build
```

Vitest runs once. ESLint checks TypeScript and React hooks. The production build runs the TypeScript compiler and Vite.
[The ESLint shim](eslint-ts6-shim.cjs) loads the TypeScript 6 API from `@typescript/typescript6` for linting.
The build uses TypeScript 7. Remove the shim when typescript-eslint supports the TypeScript 7 package.

For Rust changes, run these additional checks in `src-tauri`.

```powershell
cargo clippy --all-targets
cargo test
```

<details>
<summary>Test coverage by area</summary>

Vitest covers the following behavior.

- Scheduling tests cover FSRS, queue order, the daily session, skipped steps, the card limit, summaries, and the **Today** button.
- Language tests cover kana conversion, kanji readings in transcripts, jamo, sound changes, romanization, pronunciation scores, and stroke checks.
  They also check typing, answer matching, conjugation classes and irregulars, drill logic, and shadowing examples.
- Activity tests cover calendar grids, streaks, the year poster, journal matches, and the mistakes notebook.
- Interface tests cover colors, contrast, navigation, links, sounds, playback races, and audio and speech engine checks.
- Storage tests cover validation, migration, and save and load failures.
- Desktop tests cover settings, shortcut validation and capture, mini window messages, timeouts, retries, due cards, ratings, new cards, and lookup matches.

Rust tests cover shortcut parsing and pausing, reminders, quiet hours across midnight, daily caps, notification gaps, idle and presentation states, and clock changes.
Clipboard tests cover text cleanup, length limits, terminal detection, key order, copy timing, snapshot limits, and restore retries.
Other tests check script detection, dictionary forms, mini window placement, and requests.

</details>

## Publish a release

1. Set the same version in `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`. Run `npm install` and `cargo check` to update both lock files.
2. Merge the change, then tag it on `main` and push the tag, for example `git tag v0.1.0` and `git push origin v0.1.0`.
3. The [release workflow](.github/workflows/release.yml) runs the checks, builds the installers for Windows, Mac, and Linux, installs and starts each one, and attaches them to a draft release.
4. Look at the screenshots that the workflow saved. Install a file from the draft, try the app, and then publish the release. The download links in the README then give people these files.

To build the installers without a release, run the workflow by hand from the **Actions** tab.

## Rebuild course data

For a rebuild, connect to the internet. Put `curl`, `tar`, and `bzip2` on `PATH` for the Tatoeba step.

Run `npm run data` to rebuild vocabulary, kanji, strokes, and recording indexes under `src/data`.
For just the recording indexes, run `node scripts/build-data.mjs audio`.
The script matches recordings to words and sentences. It caches downloads under `.cache/`.
Use `npm run data -- --refresh` to ignore that cache.
[Course source revisions](CREDITS.md) pin the GitHub inputs. [Tatoeba exports](scripts/audio-data.mjs) can change between downloads.

To check the [course counts](README.md#features) against the bundled data, run these commands in PowerShell.

```powershell
foreach ($lang in 'ja','ko') {
	$words = Get-Content -Raw -Encoding utf8 "src/data/$lang/vocab.json" | ConvertFrom-Json
	$stories = Get-Content -Raw -Encoding utf8 "src/data/$lang/stories.json" | ConvertFrom-Json
	$lessons = Select-String -Path "src/data/$lang/grammar.ts" -Pattern 'id:'
	$examples = @($words | Where-Object { $_.ex })
	"$lang $($words.Count) words, $($examples.Count) with examples, $($stories.Count) stories, $(@($lessons).Count) lessons"
}
(Get-Content -Raw -Encoding utf8 src/data/ja/kanji.json | ConvertFrom-Json).Count
```

## Add a language

Use the existing [Japanese](src/languages/ja) and [Korean](src/languages/ko) configurations as examples.
The shared dashboard, cards, grammar, listening, speech, calendar, and settings pages use the language configuration.

1. Extend `LangId` in [types.ts](src/lib/types.ts) and `isLang` in [guards.ts](src/lib/guards.ts).
2. Create `src/data/<id>/`. Supply `vocab.json` with `id`, `w`, `r`, `m`, `level`, and optional `ex` fields.
   Add `grammar.ts` with a `GrammarLesson[]` array. Include a recording index in `audio.json`.
3. Export a [LanguageConfig](src/languages/types.ts) from `src/languages/<id>/index.tsx`. Supply the following fields.
   - Set the names, availability, scripts, exam name, `exams`, `levels`, and reading aid labels.
   - Set `ttsLocale`, `whisperLanguage`, and `voiceHelp`.
   - Implement `normalize`, `toUnits`, `romanize`, and `toNativeInput`. Add `readTranscript` or `pronunciationHint` as needed.
   - Provide `vocab`, `vocabFor`, `vocabCardId`, `decks`, `cardView`, `grammar`, and `pronunciationPool`.
   - Define `path`, `pathIntro`, `faq`, `stats`, `progressFacts`, and `credits`.
   - Register script trainers in `modules` under **Study**.
4. Register the language in `LANGUAGES` and both lazy loader maps in [the registry](src/languages/index.ts).
5. Add optional `glyph` entries in [nav.ts](src/lib/nav.ts). The [rail](src/components/Rail.tsx) otherwise uses the first letter of the English label.
6. Check engine support before allowing the language in [transcribe](src-tauri/src/whisper.rs) and [tts_speak](src-tauri/src/tts.rs).
7. Add any required font in [fonts.css](src/fonts.css). Test the normalizer, input conversion, and language rules.
