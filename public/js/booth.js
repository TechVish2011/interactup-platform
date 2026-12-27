// Speaker Booth — timed speaking console, SVG progress ring, live speech transcription & local audio
(function(){
  var DURATION=30;
  var topics=[
    "Talk about a skill you want to master in the next 90 days.",
    "Describe a moment when teamwork completely changed an outcome.",
    "Argue for or against requiring AI literacy in every college degree.",
    "Tell a 30-second story about a setback that changed how you prepare.",
    "Pitch one practical improvement for student life on your campus.",
    "What would you build or practise with one extra hour every day?",
    "Explain why stage fear is a trainable skill gap, not a personality trait.",
    "Recommend one book, essay or talk that sharpened how you think.",
    "Defend a position you used to disagree with, in three clear points.",
    "Explain a complex topic from your field to someone outside it in 30 seconds.",
    "Describe a leader you respect using one concrete action they took.",
    "Make the case for why listening well matters more than talking fast."
  ];
  var consoleEl=document.getElementById('boothConsole'),
      topicEl=document.getElementById('boothTopic'), timeEl=document.getElementById('boothTime'),
      ringEl=document.getElementById('boothRingFg'),
      transcriptEl=document.getElementById('boothTranscript'), hidden=document.getElementById('boothTranscriptInput'),
      topicHidden=document.getElementById('boothTopicInput'), durHidden=document.getElementById('boothDurationInput'),
      startBtn=document.getElementById('boothStart'), pauseBtn=document.getElementById('boothPause'),
      resetBtn=document.getElementById('boothReset'), statusEl=document.getElementById('boothStatus');
  if(!topicEl) return;

  var durationInput=document.getElementById('boothDuration'), prepInput=document.getElementById('boothPrep');
  var optIn=document.getElementById('boothRecord'), playback=document.getElementById('boothPlayback'), audioStatus=document.getElementById('boothAudioStatus');
  var selected=(new URLSearchParams(location.search).get('drill')||'').trim().slice(0,200);
  var prepTimer=null, recorder=null, stream=null, audioUrl=null, audioAttempt=0, lastTopicIdx=-1;
  var RING_C = 2 * Math.PI * 76;
  if(ringEl){ ringEl.style.strokeDasharray = RING_C.toFixed(2); ringEl.style.strokeDashoffset = '0'; }
  if(selected) topicEl.textContent=selected;

  async function startAudio(){
    if(!optIn||!optIn.checked) return;
    if(recorder?.state==='paused'){ recorder.resume(); return; }
    if(recorder?.state==='recording') return;
    const attempt=++audioAttempt;
    let input;
    try {
      input=await navigator.mediaDevices.getUserMedia({audio:true});
      if(attempt!==audioAttempt || !running){ input.getTracks().forEach(track=>track.stop()); return; }
      stream=input;
      const current=new MediaRecorder(input), chunks=[];
      recorder=current;
      current.ondataavailable=event=>{ if(event.data.size) chunks.push(event.data); };
      current.onstop=()=>{
        input.getTracks().forEach(track=>track.stop());
        if(recorder!==current || !chunks.length) return;
        if(audioUrl) URL.revokeObjectURL(audioUrl);
        audioUrl=URL.createObjectURL(new Blob(chunks,{type:current.mimeType}));
        playback.src=audioUrl; playback.hidden=false;
        audioStatus.textContent='Recording ready for local playback (never uploaded).';
      };
      current.start();
      audioStatus.textContent='Recording audio locally…';
    } catch {
      input?.getTracks().forEach(track=>track.stop());
      if(attempt===audioAttempt) audioStatus.textContent='Audio recording unavailable. You can still use the timer.';
    }
  }
  function stopAudio(discard){
    audioAttempt++;
    if(recorder && recorder.state!=='inactive') recorder.stop();
    stream?.getTracks().forEach(track=>track.stop());
    if(discard){
      recorder=null; playback.pause(); playback.removeAttribute('src'); playback.hidden=true;
      if(audioUrl) URL.revokeObjectURL(audioUrl);
      audioUrl=null; audioStatus.textContent='';
    }
  }

  var remaining=Number(durationInput?.value)||DURATION, timer=null, running=false, elapsed=0, recognition=null, transcript='';
  var takeId=null, finishedAt=null;
  DURATION = remaining;

  function render(){
    timeEl.textContent=remaining+'s';
    timeEl.classList.toggle('warn', remaining<=5&&running);
    if(consoleEl) consoleEl.classList.toggle('is-live', running);
    if(ringEl){
      var frac = DURATION > 0 ? Math.max(0, Math.min(1, remaining / DURATION)) : 1;
      ringEl.style.strokeDashoffset = (RING_C * (1 - frac)).toFixed(2);
    }
    if(hidden) hidden.value=transcript;
    if(topicHidden) topicHidden.value=topicEl.textContent;
    if(durHidden) durHidden.value=elapsed;
    topicEl.dispatchEvent(new CustomEvent('booth:take',{detail:{id:takeId,finishedAt,topic:topicEl.textContent,elapsed,transcript}}));
  }

  function newTopic(){
    if(selected){ topicEl.textContent=selected; return; }
    var next = Math.floor(Math.random()*topics.length);
    if(next === lastTopicIdx) next = (next + 1) % topics.length;
    lastTopicIdx = next;
    topicEl.textContent = topics[next];
  }

  function stopSpeech(){ try{ if(recognition) recognition.stop(); }catch(e){} }
  function startSpeech(){
    var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){ statusEl.textContent='Live transcription isn’t supported in this browser — type or paste your transcript below.'; return; }
    try{
      recognition=new SR(); recognition.lang='en-IN'; recognition.interimResults=true; recognition.continuous=true;
      recognition.onresult=function(ev){
        var finalText='', interimText='';
        for(var i=0;i<ev.results.length;i++){
          if(ev.results[i].isFinal) finalText+=ev.results[i][0].transcript+' ';
          else interimText+=ev.results[i][0].transcript;
        }
        transcript=(finalText+interimText).trim();
        transcriptEl.textContent=transcript;
        render();
      };
      recognition.onerror=function(){ statusEl.textContent='Microphone transcription unavailable — you can type your transcript below.'; };
      recognition.start();
      statusEl.textContent='On air — speak on your topic now.';
    }catch(e){ statusEl.textContent='Could not access microphone. You can type your transcript below.'; }
  }

  function tick(){
    remaining--; elapsed++;
    if(remaining<=0){
      remaining=0; pauseTimer(); stopSpeech();
      stopAudio(false);
      finishedAt=new Date().toISOString();
      statusEl.textContent='Time complete. Open Review your rehearsal or save your session below.';
      if(window.showToast) window.showToast('Rehearsal complete — review feedback below.');
    }
    render();
  }
  function pauseTimer(){ running=false; if(timer){clearInterval(timer);timer=null;} pauseBtn.textContent='Resume'; }
  function beginSpeaking(){
    running=true; pauseBtn.textContent='Pause'; statusEl.textContent='On air — speak now.';
    if(!timer) timer=setInterval(tick,1000);
    startSpeech(); startAudio(); render();
  }

  durationInput?.addEventListener('change',function(){
    if(running||prepTimer||elapsed>0) return;
    DURATION=Number(durationInput.value)||30;
    remaining=DURATION;
    render();
  });

  startBtn.addEventListener('click',function(){
    if(running||prepTimer) return;
    if(elapsed>0&&remaining>0){ beginSpeaking(); return; }
    stopAudio(true);
    takeId=crypto.randomUUID(); finishedAt=null;
    DURATION=Number(durationInput.value)||30; remaining=DURATION; elapsed=0; transcript=''; transcriptEl.textContent='';
    newTopic(); render();
    let prep=Number(prepInput.value)||0;
    if(!prep){ beginSpeaking(); return; }
    statusEl.textContent=`Silent preparation: ${prep}s`;
    prepTimer=setInterval(()=>{
      if(--prep){ statusEl.textContent=`Silent preparation: ${prep}s`; return; }
      clearInterval(prepTimer); prepTimer=null; beginSpeaking();
    },1000);
  });

  pauseBtn.addEventListener('click',function(){
    if(running){ pauseTimer(); stopSpeech(); audioAttempt++; if(recorder?.state==='recording') recorder.pause(); statusEl.textContent='Paused.'; render(); }
    else if(elapsed>0&&remaining>0&&!prepTimer){ beginSpeaking(); }
  });

  resetBtn.addEventListener('click',function(){
    clearInterval(prepTimer); prepTimer=null;
    takeId=null; finishedAt=null;
    pauseTimer(); stopSpeech(); stopAudio(true);
    DURATION=Number(durationInput.value)||30; remaining=DURATION; elapsed=0; transcript='';
    topicEl.textContent=selected||'Click Start Challenge to draw an impromptu prompt.';
    transcriptEl.textContent='';
    statusEl.textContent='Studio ready. Press Start Challenge or Alt + S.';
    render();
  });

  document.addEventListener('keydown',function(event){
    if(!event.altKey||event.ctrlKey||event.metaKey||event.repeat||event.defaultPrevented||event.target.closest?.('input,select,textarea,button,[contenteditable="true"]')) return;
    const button={s:startBtn,p:pauseBtn,r:resetBtn}[event.key.toLowerCase()];
    if(button){ event.preventDefault(); button.click(); }
  });

  if(transcriptEl && transcriptEl.isContentEditable){
    transcriptEl.addEventListener('input',function(){ transcript=transcriptEl.textContent; render(); });
  }
  render();
})();
