import { ExternalLink } from '../../components/common';
import { useEffect, useState } from 'react';
import { LANGUAGES, loadLanguage } from '../../languages';
import type { LanguageConfig } from '../../languages/types';

export function AboutPage() {
  const [configs, setConfigs] = useState<LanguageConfig[]>([]);
  useEffect(() => {
    let cancelled = false;
    void Promise.all(LANGUAGES.filter((l) => l.available).map((l) => loadLanguage(l.id)))
      .then((c) => { if (!cancelled) setConfigs(c); }).catch((e) => console.error(e));
    return () => { cancelled = true; };
  }, []);
  return (
    <section>
      <h1>About</h1>
      <div className="card">
        <p>An offline desktop app for learning languages from zero. Version 0.1.0.</p>
        <p>Built with Tauri, React and TypeScript. Scheduling by <ExternalLink href="https://github.com/open-spaced-repetition/ts-fsrs">ts-fsrs</ExternalLink> (MIT).
          Speech recognition by <ExternalLink href="https://github.com/ggml-org/whisper.cpp">whisper.cpp</ExternalLink> (MIT) with OpenAI Whisper models (MIT), downloaded on first use.
          Kana conversion by <ExternalLink href="https://github.com/WaniKani/WanaKana">WanaKana</ExternalLink> (MIT). Font: Noto Sans JP (SIL Open Font License 1.1).</p>
      </div>
      {configs.map((l) => (
        <div key={l.id} className="card">
          <h2>{l.name} data — credits & licenses</h2>
          {l.credits}
        </div>
      ))}
      <p className="muted small">Full details in CREDITS.md. Data under CC BY-SA is redistributed under the same license.</p>
    </section>
  );
}
