(() => {
  const plans = [
    ['beginner','Seven-day beginner plan',[
      'Introduce yourself in one sentence and add an unexpected detail.',
      'Describe an everyday object without naming it.',
      'Tell a story with a beginning, a turning point, and an ending.',
      'Explain a favorite hobby to someone who has never tried it.',
      'State an opinion, give one reason, and add one example.',
      'Repeat yesterday’s talk with a deliberate pause before the key point.',
      'Record a one-minute talk and name one thing to improve next week.'
    ]],
    ['meeting','Meeting facilitation track',[
      'Open the meeting with its purpose, agenda, and decision deadline.',
      'Invite a quiet participant to contribute without putting them on the spot.',
      'Summarize two conflicting suggestions before asking for a decision.',
      'Close the meeting with owners, deadlines, and a check-in date.'
    ]],
    ['campus','Campus presentation track',[
      'Introduce a class project by explaining the problem it solves.',
      'Explain one piece of evidence and what it cannot prove.',
      'Hand off to a teammate by linking your point to theirs.',
      'Answer a skeptical question with a clear answer and one supporting detail.',
      'Deliver your opening, strongest result, and next step in one minute.'
    ]]
  ];
  const builders = [
    ['pitch','Founder pitch builder',[
      ['Audience','Who has this problem and how do you know?'],['Problem','What is hard or expensive today?'],
      ['Solution','What do you offer and why is it different?'],['Evidence','What have you tested or learned so far?'],['Ask','What specific action should the listener take?']
    ], 'Pitch your idea in one minute: audience, problem, solution, evidence, and ask.'],
    ['star','STAR interview answer',[
      ['Situation','What was happening? Give just enough context.'],['Task','What were you responsible for?'],
      ['Action','What did you personally do, and why?'],['Result','What changed? Include evidence if available.']
    ], 'Tell me about a challenge you handled using Situation, Task, Action, and Result.'],
    ['debate','Debate argument builder',[
      ['Claim','State one position that can be defended.'],['Evidence','Give a concrete example, data point, or source.'],
      ['Reasoning','Explain why the evidence supports your claim.'],['Rebuttal','Address the strongest objection fairly.']
    ], 'State your claim, support it with evidence, then answer the strongest objection.']
  ];
  function make(tag,text,className) {
    const node = document.createElement(tag);
    if (text) node.textContent=text;
    if (className) node.className=className;
    return node;
  }
  function load(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
  function save(key,value,status) {
    try { localStorage.setItem(key,JSON.stringify(value)); status.textContent='Saved in this browser.'; }
    catch { status.textContent='Browser storage unavailable. Changes last until this page closes.'; }
  }
  function rehearse(text) {
    const link=make('a','Rehearse','btn btn-ghost btn-sm');
    link.href='/speaker-booth?'+new URLSearchParams({drill:text});
    return link;
  }
  for (const [id,title,steps] of plans) {
    const key='iu.track.'+id, prior=load(key), checks=[];
    const card=make('section',null,'card card--flex'), count=make('p',null,'small muted u-mb0'),
          barWrap=make('div',null,'track-progress'), barFill=make('span'), status=make('p',null,'small muted u-mt12 u-mb0');
    count.setAttribute('aria-live','polite');
    barWrap.append(barFill);
    card.append(make('h2',title),count,barWrap);
    function progress() {
      const done = checks.filter(box=>box.checked).length;
      count.textContent=`${done} of ${steps.length} completed`;
      barFill.style.width = Math.round((done / steps.length) * 100) + '%';
    }
    steps.forEach((step,i)=>{
      const row=make('div',null,'track-row'), label=make('label'), box=make('input');
      box.type='checkbox'; box.className='track-check'; box.checked=Array.isArray(prior)&&prior[i]===true;
      label.append(box,document.createTextNode(`${id==='beginner'?'Day '+(i+1)+': ':''}${step}`));
      row.append(label,rehearse(step)); card.append(row); checks.push(box);
      box.addEventListener('change',()=>{ progress(); save(key,checks.map(item=>item.checked),status); });
    });
    progress(); card.append(status); document.getElementById('trackList').append(card);
  }
  for (const [id,title,fields,prompt] of builders) {
    const key='iu.builder.'+id, draft=load(key), card=make('section',null,'card card--flex');
    const body=make('div',null,'card-body'), actions=make('div',null,'btn-row u-mt16'),
          status=make('p',null,'small muted u-mt8 u-mb0'), copy=make('button','Copy draft','btn btn-ghost btn-sm');
    status.setAttribute('role','status'); copy.type='button'; body.append(make('h2',title));
    const entries=fields.map(([name,hint],i)=>{
      const group=make('div',null,'field'), label=make('label',name), input=make('textarea');
      input.id=id+'-'+i; label.htmlFor=input.id; input.placeholder=hint; input.rows=2; input.maxLength=1500;
      if(typeof draft?.[i]==='string') input.value=draft[i];
      group.append(label,input); body.append(group); return input;
    });
    entries.forEach(input=>input.addEventListener('input',()=>save(key,entries.map(item=>item.value),status)));
    copy.addEventListener('click',async()=>{
      if(!entries.some(item=>item.value.trim())) { status.textContent='Write part of your draft first.'; return; }
      try { await navigator.clipboard.writeText(fields.map(([name],i)=>`${name}: ${entries[i].value.trim()}`).join('\n\n')); status.textContent='Draft copied.'; }
      catch { status.textContent='Clipboard unavailable. You can select and copy the draft from the fields.'; }
    });
    actions.append(copy, rehearse(prompt));
    card.append(body, actions, status);
    document.getElementById('builderList').append(card);
  }
})();
