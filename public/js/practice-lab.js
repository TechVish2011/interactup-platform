(() => {
  const fields = ['opening', 'point', 'closing'].map(id => document.getElementById(id));
  const pace = document.getElementById('wpm');
  const output = document.getElementById('speechTime');
  const status = document.getElementById('outlineStatus');
  const boothLink = document.getElementById('openBoothWithOutline');
  const key = 'interactup.speech-outline';
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    fields.forEach(field => { if (typeof saved?.[field.id] === 'string') field.value = saved[field.id]; });
  } catch {}

  function estimate() {
    const words = fields.map(field => field.value).join(' ').trim().split(/\s+/).filter(Boolean).length;
    const wpm = Math.max(60, Math.min(240, Number(pace.value) || 130));
    const seconds = Math.ceil(words * 60 / wpm);
    output.textContent = `${words} ${words === 1 ? 'word' : 'words'} · ${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
    if (boothLink) {
      const hook = fields[0].value.trim() || fields[1].value.trim();
      boothLink.href = hook ? '/speaker-booth?' + new URLSearchParams({ drill: hook.slice(0, 180) }) : '/speaker-booth';
    }
  }

  fields.forEach(field => field.addEventListener('input', () => {
    estimate();
    try {
      localStorage.setItem(key, JSON.stringify(Object.fromEntries(fields.map(item => [item.id, item.value]))));
    } catch { status.textContent = 'Browser storage is unavailable. Download your outline to keep it.'; }
  }));
  pace.addEventListener('input', estimate);
  document.getElementById('exportOutline').addEventListener('click', () => {
    if (!fields.some(field => field.value.trim())) {
      status.textContent = 'Write at least one part of your outline before downloading.';
      fields[0].focus();
      return;
    }
    const headings = ['Opening hook', 'Main point and example', 'Closing takeaway'];
    const text = fields.map((field, i) => `${headings[i]}\n${field.value.trim()}`).join('\n\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'interactup-speech-outline.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'Outline download started.';
  });
  estimate();
})();
