import { useApp, useLang } from '../../lib/store';
import { describePitch, pitchPattern } from './pitch';
import { usePitchMap } from './pitchData';

/**
 * The reading with a line over the high morae and a small drop mark after the accent kernel.
 * Renders nothing for languages other than Japanese, when the setting is off, or when the word has no accent.
 */
export function PitchAccent({ id, reading }: { id: string; reading: string }) {
  const { state } = useApp();
  const { lang } = useLang();
  const on = lang.id === 'ja' && state.settings.showPitch;
  const map = usePitchMap(on);
  const kernels = map?.[id];
  const pattern = kernels ? pitchPattern(reading, kernels[0]) : null;
  if (!kernels || !pattern) return null;
  const others = kernels.slice(1);
  const label = describePitch(pattern, others);
  return (
    <span className="pitch" role="img" aria-label={label} title={label} lang="ja">
      <span className="pitch-line" aria-hidden="true">
        {pattern.morae.map((m, i) => (
          <span key={i} className={`pitch-mora${pattern.high[i] ? ' high' : ''}${pattern.kernel === i + 1 ? ' drop' : ''}`}>{m}</span>
        ))}
        {pattern.kind === 'odaka' && <span className="pitch-particle" />}
      </span>
      {others.length > 0 && <span className="pitch-also" aria-hidden="true">also {others.map((k) => (k === 0 ? 'flat' : k)).join(', ')}</span>}
    </span>
  );
}
