/* global document, localStorage */
try {
  var root = document.documentElement;
  var t = localStorage.getItem('yuyomi-theme');
  if (t === 'system') root.removeAttribute('data-theme');
  else if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t);
  var a = JSON.parse(localStorage.getItem('yuyomi-accent') || '{}');
  for (var k in a) if (/^--color-(on-)?accent[a-z-]*$/.test(k) && typeof a[k] === 'string') root.style.setProperty(k, a[k]);
} catch { /* storage unavailable or unreadable: keep the defaults */ }
