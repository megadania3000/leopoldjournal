// Applied before the stylesheet loads to avoid a flash between pages.
window.Appearance = (() => {
  const key = 'paws-appearance-v1';
  const defaults = { style: 'glass', theme: 'system' };
  let settings = { ...defaults };
  try { settings = { ...defaults, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch {}
  const media = matchMedia('(prefers-color-scheme: dark)');
  let themeTimer, styleTimer;
  function apply() {
    const root = document.documentElement;
    const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
    const theme = dark ? 'dark' : 'light';
    if (root.dataset.theme && root.dataset.theme !== theme) {
      root.classList.add('theme-changing');
      clearTimeout(themeTimer);
      themeTimer = setTimeout(() => root.classList.remove('theme-changing'), 320);
    }
    const style = settings.style === 'minimal' ? 'minimal' : 'glass';
    if (root.dataset.style && root.dataset.style !== style) {
      root.classList.add('style-changing');
      clearTimeout(styleTimer);
      styleTimer = setTimeout(() => root.classList.remove('style-changing'), 360);
    }
    root.dataset.style = style;
    root.dataset.theme = theme;
    document.dispatchEvent(new Event('paws:appearancechange'));
  }
  function set(next, remote = false) {
    if (!remote) for (const key of Object.keys(next)) window.PawsSync?.enqueue(key,next[key]);
    settings = { ...settings, ...next };
    try { localStorage.setItem(key, JSON.stringify(settings)); } catch {}
    apply();
  }
  function toggle() {
    // A quick toggle deliberately selects the opposite explicit theme.
    // Selecting System again restores automatic following of the OS.
    set({ theme: document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark' });
  }
  media.addEventListener('change', apply);
  apply();
  return { get: () => ({ ...settings }), set, toggle };
})();

