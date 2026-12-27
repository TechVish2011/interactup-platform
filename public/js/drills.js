(() => {
  const drills = {
    'Public speaking': [
      'Introduce yourself without mentioning your job or college.', 'Open a talk with a question the audience can answer silently.', 'Explain a hobby using a three-step structure.', 'Tell a story that starts in the middle of the action.', 'Describe a place using three senses.', 'Sum up a talk in one sentence worth remembering.', 'Explain a difficult idea using an everyday object.', 'Deliver the same opening in a formal and a conversational tone.', 'Describe a setback and what you changed afterward.', 'End a talk with one action the audience can take today.'
    ],
    Debate: [
      'Defend a four-day workweek in 60 seconds.', 'Make the strongest case against your own view on AI-assisted grading.', 'Separate fact, value and policy claims in a debate on remote internships.', 'Explain what evidence would change your mind on mandatory campus attendance.', 'Answer an objection without repeating your opening claim.', 'Identify one shared goal between people on opposite sides of a policy debate.', 'Propose a realistic compromise on open-source AI regulation.', 'Deliver a rebuttal that dismantles the argument without attacking the speaker.', 'Compare two hiring approaches using the exact same criteria.', 'Give a closing summary that names the main clash and your strongest proof.'
    ],
    Interviews: [
      'Answer Tell me about yourself in under one minute.', 'Describe a conflict using situation, task, action, and result.', 'Explain a gap or setback without apologizing for it.', 'Describe a time you acted on tough feedback.', 'Talk through how you prioritize competing deadlines.', 'Explain a project to an interviewer outside your field.', 'Describe a mistake and the system you built to prevent a repeat.', 'Offer a concrete example of taking initiative.', 'Answer Why this role with two specific details about the team.', 'Ask three questions that reveal how the team really works.'
    ],
    Presentations: [
      'Explain a chart using one comparison and one takeaway.', 'Replace a jargon-heavy project title with a plain-English promise.', 'Present a recommendation before giving the background.', 'Transition between two unrelated slides without saying next slide.', 'Explain what your data cannot tell you.', 'Turn five bullet points into a before-and-after story.', 'Deliver a project update in a problem, progress, and next-step format.', 'Recover from a missing slide by summarizing the key idea aloud.', 'Answer a question cleanly when you do not know the answer.', 'Close a group presentation by recapping each contributor’s main point.'
    ],
    Leadership: [
      'Delegate a task by stating the outcome, owner, and deadline.', 'Give specific feedback about a missed commitment.', 'Open a meeting by specifying what decision needs to be made.', 'Interrupt a circular discussion and bring it back to the decision.', 'Explain an unpopular change and invite a specific concern.', 'Thank a teammate by naming exactly what helped.', 'Pitch a small campus initiative with a measurable first milestone.', 'Ask for help without handing off responsibility.', 'Summarize two competing team proposals fairly.', 'End a meeting by restating decisions and owners.'
    ]
  };
  const category = document.getElementById('practiceCategory');
  const exercise = document.getElementById('practiceDrill');
  const prompt = document.getElementById('practicePrompt');
  const queue = document.getElementById('savedDrills');
  const save = document.getElementById('saveDrill');
  const status = document.getElementById('drillStatus');
  let saved = [], last;
  try {
    last = localStorage.getItem('iu.lastDrill');
    const stored = JSON.parse(localStorage.getItem('iu.savedDrills'));
    if (Array.isArray(stored)) saved = stored.filter(text => Object.values(drills).flat().includes(text));
  } catch {}
  function renderQueue() {
    queue.replaceChildren(new Option('Choose a saved drill', ''), ...saved.map(text => new Option(text, text)));
  }
  function renderDrill() {
    prompt.textContent = exercise.value;
    document.getElementById('rehearseDrill').href = '/speaker-booth?' + new URLSearchParams({drill:exercise.value});
    save.textContent = saved.includes(exercise.value) ? 'Remove saved drill' : 'Save drill';
    try { localStorage.setItem('iu.lastDrill', exercise.value); } catch {}
  }
  function selectDrill(text) {
    const group = Object.keys(drills).find(name => drills[name].includes(text));
    if (!group) return;
    category.value = group;
    load();
    exercise.value = text;
    renderDrill();
  }
  queue.addEventListener('change', () => selectDrill(queue.value));
  save.addEventListener('click', () => {
    const remove = saved.includes(exercise.value);
    saved = remove ? saved.filter(text => text !== exercise.value) : [...saved, exercise.value];
    try { localStorage.setItem('iu.savedDrills', JSON.stringify(saved)); status.textContent = remove ? 'Drill removed.' : 'Drill saved to your queue.'; }
    catch { status.textContent = 'Browser storage unavailable; your queue lasts until you leave this page.'; }
    renderQueue(); renderDrill();
  });
  document.getElementById('practiceGoal').addEventListener('change', event => {
    if (Object.hasOwn(drills, event.target.value)) {
      selectDrill(drills[event.target.value][0]);
      status.textContent = 'Recommended starting drill selected.';
    }
  });
  Object.keys(drills).forEach(name => category.add(new Option(name, name)));
  function preview(text, i) {
    const short = text.length > 56 ? text.slice(0, 55).trim() + '…' : text;
    return `${i + 1}. ${short}`;
  }
  function load() {
    exercise.replaceChildren(...drills[category.value].map((text, i) => new Option(preview(text, i), text)));
    renderDrill();
  }
  category.addEventListener('change', load);
  exercise.addEventListener('change', renderDrill);
  document.getElementById('practiceShuffle').addEventListener('click', () => {
    const current = category.selectedIndex * 10 + exercise.selectedIndex;
    const next = (current + 1 + Math.floor(Math.random() * 49)) % 50;
    category.selectedIndex = Math.floor(next / 10);
    load();
    exercise.selectedIndex = next % 10;
    renderDrill();
  });
  load();
  renderQueue();
  selectDrill(last);

  const steps = [
    ['opening', 'Write a one-sentence hook. Try: “What would you do with an extra hour every day?”'],
    ['point', 'Write your main idea and one concrete example.'],
    ['closing', 'Write the one takeaway you want the audience to remember.'],
    ['wpm', 'Change the speaking pace and see how it changes the estimate.'],
    [null, 'Your first outline is ready. Download it or open the Speaker Booth and say it out loud.']
  ];
  let step = -1;
  const back = document.getElementById('tourBack');
  const next = document.getElementById('tourNext');
  const message = document.getElementById('tourStep');
  function show() {
    message.textContent = step < 0 ? 'Build a mini-speech in four quick steps.' : `${step + 1}/${steps.length}: ${steps[step][1]}`;
    back.disabled = step <= 0;
    next.textContent = step < 0 ? 'Start tutorial' : step === steps.length - 1 ? 'Finish' : 'Next step';
  }
  next.addEventListener('click', () => {
    const field = step >= 0 && document.getElementById(steps[step][0]);
    if (field && !field.value.trim()) {
      message.textContent = 'Fill in this step before continuing.';
      field.focus();
      return;
    }
    if (++step === steps.length) {
      step = -1;
      show();
      message.textContent = 'Tutorial complete. You’re ready to rehearse.';
    } else show();
  });
  back.addEventListener('click', () => { if (step > 0) { step--; show(); } });
  show();
})();
