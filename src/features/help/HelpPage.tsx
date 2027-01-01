import { ArrowRight, CaretDown } from '../../components/icons';
import { useApp, useLang } from '../../lib/store';
import { PageHeader } from '../../components/common';
import type { Faq } from '../../languages/types';
import { Disclosure, MotionButton } from '../../components/motion';
import { hotkeyParts } from '../../lib/hotkeys';
import { COMMAND_KEY, OS, type Os } from '../../lib/platform';

const Keys = ({ hotkey }: { hotkey: string }) => <>{hotkeyParts(hotkey).map((k) => <kbd key={k}>{k}</kbd>)}</>;

const HOW_LOOK_UP_READS: Record<Os, string> = {
  windows: 'To read the selection, yuyomi copies it for a moment and then puts back the text that was on your clipboard. Pictures, files and other formats it cannot hold are left alone: it then asks you to copy the word yourself and use Look up clipboard in the tray menu.',
  mac: 'On a Mac, copy the word with ⌘C first: yuyomi looks up what you copied last.',
  linux: 'yuyomi only reads the selection. Your clipboard stays as it is.',
};

const GENERAL: Faq[] = [
  { q: 'How do flashcards work?', a: 'The app uses spaced repetition (the FSRS method): it shows a card again just before you are likely to forget it. After you reveal the answer, rate yourself. Again means you forgot, and the card comes back soon. Hard, Good and Easy mean you remembered, and each one pushes the next review further out: minutes, then days, then weeks. Doing your reviews every day is the most useful habit you can build.' },
  { q: 'What does Study now do?', a: 'It runs one short session for the day, about 15 minutes at most: your due reviews first, then new cards up to your daily limit, then one listening question and one sentence to say out loud, and a short summary at the end. Everything counts in your study record exactly as if you did each part on its own page. You can leave at any time with Finish later: what you did is saved, and the button on Today continues where you stopped. If listening or speaking is not set up yet, that step is skipped and the summary says how to turn it on.' },
  { q: 'How strict is Type what you hear in Listening?', a: 'It accepts the exact spelling and also any spelling that sounds the same, because you only heard the word. Typing practice that starts from a written prompt, like Conjugation, asks for the exact spelling.' },
  { q: 'What is shadowing?', a: 'Speak > Shadowing plays an example sentence. Repeat it straight away, copying the rhythm and melody as well as the sounds. The app scores your take sound by sound, the same way as Pronunciation practice, so it needs the same one-time speech download. The sentences are the examples for your level.' },
  { q: 'How many new cards should I learn per day?', a: 'Start with 10. Every new card creates reviews for weeks, so a small number you keep up beats a big number you give up on. You can change it in Settings.' },
  { q: 'Can I make my own cards?', a: 'Yes. Open Study > Decks and press New deck, then Add card. Each card has a front and a back, and can have a reading and notes. Your cards are scheduled like the built-in ones and count toward your reviews, streak and study record. Untick Study in a deck to leave it out of reviews for a while. Built-in word lists cannot be edited.' },
  { q: 'Can I bring in my Anki decks?', a: 'Yes, in the desktop app. In Study > Decks press Import file and pick an Anki package (.apkg) or a CSV, TSV or text file. From Anki, the first field of each note becomes the front and the second the back. Pictures and sounds are not imported, and every card starts as new. If Anki made the file with its newest format and yuyomi cannot read it, export again in Anki with "Support older Anki versions" ticked. A text file from Anki\'s "Notes in Plain Text" export works too. Your deck cards are kept in their own file next to your progress, and the backup in Settings includes them.' },
  { q: 'How does the pronunciation check work?', a: 'Open Pronunciation practice, or press "Practice saying it" on any card. Listen to the example, press Record, say the word and press Stop. The Whisper speech recognizer, running offline on your computer, writes down what it heard. The app compares that sound by sound with the word and gives you a score from 0 to 100, marking each sound as matched, different, missing or extra. The first time, it downloads the speech engine and model (about 160 MB). Speak clearly in a quiet room. Very short words, such as a single sound, are harder to recognize.' },
  { q: 'Where does the audio come from?', a: 'Many words have a recording by a native speaker, and those play first. Everything else is spoken by the free offline voice, which you can download in Settings. If neither is available, the app uses a voice from your system for the language, if one is installed.' },
  { q: 'How do I find my way around?', a: 'Press Menu at the top left. It opens a column of characters, one for each area: Today, Study, Grammar, Listen, Speak, Notes and Record. Point at one, or move to it with the keyboard, to see its English name. Areas with more than one page list them beside it. Settings, Help and About are under More. If you would rather read English words in the menu, choose English under Menu names in Settings > Appearance. The language you study is at the top of the window, next to the window buttons.' },
  { q: 'How do daily goals and streaks work?', a: 'Your daily goal has two parts: minutes studied (counted while you actively use the study pages) and reviews (flashcard and quiz answers). Any study on a day keeps your streak going: a review, a lesson, a journal sentence, a pronunciation attempt or a minute of study. Each studied day gets a stamp in your study record, and the stamp grows with how much you did.' },
  { q: 'How does Reading work?', a: 'Study > Reading has short stories written only with words from the app\'s word lists, so the words you learn on flashcards turn into real reading. Each story shows how many of its words you already know: a word counts once you have reviewed its card. The stories you can read most easily come first, and every story is open to you. Tap or press Enter on any word: its reading, meaning and level appear on the left, where you can hear it or add it to your cards. You can turn furigana and romanization on or off, show the English translation of each sentence, and play one sentence or the whole story. When you finish, press I finished this story: it counts toward your study record.' },
  { q: 'What is the mistakes notebook?', a: 'Notes > Mistakes collects what you got wrong: flashcards you marked Again, wrong quiz, listening and grammar answers, and pronunciation scores under 60. They are grouped by day. Practice them in short rounds and they leave the notebook once you mark them as learned.' },
  { q: 'What are the forecast and milestones on the Record page?', a: 'The forecast counts the flashcards that will be due on each of the next 7 days, so you can see a busy day coming. Days change at midnight, and cards you are behind on count as today. Milestones are small marks of progress, like all hiragana learned or a 7-day streak. They show the day you reached them when it is known, and the next ones show how far along you are.' },
  { q: 'Can I save a picture of my year?', a: 'Yes. Open Record and press "Make my year poster". Pick the year and a light or dark look, then Save as PNG.' },
  { q: 'What do the levels change?', a: 'Beginner shows romanization and only the first exam level. Intermediate hides romanization, so you read the native script, and adds the next levels. Advanced lets you turn all reading help off. Change your level in Settings. The Today page tells you when you are ready to move up.' },
  { q: 'Can I practice stroke order without a mouse?', a: 'Drawing a character needs a mouse, a pen or a touch screen. The stroke order animation and its Replay button work with the keyboard alone.' },
  { q: 'Can I review without opening the app?', a: 'Yes, while yuyomi runs (also from the system tray). Press Ctrl+Alt+K in any app and a small quick review window opens with the cards that are due. Space shows the answer, 1 to 4 rate it, Esc closes it. Ratings count exactly like the Flashcards page. Change the keys in Settings > Desktop, or use Quick review in the tray menu.' },
  { q: 'How do I look up a word I see in another app?', a: 'Select a Japanese or Korean word anywhere (a browser, a PDF, a chat) and press Ctrl+Alt+L. yuyomi shows its reading, meaning and level, plays it, and can add it to your flashcards. ' + HOW_LOOK_UP_READS[OS] + ' Nothing you look up is saved or sent anywhere. Inflected words are traced back to their dictionary form, for example 食べました to 食べる and 먹었어요 to 먹다.' },
  { q: 'What are gentle nudges?', a: 'An optional notification when cards are due while you are at your computer. They are off until you turn them on in Settings > Desktop. You choose how many a day (3 by default), how far apart (90 minutes) and quiet hours (22:00 to 08:00). Nudges never come while you present or use an app full screen, or while you are away from the keyboard. Clicking one opens quick review.' },
  { q: 'Can yuyomi start when I sign in?', a: 'Yes. Turn on "Start yuyomi when I sign in" under Settings > Desktop. It starts quietly in the system tray, so the hotkeys, nudges and the daily reminder are ready. Opening yuyomi yourself still shows the window.' },
  { q: 'Do I need a Japanese or Korean keyboard?', a: 'No. Answer fields have a built-in converter: type romaji and it turns into kana (kana → かな, capital letters give katakana), or type Revised Romanization and it turns into Hangul (hangeul → 한글). "How to type" under each field lists the rules. If you prefer your system\'s Japanese or Korean keyboard, choose "Use my own keyboard" under the field or in Settings > Language. Answers are checked the same way either way, so kana from that keyboard, katakana and converted romaji all count.' },
  { q: 'How does the conjugation drill work?', a: 'Open Grammar > Conjugation. It asks one form of a verb or adjective from your word list, such as the て form of 食べる or the past of 먹다. Start with Basics; More forms and All forms add the rest. Beginners pick from four answers, other levels type them, and you can switch at any time. After each answer you see the rule. Forms you miss come up more often, every answer counts toward your study record, and misses go to the mistakes notebook.' },
  { q: 'Is my data private?', a: 'Yes. Everything is stored on your computer. Nothing is sent to the internet except the downloads you start yourself (voices, recordings and the speech model). You can export a backup in Settings.' },
];

