import { useLang } from '../../lib/store';

export function StatsRow() {
  const { lang, progress } = useLang();
  return (
    <dl className="stats">
      {lang.stats(progress).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}
