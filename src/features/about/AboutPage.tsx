import { LANGUAGES } from '../../languages';

export function AboutPage() {
  return (
    <section>
      <h1>About</h1>
      <div className="card">
        <p>An offline desktop app for learning languages from zero. Version 0.1.0.</p>
        <p>Built with Tauri, React and TypeScript. Scheduling by <a href="https://github.com/open-spaced-repetition/ts-fsrs" target="_blank" rel="noreferrer">ts-fsrs</a> (MIT).
          Speech recognition by <a href="https://github.com/ggml-org/whisper.cpp" target="_blank" rel="noreferrer">whisper.cpp</a> (MIT) with OpenAI Whisper models (MIT), downloaded on first use.
          Kana conversion by <a href="https://github.com/WaniKani/WanaKana" target="_blank" rel="noreferrer">WanaKana</a> (MIT). Font: Noto Sans JP (SIL Open Font License 1.1).</p>
      </div>
      {LANGUAGES.filter((l) => l.available).map((l) => (
        <div key={l.id} className="card">
          <h2>{l.name} data — credits & licenses</h2>
          {l.credits}
        </div>
      ))}
      <p className="muted small">Full details in CREDITS.md. Data under CC BY-SA is redistributed under the same license.</p>
    </section>
  );
}