function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="faq-list">
      {items.map((f) => (
        <Disclosure key={f.q} className="faq disclosure" summary={f.q} caret={<CaretDown />}>
          <p>{f.a}</p>
        </Disclosure>
      ))}
    </div>
  );
}

export function HelpPage() {
  const { nav, state } = useApp();
  const { lang } = useLang();
  return (
    <section>
      <PageHeader title="Help" sub="Answers to common questions, and how to get started." />
      <div className="card raised help-start">
        <h2>Where do I start?</h2>
        <p className="prose">{lang.pathIntro}</p>
        <MotionButton className="btn primary" onClick={() => nav('path')}>Open the learning path<ArrowRight /></MotionButton>
      </div>
      <h2 className="examples-title">Learning {lang.name}</h2>
      <FaqList items={lang.faq} />
      <h2>Using the app</h2>
      <FaqList items={GENERAL} />
      <h2>Keyboard shortcuts</h2>
      <dl className="shortcuts card">
        <dt><kbd>Space</kbd></dt><dd>Show the flashcard answer</dd>
        <dt><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd></dt><dd>Rate a flashcard: Again, Hard, Good or Easy</dd>
        <dt><kbd>Enter</kbd></dt><dd>Check your answer, then go to the next question, in typing quizzes</dd>
        <dt><kbd>1</kbd><kbd>2</kbd></dt><dd>In mistakes practice: still learning, or I knew it</dd>
        <dt><kbd>{COMMAND_KEY}</kbd><kbd>F</kbd></dt><dd>Search words, kanji and grammar. Arrow keys choose a result, Enter opens it, Esc closes the search</dd>
        <dt><kbd>{COMMAND_KEY}</kbd><kbd>1</kbd> to <kbd>7</kbd></dt><dd>Open Today, Study, Grammar, Listen, Speak, Notes or Record</dd>
        <dt><kbd>↑</kbd><kbd>↓</kbd></dt><dd>In the menu: move between areas or pages</dd>
        <dt><Keys hotkey={state.settings.quickReviewHotkey} /></dt><dd>In any app: open quick review{state.settings.quickReviewEnabled ? '' : ' (turned off in Settings)'}</dd>
        <dt><Keys hotkey={state.settings.lookupHotkey} /></dt><dd>In any app: look up the selected word{state.settings.lookupEnabled ? '' : ' (turned off in Settings)'}</dd>
        <dt><kbd>Esc</kbd></dt><dd>Close the quick review or look up window</dd>
      </dl>
    </section>
  );
}
