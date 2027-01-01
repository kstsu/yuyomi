import { useEffect, useRef, type RefObject } from 'react';

export function useOutsidePress(ref: RefObject<HTMLElement | null>, active: boolean, onPress: () => void): void {
  const latest = useRef(onPress);
  useEffect(() => { latest.current = onPress; });
  useEffect(() => {
    if (!active) return;
    const onDown = (e: PointerEvent) => { if (!(e.target instanceof Node && ref.current?.contains(e.target))) latest.current(); };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [ref, active]);
}
