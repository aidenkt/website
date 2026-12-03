// Sets the brand page theme before first paint (saved choice, else the system setting). Loaded as a blocking
// script in <head>; it used to be inline, which the Content-Security-Policy no longer allows.
(function () {
  var t; try { t = localStorage.getItem('brand-theme'); } catch (e) {}
  if (t !== 'light' && t !== 'dark') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
})();
