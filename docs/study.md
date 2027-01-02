# Studying with yuyomi

The welcome screen sets your language and level. **Today** shows your daily counts, study record, and next step.
The language switch sits at the top of the window, left of the window buttons.
**Settings**, **Help**, and **About** sit under **More** in the menu.
**Help** answers common questions.

## Navigation

Press **Menu** at the top left. It opens a column of characters, one for each section.
Hover over a character or focus it to see its English name. To show English words instead, choose **English** for **Menu names** in **Settings**, under **Appearance**.
The arrow keys move between sections and `Enter` opens one. A section with several pages lists them beside it. `Esc` closes the menu.
Drag the title bar to move the window or double-click it to maximize.

| Keys | Japanese | Korean | Section | Pages |
| --- | --- | --- | --- | --- |
| `Ctrl+1` | 今 | 오늘 | Today | Daily session and learning path |
| `Ctrl+2` | 学 | 공부 | Study | Flashcards, decks, vocabulary, reading, script trainers, and Japanese kanji |
| `Ctrl+3` | 文 | 문법 | Grammar | Lessons, quizzes, and conjugation |
| `Ctrl+4` | 聞 | 듣기 | Listen | Listening practice |
| `Ctrl+5` | 話 | 발음 | Speak | Pronunciation and shadowing |
| `Ctrl+6` | 記 | 노트 | Notes | Journal and mistakes |
| `Ctrl+7` | 暦 | 기록 | Record | Study calendar and year poster |

The search icon and `Ctrl+F` open the same search. Search vocabulary, kanji, and grammar by meaning or spelling.
Search accepts kana, kanji, Hangul, romaji, and Korean romanization. Choose a result to open the item.

## Writing and typing

Both trainers have quizzes, animated stroke diagrams, and a canvas that checks each stroke.

- Japanese starts with hiragana and katakana, including dakuten and combined sounds. The path continues with basic words, grammar, and kanji.
  Kanji entries include readings, example words, and stroke order. KanjiVG supplies the stroke paths.
- Korean starts with basic Hangul letters, double consonants, and compound vowels. The trainer lets you build syllable blocks.
  The path continues with words, particles, verb endings, and TOPIK I vocabulary.

The typing converter turns romaji into kana and Revised Romanization into Hangul in answer fields.
Turn off the converter in **Settings** to use your own input method.

## Cards and decks

**Study now** starts with the oldest due cards. The default daily allowance is 10 new cards.
A session holds up to 75 cards in total. The summary explains any skipped listening or speaking steps.
Completed work counts in your study record even if you leave early.

On a flashcard, press `Space` to reveal the answer. Rate your recall with `1` for **Again**, `2` for **Hard**, `3` for **Good**, or `4` for **Easy**.
The scheduler uses the same ratings for built-in cards and your own cards.

