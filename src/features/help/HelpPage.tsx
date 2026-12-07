import { useApp, useLang } from '../../lib/store';

const GENERAL = [
  { q: 'How do flashcards (SRS) work?', a: 'Spaced repetition shows a card again just before you are likely to forget it. After you reveal the answer, rate yourself: Again (forgot — see it again soon), Hard, Good (remembered) or Easy. Good answers push the next review further out: minutes, then days, then weeks. This app uses the FSRS algorithm. Doing your reviews every day is the single most effective habit.' },
  { q: 'How many new cards should I learn per day?', a: 'Start with 10. Every new card creates reviews for weeks, so a modest daily number you keep up beats a big number you abandon. Change it in Settings.' },
  { q: 'How does the pronunciation check work?', a: 'Open Pronunciation practice (or "Practice saying it" on any card). Play the native reference, press Record, say the word, press Stop. Whisper (running offline on your PC) writes down what it heard, the app converts both to sound units, and compares them. You get a 0–100 score and each sound is marked ok / wrong / missing / extra. The first time, it downloads the speech engine and model (~160 MB). Speak clearly in a quiet room; very short words (a single sound) are harder for the recognizer.' },
  { q: 'Where does the audio come from?', a: 'From your operating system\'s text-to-speech voices. If you see a warning about a missing voice, follow its instructions to install the language\'s speech pack in Windows Settings, then restart the app.' },
  { q: 'How do daily goals and streaks work?', a: 'Your daily goal has two rings: minutes studied (counted while you are actively using study pages) and reviews (flashcards and quiz answers). A day counts toward your streak if you do anything: a review, a lesson, a pronunciation attempt or a minute of study. The heatmap darkens the more you do.' },
  { q: 'What do the levels change?', a: 'Beginner shows romanization and only the first exam level. Intermediate hides romanization (you read the native script) and adds the next levels. Advanced lets you turn reading aids off. Change level in Settings; the dashboard suggests moving up when you are ready.' },
  { q: 'Can I practise stroke order without a mouse?', a: 'Drawing a character needs a pointing device: a mouse, a pen or a touch screen. The stroke-order animation and its Replay button work with the keyboard alone.' },
  { q: 'Is my data private?', a: 'Yes. Everything is stored locally on your computer. Nothing is sent to the internet except the one-time speech model download. Export a backup from Settings.' },
];

export function HelpPage() {
  const { nav } = useApp();
  const { lang } = useLang();
  return (
    <section>
      <h1>Help & getting started</h1>
      <div className="card">
        <h2>Where do I start?</h2>
        <p>{lang.pathIntro}</p>
        <button className="btn primary" onClick={() => nav('path')}>Open the learning path</button>
      </div>
      <h2>{lang.name}</h2>
      {lang.faq.map((f) => <details key={f.q} className="card faq"><summary>{f.q}</summary><p>{f.a}</p></details>)}
      <h2>Using the app</h2>
      {GENERAL.map((f) => <details key={f.q} className="card faq"><summary>{f.q}</summary><p>{f.a}</p></details>)}
      <div className="card">
        <h2>Keyboard shortcuts</h2>
        <ul><li><kbd>Space</kbd> show flashcard answer</li><li><kbd>1</kbd>–<kbd>4</kbd> Again / Hard / Good / Easy</li><li><kbd>Enter</kbd> check / next in typing quizzes</li></ul>
      </div>
    </section>
  );
}
