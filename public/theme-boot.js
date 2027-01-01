/* global document, localStorage */
// Runs before the page paints: apply the theme and accent saved last time, so a Light user never sees a dark
// first frame and a custom accent never flashes the default red.
// The real settings load asynchronously (src/lib/storage.ts); useTheme in App.tsx keeps these copies up to date
// (src/lib/themeBoot.ts writes them).
try {
  var root = document.documentElement;
  var t = localStorage.getItem('yuyomi-theme');
  if (t === 'system') root.removeAttribute('data-theme');
  else if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t);
  var a = JSON.parse(localStorage.getItem('yuyomi-accent') || '{}');
  for (var k in a) if (/^--color-(on-)?accent[a-z-]*$/.test(k) && typeof a[k] === 'string') root.style.setProperty(k, a[k]);
} catch { /* storage unavailable or unreadable: keep the defaults */ }
