import { version } from '../../../package.json';
import { ExternalLink, LineSkeleton, PageHeader } from '../../components/common';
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
      <PageHeader title="About" sub={`A free, offline desktop app for learning Japanese and Korean from zero. Version ${version}.`} />
      <div className="prose">
      <div className="card">
        <h2>Built with</h2>
        <p>Tauri, React and TypeScript. Scheduling by <ExternalLink href="https://github.com/open-spaced-repetition/ts-fsrs">ts-fsrs</ExternalLink> (MIT).
          Speech recognition by <ExternalLink href="https://github.com/ggml-org/whisper.cpp">whisper.cpp</ExternalLink> (MIT) with OpenAI Whisper models (MIT), downloaded on first use.
          Kana conversion by <ExternalLink href="https://github.com/WaniKani/WanaKana">WanaKana</ExternalLink> (MIT). Icons by <ExternalLink href="https://phosphoricons.com">Phosphor</ExternalLink> (MIT).
          Animation by <ExternalLink href="https://motion.dev">Motion</ExternalLink> (MIT). The poster Save dialog uses tauri-plugin-dialog (MIT/Apache-2.0).
          Sounds are made in the app with Web Audio, so there are no audio files.
          Fonts: Geist, Noto Sans JP and Noto Sans KR (SIL Open Font License 1.1).</p>
      </div>
      {configs.length === 0 && <div className="card"><LineSkeleton lines={3} label="Loading credits" /></div>}
      {configs.map((l) => (
        <div key={l.id} className="card">
          <h2>{l.name} data: credits and licenses</h2>
          {l.credits}
        </div>
      ))}
      <p className="muted small">Full details are in CREDITS.md. Data under CC BY-SA is shared under the same license.</p>
      </div>
    </section>
  );
}
