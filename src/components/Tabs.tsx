import { ChosenLine, MotionButton } from './motion';

export function Tabs<T extends string | number>({ id, options, value, onChange, label, as = 'tabs' }: {
  id: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void; label: string; as?: 'tabs' | 'choice';
}) {
  return (
    <div className="tabs" role={as === 'tabs' ? 'tablist' : 'group'} aria-label={label}>
      {options.map(([v, text]) => {
        const chosen = v === value;
        const aria = as === 'tabs' ? { role: 'tab', 'aria-selected': chosen } : { 'aria-pressed': chosen };
        return (
          <MotionButton key={v} type="button" className={chosen ? 'tab active' : 'tab'} {...aria} onClick={() => onChange(v)}>
            {text}{chosen && <ChosenLine row={id} />}
          </MotionButton>
        );
      })}
    </div>
  );
}
