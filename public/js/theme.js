(() => {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  let choice, button;
  try { choice = localStorage.getItem('theme'); } catch {}
  function render() {
    const dark = choice === 'dark' || (choice !== 'light' && system.matches);
    root.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#17162d' : '#FBF8F1');
    if (button) {
      button.setAttribute('aria-pressed', String(dark));
      button.firstElementChild.textContent = dark ? '☀' : '☾';
    }
  }
  render();
  system.addEventListener('change', render);
  document.addEventListener('DOMContentLoaded', () => {
    button = document.getElementById('themeToggle');
    button?.addEventListener('click', () => {
      choice = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('theme', choice); } catch {}
      render();
    });
    render();
  });
})();
