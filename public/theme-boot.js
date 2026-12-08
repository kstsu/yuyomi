/* global document, localStorage */
// Runs before the page paints: apply the theme saved last time, so a Light user never sees a dark first frame.
// The real settings load asynchronously (tauri-plugin-store); useTheme in App.tsx keeps this copy up to date.
try {
  var t = localStorage.getItem('kotoba-theme');
  if (t === 'system') document.documentElement.removeAttribute('data-theme');
  else if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch { /* storage unavailable: keep the dark default */ }