Under **Study**, open **Decks**. Each card has a front, a back, an optional reading, and optional notes.
Clear **Study** on a deck to pause its reviews.
**Import file** accepts CSV, TSV, and text files. The desktop app also accepts Anki packages (`.apkg`).
Each Anki note becomes a new card with the first two fields as plain text.
Imports flatten cloze notes and omit pictures, sounds, and schedules.
The [storage reference](technical.md#storage) lists the size limits.

## Grammar, reading, and speech

**Conjugation** uses verbs and adjectives from the word lists. Beginners choose an answer. Other levels type the form.
Each answer includes the rule. Japanese forms include ます, ない, た, and て.
Korean drills cover the polite present, past, formal forms, 안 negatives, and 고 싶어요.

**Reading** sorts stories by how many of their words you have reviewed. Each story uses the course word list.
Select a word to see its reading, meaning, and level. Choose **Add to my cards** to study it later.
You can toggle furigana or romanization, show sentence translations, and play one sentence or the whole story.

Japanese vocabulary and flashcards can show UniDic pitch accents. A line marks high sounds and a drop marks the pitch change.
**Settings** can hide these marks.

Listening quizzes use the same [audio sources](technical.md#audio) as other pages.
In **Shadowing**, repeat an example sentence for your level as soon as you hear it.
Both speaking modes show a score out of 100 and mark differences by Japanese mora or Korean letter.
Replay the example and your recording to compare them.

## Notes and progress

The daily journal suggests recent words for one sentence and highlights words you know.
The mistakes notebook (間違いノート in Japanese and 오답 노트 in Korean) groups missed answers by day for practice.

**Record** shows a year of study as plain squares or round stamps. Hover over a day to see its work.
Month and day views show more detail. You can view one language or both together.
The record includes goals, totals, streaks, a seven-day review forecast, and milestones such as learning all hiragana or 100 words.

**Make my year poster** saves your stamps, streak, totals, and learned characters as a light or dark PNG.

## Appearance and sound

Choose **Match my computer**, **Light**, or **Dark** in **Settings**, under **Appearance**. The default accent is ink: black on the light theme and off-white on the dark one.
Five other presets and custom hex colors are available. The app adjusts text contrast.
Under **Sounds**, adjust the volume or mute feedback for correct answers, mistakes, card flips, and daily goals.
Web Audio generates these sounds without audio files.

## Desktop shortcuts

Closing the window hides yuyomi in the system tray. The tray menu includes **Study now**, **Quick review**, and **Look up clipboard**.
**Quit** waits up to five seconds for the last save. Shortcuts and reminders require the app to stay open.

| Default keys | Action |
| --- | --- |
| `Ctrl+Alt+K` | **Quick review** opens at the bottom right with up to 20 due cards. The flashcard keys work here too. Press `Esc` to close. With no due cards, the window says **All caught up**. |
| `Ctrl+Alt+L` | **Look up** opens near the pointer with a reading, meaning, level, audio, and **Add to my cards**. Words outside the course show no level and cannot be added. It can match 食べました to 食べる and 먹었어요 to 먹다. |

Under **Desktop** in **Settings**, disable a shortcut or change its keys.
Changes apply immediately. If another app already uses the keys, a message appears beside the field.

### Clipboard behavior on Windows

**Look up clipboard** reads the current clipboard without sending keys.
The selection shortcut saves the clipboard and sends `Ctrl+C` on demand.
It waits 600 milliseconds for the copy and uses up to 64 characters of plain text.
For late copies, such as in Remote Desktop, it keeps the snapshot for three more seconds.
If the copy arrives in time, the window shows the selection and the app tries to restore the clipboard.
A warning appears if restoration fails.

The app excludes the restored copy from clipboard history. Windows can still save or sync the original selection.
Clear the history with `Win+V` if needed. The app keeps no lookup history.
Adding a card saves the dictionary entry.

### Notifications and startup

The daily reminder starts enabled. It checks whether you have met your review goal.
**Gentle nudges** start disabled. They announce due cards while you are active.
By default they stop between 22:00 and 08:00, occur at least 90 minutes apart, and stop after three per day.
The daily reminder shares the gap. A Rust timer checks every five minutes and wakes earlier for the reminder time.

Nudges pause while yuyomi is in front, while you present, and during full-screen use.
Click a visible nudge to open **Quick review**. A later click in Notification Center opens the main window.
Restarting the app resets the nudge count.

**Start at sign-in** starts disabled. It adds a startup entry named yuyomi with `--minimized`.
Sign-in starts the app in the tray. A normal launch shows the window.
The system stores this setting separately from progress backups.

## Windows limitations

- In embedded terminals such as the VS Code terminal, Tabby, or Hyper, `Ctrl+C` can stop a program.
  Copy the text yourself and use **Look up clipboard**.
  For recognized terminal windows the shortcut sends no keys and reads the clipboard.
  These include Windows Terminal, Command Prompt, PowerShell, Git Bash, ConEmu, PuTTY, and WezTerm.
- Use **Look up clipboard** in elevated apps or apps that remap `Ctrl+C`.
  The selection shortcut skips the copy if the snapshot exceeds 8 MiB or has no restorable format.
  Text, rich text, images, and file lists can survive restoration.
  Private formats and formats that use handles may disappear, including parts of an Office copy.
- On layouts such as Polish or German, `Ctrl+Alt` may act as AltGr and type a character. Choose other keys.
  If Windows shows Alt hints in apps such as Notepad, press `Esc` and retry. A shortcut such as `Ctrl+Shift+L` avoids Alt.

## Mac and Linux

Lessons, cards, voices, and the pronunciation check are the same on every system. These parts differ:

- **Keys:** on a Mac, shortcuts inside the app use `⌘` instead of `Ctrl`. The two shortcuts for any app stay `Ctrl+Alt+K` and `Ctrl+Alt+L`. `Alt` is the Option key.
- **Look up on a Mac:** copy the word with `⌘C`, then press the shortcut. yuyomi does not press keys for you there.
- **Look up on Linux:** yuyomi reads the selection without copying it, so your clipboard stays as it is.
- **Wayland:** most Linux desktops now use Wayland, which does not let apps listen for keys in other apps. Use **Quick review** and **Look up clipboard** in the tray menu.
- **GNOME:** the tray needs the [AppIndicator extension](https://extensions.gnome.org/extension/615/appindicator-support/), which Ubuntu includes. Without it, open yuyomi again to bring back a closed window.
- **Nudges on Linux** cannot tell whether you are at the computer. On a Mac and on Linux, use Do Not Disturb while you present.

## Course limits

The [course comparison](../README.md#features) lists the bundled levels. Korean grades A and B roughly cover TOPIK levels 1 through 4.
The Japanese vocabulary list has 48 entries with example sentences. Every Korean entry has one.
Hangul stroke diagrams use simplified shapes for practice. They do not model calligraphy.
