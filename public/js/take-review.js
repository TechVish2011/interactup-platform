(() => {
  const byId = id => document.getElementById(id);
  const key = 'iu.rehearsalTakes';
  const status = byId('takeStatus');
  const reviewBox = byId('takeReview');
  const ratings = ['Clarity', 'Structure', 'Delivery'];
  let takes = [], current;
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(value)) takes = value.filter(item => item && typeof item.id === 'string');
  } catch {}

  function update({detail: take}) {
    if (current?.id !== take.id) {
      ratings.forEach(name => { byId('take' + name).value = ''; });
      byId('takeNote').value = '';
      status.textContent = '';
    }
    current = take;
    byId('saveTake').disabled = !take.finishedAt;
    reviewBox?.classList.toggle('is-ready', Boolean(take.finishedAt));
    if (!take.finishedAt) {
      byId('takeMetrics').textContent = 'Complete a timed rehearsal to see pacing and filler feedback.';
      byId('takeFillers').textContent = '';
      return;
    }
    const words = take.transcript.trim().split(/\s+/).filter(Boolean).length;
    take.wpm = words ? Math.round(words * 60 / take.elapsed) : null;
    byId('takeMetrics').textContent = take.wpm !== null ? `${take.wpm} estimated words/minute · ${take.elapsed}s` : 'Add a transcript to estimate words per minute.';
    const parts = take.transcript.split(/(\b(?:u+m+|u+h+|like|you know|basically|actually)\b)/gi);
    const counts = new Map();
    parts.forEach((part, i) => { if (i % 2) counts.set(part.toLowerCase(), (counts.get(part.toLowerCase()) || 0) + 1); });
    const repeated = [...counts].some(([,count]) => count > 1);
    byId('takeFillers').replaceChildren(...(repeated ? parts.map((part, i) => {
      if (!(i % 2) || counts.get(part.toLowerCase()) < 2) return document.createTextNode(part);
      const mark = document.createElement('mark'); mark.textContent = part; return mark;
    }) : [document.createTextNode(take.transcript.trim() ? 'No repeated candidate fillers detected.' : 'No transcript yet.')]));
    if (repeated) byId('takeFillers').append(' — highlighted words may be intentional in context.');
  }

  const selects = ['A','B'];
  function showComparison() {
    selects.forEach(side => {
      const take = takes.find(item => item.id === byId('take' + side).value);
      const target = byId('takeDetails' + side);
      target.textContent = take ? `${take.elapsed}s · ${take.wpm ?? 'Unavailable'} WPM · ${take.ratings.join(' / ')}${take.note ? ` · ${take.note}\nReflection saved ${new Date(take.notedAt).toLocaleString()}` : ''}` : 'Select a saved take.';
    });
  }
  function rebuild() {
    selects.forEach((side,i) => {
      const select = byId('take' + side);
      select.replaceChildren(new Option('Select a take',''), ...takes.map(take => new Option(`${new Date(take.finishedAt).toLocaleString()} — ${take.topic}`,take.id)));
      select.value = takes[i]?.id || '';
    });
    showComparison();
  }
  function persist(message) {
    try { localStorage.setItem(key, JSON.stringify(takes)); status.textContent = message; }
    catch { status.textContent = 'Browser storage unavailable. Changes only last until this page closes.'; }
    rebuild();
  }
  byId('boothTopic').addEventListener('booth:take',update);
  byId('saveTake').addEventListener('click',() => {
    if (!current?.finishedAt) return;
    const {id,finishedAt,topic,elapsed,wpm} = current;
    const reflection = byId('takeNote').value.trim();
    const take = {id,finishedAt,topic,elapsed,wpm,note:reflection,notedAt:reflection ? new Date().toISOString() : null,ratings:ratings.map(name => `${name}: ${byId('take' + name).value || 'Unrated'}`)};
    takes = [take,...takes.filter(item => item.id !== id)].slice(0,20);
    persist('Take and reflection saved in this browser.');
  });
  byId('clearTakes').addEventListener('click',() => {
    if (!takes.length) return;
    const run = () => { takes = []; persist('Local rehearsal history cleared.'); };
    if (window.confirmAction) window.confirmAction('Clear all locally saved rehearsal takes?', run);
    else if (window.confirm('Clear all locally saved rehearsal takes?')) run();
  });
  selects.forEach(side => byId('take' + side).addEventListener('change',showComparison));
  rebuild();
})();
