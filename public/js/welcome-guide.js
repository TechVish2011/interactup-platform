(() => {
  const dialog = document.getElementById('welcomeGuide');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const key = 'iu_welcome_motion_v1';
  const video = document.getElementById('welcomeGuideVideo');
  const button = document.getElementById('welcomeGuideContinue');
  const status = document.getElementById('welcomeGuideStatus');
  function seen() {
    try { if (localStorage.getItem(key) === '1') return true; } catch {}
    return document.cookie.split(';').some(value => value.trim() === `${key}=1`);
  }
  if (seen()) return;

  function unlock(message) {
    button.disabled = false;
    status.textContent = message;
  }
  function complete() {
    try { localStorage.setItem(key, '1'); } catch {}
    try { document.cookie = `${key}=1; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`; } catch {}
    video.pause();
    dialog.close();
    document.getElementById('main')?.focus({preventScroll:true});
  }
  function playedSeconds() {
    let total = 0;
    for (let i = 0; i < video.played.length; i++) total += video.played.end(i) - video.played.start(i);
    return total;
  }
  video.addEventListener('ended', () => {
    if (!button.disabled) return;
    if (Number.isFinite(video.duration) && playedSeconds() >= video.duration - 0.8) {
      unlock('Introduction complete. You can continue.');
      return;
    }
    status.textContent = 'Some of the video was skipped. Play the skipped section or read the transcript to continue.';
    let next = 0;
    for (let i = 0; i < video.played.length && video.played.start(i) <= next + 0.25; i++) next = video.played.end(i);
    if (Number.isFinite(video.duration) && next < video.duration - 0.25) video.currentTime = next;
  });
  function playbackUnavailable() {
    if (button.disabled) status.textContent = 'The video couldn’t play. Read the transcript below to continue.';
  }
  video.addEventListener('error', playbackUnavailable);
  video.querySelector('source')?.addEventListener('error', playbackUnavailable);
  document.getElementById('welcomeGuideRead').addEventListener('click', () => {
    video.pause();
    unlock('Introduction complete. You can continue.');
    button.focus();
  });
  button.addEventListener('click', complete);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (!button.disabled) complete();
    else {
      const transcript = document.getElementById('welcomeGuideTranscript');
      transcript.open = true;
      transcript.querySelector('summary').focus();
      status.textContent = 'Watch the video or finish the written introduction to continue.';
    }
  });
  window.addEventListener('storage', event => {
    if (event.key === key && event.newValue === '1' && dialog.open) complete();
  });
  dialog.showModal();
  document.getElementById('welcomeGuideTitle').focus();
})();
