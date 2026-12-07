try {
 const saved = localStorage.getItem('logicstack-theme');
 document.documentElement.dataset.theme = saved === 'dark' || saved === 'light' ? saved : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
} catch (_) { /* CSS system preference remains available. */ }
