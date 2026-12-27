(() => {
  const byId = id => document.getElementById(id);
  function load(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
  const stored = load('iu.rehearsalTakes');
  const takes = Array.isArray(stored) ? stored.filter(take => take?.finishedAt && Number.isFinite(Date.parse(take.finishedAt))) : [];
  const today = new Date();
  function dateKey(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
  const month = byId('practiceMonth'); month.value=dateKey(today).slice(0,7);
  const target = byId('weeklyGoal');
  const bar = byId('weeklyProgress');
  const saved = load('iu.weeklyGoal');
  let goal = Number.isInteger(saved) && saved>=1 && saved<=20 ? saved : 3;
  target.value=goal;
  function summary(note='') {
    const monday = new Date(today.getFullYear(),today.getMonth(),today.getDate()-((today.getDay()+6)%7));
    const week=takes.filter(take=>new Date(take.finishedAt)>=monday && new Date(take.finishedAt)<=today);
    const seconds=week.reduce((total,take)=>total+(Number(take.elapsed)||0),0);
    byId('practiceSummary').textContent=`${week.length} of ${goal} rehearsals this week · ${seconds}s of recorded practice.${note?' '+note:''}`;
    if(bar) bar.style.width = Math.min(100, Math.round((week.length / Math.max(1, goal)) * 100)) + '%';
    const remaining=goal-week.length;
    byId('practiceAdvice').textContent=remaining>0?`Schedule ${remaining} more ${remaining===1?'take':'takes'}. Try repeating your most recent topic and changing just one thing.`:'Target reached. Compare two takes and choose one skill to work on next week.';
  }
  function calendar() {
    if(!/^\d{4}-\d{2}$/.test(month.value)) return;
    const [year,m]=month.value.split('-').map(Number);
    const days=new Date(year,m,0).getDate();
    const counts=new Map();
    for(const take of takes){ const key=dateKey(new Date(take.finishedAt)); counts.set(key,(counts.get(key)||0)+1); }
    let total=0;
    const cells=Array.from({length:days},(_,i)=>{
      const day=i+1, count=counts.get(`${month.value}-${String(day).padStart(2,'0')}`)||0;
      const item=document.createElement('li');
      item.textContent=count?`${day} · ${count}`:String(day);
      item.setAttribute('aria-label',`Day ${day}: ${count} rehearsals`);
      if(count) item.className='has-practice';
      total+=count; return item;
    });
    const blanks=Array.from({length:(new Date(year,m-1,1).getDay()+6)%7},()=>{const item=document.createElement('li'); item.setAttribute('aria-hidden','true'); return item;});
    byId('practiceCalendar').replaceChildren(...blanks,...cells);
    byId('calendarCount').textContent=`${total} saved ${total===1?'take':'takes'} this month. Calendar starts on Monday.`;
  }
  byId('goalForm').addEventListener('submit',event=>{
    event.preventDefault(); goal=Number(target.value);
    try { localStorage.setItem('iu.weeklyGoal',JSON.stringify(goal)); summary('Target saved.'); }
    catch { summary('Storage unavailable; your target lasts until reload.'); }
  });
  month.addEventListener('change',calendar);
  byId('exportPractice').addEventListener('click',()=>{
    const tracks=['beginner','campus','meeting'];
    const builders=['star','debate','pitch'];
    const data={version:1,exportedAt:new Date().toISOString(),weeklyGoal:goal,takes,savedDrills:load('iu.savedDrills'),outline:load('interactup.speech-outline'),tracks:Object.fromEntries(tracks.map(id=>[id,load('iu.track.'+id)])),drafts:Object.fromEntries(builders.map(id=>[id,load('iu.builder.'+id)]))};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const link=document.createElement('a'); link.href=url; link.download='interactup-practice.json'; link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  summary(); calendar();
})();
