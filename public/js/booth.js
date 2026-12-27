// Speaker Booth — 30s timer, start/pause/resume/reset, optional Web Speech transcription
(function(){
  var DURATION=30;
  var topics=["Talk about a skill you want to master in the next 90 days.","Describe a moment when teamwork changed your outcome.","Argue for or against learning AI tools at university.","Tell a 30-second story about a failure that taught you something.","Pitch an idea that improves student life on your campus.","What would you do with one extra hour every day?","Explain why stage fear is a skill gap, not a personality trait.","Recommend one book or talk that changed how you think."];
  var topicEl=document.getElementById('boothTopic'), timeEl=document.getElementById('boothTime'),
      transcriptEl=document.getElementById('boothTranscript'), hidden=document.getElementById('boothTranscriptInput'),
      topicHidden=document.getElementById('boothTopicInput'), durHidden=document.getElementById('boothDurationInput'),
      startBtn=document.getElementById('boothStart'), pauseBtn=document.getElementById('boothPause'),
      resetBtn=document.getElementById('boothReset'), statusEl=document.getElementById('boothStatus');
  if(!topicEl) return;
  var durationInput=document.getElementById('boothDuration'), prepInput=document.getElementById('boothPrep');
  var optIn=document.getElementById('boothRecord'), playback=document.getElementById('boothPlayback'), audioStatus=document.getElementById('boothAudioStatus');
  var selected=(new URLSearchParams(location.search).get('drill')||'').trim().slice(0,200);
  var prepTimer=null, recorder=null, stream=null, audioUrl=null, audioAttempt=0;
  if(selected) topicEl.textContent=selected;
  async function startAudio(){
    if(!optIn.checked) return;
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
        audioStatus.textContent='Recording ready for playback. Audio stays in this tab.';
      };
      current.start();
      audioStatus.textContent='Recording audio locally.';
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
  var remaining=DURATION, timer=null, running=false, elapsed=0, recognition=null, transcript='';
  var takeId=null, finishedAt=null;
  function render(){
    timeEl.textContent=remaining+'s';
    timeEl.classList.toggle('warn', remaining<=5&&running);
    if(hidden) hidden.value=transcript;
    if(topicHidden) topicHidden.value=topicEl.textContent;
    if(durHidden) durHidden.value=elapsed;
    topicEl.dispatchEvent(new CustomEvent('booth:take',{detail:{id:takeId,finishedAt,topic:topicEl.textContent,elapsed,transcript}}));
  }
   function newTopic(){ topicEl.textContent=selected||topics[Math.floor(Math.random()*topics.length)]; }
  function stopSpeech(){ try{ if(recognition) recognition.stop(); }catch(e){} }
  function startSpeech(){
    var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){ statusEl.textContent='Speech recognition is not supported in this browser — type your transcript below instead.'; return; }
    try{
      recognition=new SR(); recognition.lang='en-IN'; recognition.interimResults=true; recognition.continuous=true;
      recognition.onresult=function(ev){
        var finalText='';
        for(var i=0;i<ev.results.length;i++){ if(ev.results[i].isFinal) finalText+=ev.results[i][0].transcript+' '; }
        transcript=finalText.trim(); transcriptEl.textContent=transcript||'Listening… keep speaking.';
        render();
      };
      recognition.onerror=function(){ statusEl.textContent='Microphone/transcription unavailable — you can type your transcript manually.'; };
      recognition.start();
      statusEl.textContent='Recording — speak on your topic. Transcript appears live where supported.';
    }catch(e){ statusEl.textContent='Could not start microphone. You can type your transcript manually.'; }
  }
  function tick(){
    remaining--; elapsed++;
    if(remaining<=0){
      remaining=0; pauseTimer(); stopSpeech();
      stopAudio(false);
      finishedAt=new Date().toISOString();
      statusEl.textContent='Time complete. Review your transcript, then save your session below.';
      if(window.showToast) window.showToast('Practice complete. Review your session below.');
    }
    render();
  }
  function pauseTimer(){ running=false; if(timer){clearInterval(timer);timer=null;} pauseBtn.textContent='Resume'; }
  function beginSpeaking(){
    running=true; pauseBtn.textContent='Pause'; statusEl.textContent='Challenge live — speak now.';
    if(!timer) timer=setInterval(tick,1000);
    startSpeech(); startAudio(); render();
  }
  startBtn.addEventListener('click',function(){
    if(running||prepTimer) return;
    if(elapsed>0&&remaining>0){ beginSpeaking(); return; }
    stopAudio(true);
    takeId=crypto.randomUUID(); finishedAt=null;
    DURATION=Number(durationInput.value); remaining=DURATION; elapsed=0; transcript=''; transcriptEl.textContent='';
    newTopic(); render();
    let prep=Number(prepInput.value);
    if(!prep){ beginSpeaking(); return; }
    statusEl.textContent=`Prepare silently: ${prep}s`;
    prepTimer=setInterval(()=>{
      if(--prep){ statusEl.textContent=`Prepare silently: ${prep}s`; return; }
      clearInterval(prepTimer); prepTimer=null; beginSpeaking();
    },1000);
  });
  pauseBtn.addEventListener('click',function(){
    if(running){ pauseTimer(); stopSpeech(); audioAttempt++; if(recorder?.state==='recording') recorder.pause(); statusEl.textContent='Paused.'; }
    else if(elapsed>0&&remaining>0&&!prepTimer){ beginSpeaking(); }
  });
  resetBtn.addEventListener('click',function(){
    clearInterval(prepTimer); prepTimer=null;
    takeId=null; finishedAt=null;
    pauseTimer(); stopSpeech(); stopAudio(true); DURATION=Number(durationInput.value); remaining=DURATION; elapsed=0; transcript='';
    topicEl.textContent=selected||'Click Start Challenge to generate a topic.'; transcriptEl.textContent='';
    statusEl.textContent='Reset. Microphone ready.'; render();
  });
  document.addEventListener('keydown',function(event){
    if(!event.altKey||event.ctrlKey||event.metaKey||event.repeat||event.defaultPrevented||event.target.closest?.('input,select,textarea,button,[contenteditable="true"]')) return;
    const button={s:startBtn,p:pauseBtn,r:resetBtn}[event.key.toLowerCase()];
    if(button){ event.preventDefault(); button.click(); }
  });
  if(transcriptEl && !transcriptEl.hasAttribute('readonly')){
    transcriptEl.addEventListener('input',function(){ transcript=transcriptEl.textContent; render(); });
  }
  render();
})();
