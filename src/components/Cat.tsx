/** The yuyomi cat, drawn in the current text color. */
export function Cat({ className = 'cat' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
      <path fill="currentColor" d="M28 13L44 23L61 13V34C76 42 85 54 85 68Q85 84 67 84H33C9 84 8 55 28 52C20 64 27 71 40 69C49 68 53 62 52 53Q28 52 28 33Z" />
    </svg>
  );
}
