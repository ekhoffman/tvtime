// Inlined (not imported) into <head> via a blocking <script> tag in the root layout,
// so the correct theme is applied before first paint (no flash of the wrong theme).
export const themeInitScript = `
(function () {
  try {
    var stored = localStorage.getItem('theme');
    if (stored === 'light' || stored === 'dark') {
      document.documentElement.setAttribute('data-theme', stored);
    }
  } catch (e) {}
})();
`;
