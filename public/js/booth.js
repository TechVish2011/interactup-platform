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
  var remaining=DURATION, timer=null, running=false, elapsed=0, recognition=null, transcript='';
  function render(){
    timeEl.textContent=remaining+'s';
    timeEl.classList.toggle('warn', remaining<=5&&running);
    if(hidden) hidden.value=transcript;
    if(topicHidden) topicHidden.value=topicEl.textContent;
    if(durHidden) durHidden.value=elapsed;
  }
  function newTopic(){ topicEl.textContent=topics[Math.floor(Math.random()*topics.length)]; }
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
      statusEl.textContent='Time complete. Review your transcript, then save your session below.';
      if(window.showToast) window.showToast('30 seconds complete — save your session to record it.');
    }
    render();
  }
  function pauseTimer(){ running=false; if(timer){clearInterval(timer);timer=null;} pauseBtn.textContent='Resume'; }
  startBtn.addEventListener('click',function(){
    if(remaining===DURATION||remaining===0){ if(remaining===0){remaining=DURATION;elapsed=0;transcript='';transcriptEl.textContent='Listening for your speech…';} newTopic(); }
    running=true; pauseBtn.textContent='Pause'; statusEl.textContent='Challenge live — speak now.';
    if(!timer) timer=setInterval(tick,1000);
    startSpeech(); render();
  });
  pauseBtn.addEventListener('click',function(){
    if(running){ pauseTimer(); stopSpeech(); statusEl.textContent='Paused.'; }
    else if(elapsed>0&&remaining>0){ running=true; pauseBtn.textContent='Pause'; if(!timer) timer=setInterval(tick,1000); startSpeech(); statusEl.textContent='Resumed.'; }
  });
  resetBtn.addEventListener('click',function(){
    pauseTimer(); stopSpeech(); remaining=DURATION; elapsed=0; transcript='';
    topicEl.textContent='Click Start Challenge to generate a topic.'; transcriptEl.textContent='Listening for your speech… Start talking on your topic!';
    statusEl.textContent='Reset. Microphone ready.'; render();
  });
  if(transcriptEl && !transcriptEl.hasAttribute('readonly')){
    transcriptEl.addEventListener('input',function(){ transcript=transcriptEl.textContent; render(); });
  }
  render();
})();
