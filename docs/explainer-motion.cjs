const fs=require('node:fs');
const path=require('node:path');
const {execFileSync,spawn}=require('node:child_process');
const {once}=require('node:events');

// Rendering is deterministic. The equalizer uses the supplied narration's actual RMS envelope.
module.exports=async function renderMotion({frame,images,logo,voice,scratch,media,normalizeVoice}){
  const input=execFileSync('ffmpeg',['-v','error','-i',voice,'-ac','1','-ar','12000','-f','f32le','-'],{maxBuffer:8*1024*1024});
  const envelope=[];
  for(let start=0;start<input.length;start+=4000){
    let sum=0; const end=Math.min(start+4000,input.length);
    for(let i=start;i+3<end;i+=4){const sample=input.readFloatLE(i);sum+=sample*sample;}
    envelope.push(Math.min(1,Math.sqrt(sum/Math.max(1,(end-start)/4))*5));
  }
  await frame.setContent('<!doctype html><title>InteractUp motion renderer</title><style>body{margin:0;background:#171027}canvas{display:block}</style><canvas width="1080" height="1920"></canvas>');
  await frame.evaluate(async({sources,levels})=>{
    const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d',{alpha:false});
    const assets={};
    await Promise.all(Object.entries(sources).map(async([key,src])=>{const image=new Image();image.src=src;await image.decode();assets[key]=image;}));
    const cuts=[0,3.5,8.5,14.1,18.2,22.9,27.2,32.5,36.5];
    const labels=['FIRST TAKE','WHAT IS INTERACTUP?','PREPARE','REHEARSE','REVIEW','CONNECT','EXPLORE','INTERACTUP'];
    const clamp=v=>Math.max(0,Math.min(1,v));
    const ease=v=>1-(1-clamp(v))**3;
    const smooth=v=>clamp(v)**2*(3-2*clamp(v));
    const on=(time,at,d=.3)=>ease((time-at)/d);
    function round(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,r);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}}
    function line(x,y,x2,y2,color,width=2){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke();}
    function text(value,x,y,size,color,{center=false,display=false,weight=700,max=865}={}){
      ctx.fillStyle=color;ctx.font=`${weight} ${size}px ${display?'Georgia, serif':'Segoe UI, Arial, sans-serif'}`;
      ctx.textAlign=center?'center':'left';ctx.textBaseline='alphabetic';ctx.fillText(value,x,y,max);
    }
    function alpha(value,callback){ctx.save();ctx.globalAlpha*=clamp(value);callback();ctx.restore();}
    function card(x,y,w,h,colors){
      round(x+8,y+13,w,h,25,colors.shadow);
      round(x,y,w,h,25,colors.panel,colors.edge);
    }
    function panel(key,x,y,w,colors,scale=1){
      const image=assets[key];if(!image)return;
      const h=Math.min(430,w*image.height/image.width);
      ctx.save();ctx.translate(x+w/2,y+h/2);ctx.scale(scale,scale);ctx.translate(-w/2,-h/2);
      card(0,0,w,h,colors);ctx.beginPath();ctx.roundRect(2,2,w-4,h-4,22);ctx.clip();ctx.drawImage(image,0,0,w,w*image.height/image.width);ctx.restore();
    }
    function pointer(x,y,progress,accent){
      const a=clamp(progress);
      if(a<.04||a>.98)return;
      const r=23+47*ease((a-.4)/.6);
      alpha(Math.min(1,(1-a)*3),()=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.strokeStyle=accent;ctx.lineWidth=6;ctx.stroke();});
    }
    function heading(first,second,x,y,colors,t){
      alpha(on(t,.02),()=>text(first,x,y+24*(1-on(t,.02)),94,colors.ink,{display:true}));
      alpha(on(t,.15),()=>text(second,x,y+108+24*(1-on(t,.15)),94,colors.accent,{display:true}));
    }
    function pill(label,x,y,w,colors,active=false){
      round(x,y,w,78,16,active?colors.accent:colors.panel,colors.edge);
      text(label,x+w/2,y+52,35,active?colors.onAccent:colors.ink,{center:true,max:w-28});
    }
    function drawScene(index,t,time){
      const dark=index===0||index===3||index===5||index===7;
      const c=dark?{bg:'#171027',ink:'#fff8ff',accent:'#d5b6ff',onAccent:'#211238',panel:'#25193b',edge:'#705697',shadow:'#0c0817',muted:'#c6b8df',wash:'#30204b'}
        :{bg:'#f9f4e9',ink:'#25163d',accent:'#6233be',onAccent:'#fff',panel:'#fffdf8',edge:'#bda7dc',shadow:'#dcd0ed',muted:'#625173',wash:'#eee3f8'};
      ctx.fillStyle=c.bg;ctx.fillRect(0,0,1080,1920);
      const glow=ctx.createRadialGradient(775,800,25,775,800,680);glow.addColorStop(0,c.wash);glow.addColorStop(1,c.bg);
      ctx.fillStyle=glow;ctx.fillRect(0,270,1080,1190);
      // Quiet frame and section progress keep the focal object obvious.
      line(98,332,951,332,c.edge,2);
      ctx.drawImage(assets.logo,98,258,50,50);
      text(labels[index],166,294,31,c.accent,{weight:800});
      text(String(index+1).padStart(2,'0'),902,294,30,c.muted);
      for(let k=0;k<8;k++)round(98+k*107,1400,94,5,2,k<=index?c.accent:c.edge);

      if(index===0){
        heading('Presentation','coming up?',98,496,c,t);
        const progress=on(t,.52,.64), shot=t<1.92?'start':'tutorial';
        alpha(progress,()=>panel(shot,98,760+90*(1-progress),852,c,1+.035*smooth(t/3.5)));
        alpha(on(t,1.65),()=>{line(103,632,103+530*on(t,1.65,.36),632,c.accent,7);});
        pointer(432,1054,(t-1.6)/.84,c.accent);
        return;
      }
      if(index===1){
        heading('One place','to practice.',98,485,c,t);
        ['Public speaking','Interviews','Debate'].forEach((label,i)=>{
          const p=on(t,.75+i*.85,.37), x=98+(1-p)*105;
          alpha(p,()=>pill(label,x,715+i*106,845,c,t>=1.05+i*.85&&t<1.8+i*.85));
        });
        alpha(on(t,3.45),()=>text('Choose a goal. Get a prompt.',101,1192,42,c.muted,{max:840}));
        return;
      }
      if(index===2){
        const promptTime=9.65-cuts[2];
        if(t<2.23){
          heading('Pick a goal.','Get a prompt.',98,478,c,t);
          const chosen=t>=promptTime;
          panel(chosen?'drill':'goal',98,744,855,c,1+.028*smooth(t/2.2));
          pointer(792,855,(t-(promptTime-.2))/.65,c.accent);
        }else{
          const beat=t-2.23;
          text('Build your outline',98,492,80,c.ink,{display:true});
          const rows=[['01','Opening','Start with a question.'],['02','Main point','Give one concrete example.'],['03','Takeaway','Finish with what matters.']];
          rows.forEach(([num,name,detail],i)=>{
            const p=on(beat,i*.72,.32), y=627+i*178, x=98+(1-p)*85;
            alpha(p,()=>{
              card(x,y,844,144,c);text(num,x+28,y+51,30,c.accent);text(name,x+100,y+59,44,c.ink);text(detail,x+100,y+109,31,c.muted,{weight:500,max:675});
              line(x+100,y+116,x+100+245*on(beat,i*.72,.48),y+116,c.accent,4);
            });
          });
        }
        return;
      }
      if(index===3){
        text('Speaker Booth',96,489,92,c.ink,{display:true});
        alpha(on(t,.25),()=>text('A timed rehearsal',100,558,39,c.muted));
        const run=Math.max(0,time-16.85), active=time>=16.85;
        const ringX=527,ringY=846;
        ctx.beginPath();ctx.arc(ringX,ringY,233,0,Math.PI*2);ctx.lineWidth=20;ctx.strokeStyle=c.edge;ctx.stroke();
        ctx.beginPath();ctx.arc(ringX,ringY,233,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-run/30));ctx.strokeStyle=c.accent;ctx.lineWidth=20;ctx.stroke();
        text(`${Math.ceil(30-run)}s`,ringX,893,169,c.ink,{center:true,display:true});
        const waveformPos=Math.floor(time*12);
        for(let i=0;i<45;i++){
          const sample=levels[waveformPos+i-27]||0, height=9+active*sample*103;
          round(107+i*19,1141-height/2,10,height,4,c.accent);
        }
        pill(active?'Speaking':'Start challenge',306,1230,442,c,active);
        return;
      }
      if(index===4){
        text('Review a take',98,482,92,c.ink,{display:true});
        text('Example rehearsal',101,555,40,c.muted);
        const pivot=1.86;
        if(t<pivot){
          card(98,646,852,525,c);
          text('Speaking pace',147,731,51,c.ink);
          const value=Math.round(26*on(t,.20,.95));
          text(String(value),145,915,170,c.accent,{display:true});text('words / min',425,890,44,c.muted);
          line(155,1035,884,1035,c.edge,11);
          round(155,1018,Math.max(1,729*(26/60)*on(t,.2,.95)),34,12,c.accent);
          ['0','30','60'].forEach((label,i)=>text(label,155+i*364,1102,29,c.muted,{center:true}));
        }else{
          const p=on(t,pivot,.6);
          card(98,646,852,518,c);
          text('Repeated filler',147,727,51,c.ink);
          text('“um”',148,854,55,c.ink,{display:true});
          line(352,848,871,848,c.edge,9);
          round(351,823,Math.max(1,510*p),49,12,c.accent);
          text('2 mentions',148,974,57,c.accent,{display:true});
          alpha(on(t,3.04),()=>pill('Save this take',148,1030,432,c,true));
        }
        return;
      }
      if(index===5){
        heading('A second','pair of ears.',98,474,c,t);
        const flow=[['Match','Choose an opt-in partner'],['Invite','Share with one person'],['Review','They accept before reading']];
        flow.forEach(([name,detail],i)=>{
          const p=on(t,.64+i*.82,.34), y=714+i*158;
          alpha(p,()=>{card(98,y,850,125,c);round(123,y+23,13,80,6,c.accent);text(name,164,y+56,44,c.ink);text(detail,164,y+100,32,c.muted);});
          if(i<2)alpha(on(t,1.35+i*.82),()=>line(515,y+126,515,y+154,c.accent,6));
        });
        return;
      }
      if(index===6){
        text('Go beyond',98,476,95,c.ink,{display:true});text('the rehearsal.',98,584,95,c.accent,{display:true});
        const stages=['Campus chapters','Events','Live projects'];
        const step=t<2.55?0:t<3.35?1:2;
        stages.forEach((label,i)=>{
          const p=on(t,.44+i*.44,.31);
          alpha(p,()=>pill(label,98+i*283,674,268,c,i===step));
        });
        const shot=step===2?'projects':step===1?'events':'chapters';
        panel(shot,98,813,850,c,1+.025*smooth(t/5));
        return;
      }
      const mark=on(t,.09,.38);
      alpha(mark,()=>{ctx.drawImage(assets.logo,440,466+50*(1-mark),176,176);});
      alpha(on(t,.45),()=>text('Your first take',525,826,93,c.ink,{center:true,display:true}));
      alpha(on(t,1.16),()=>text('starts here.',525,932,100,c.accent,{center:true,display:true}));
      alpha(on(t,1.72),()=>pill('Open Practice Lab',246,1080,558,c,true));
      pointer(725,1120,(t-2.1)/1.4,c.accent);
    }
    window.renderFrame=(frameNumber)=>{
      const time=frameNumber/12;
      const index=cuts.findIndex((cut,i)=>i<cuts.length-1&&time>=cut&&time<cuts[i+1]);
      const i=Math.max(0,index), t=time-cuts[i];
      drawScene(i,t,time);
      // A short directional wipe signals a real scene change, without a white flash.
      if(i>0&&t<.24){
        const remaining=1080*(1-smooth(t/.24));
        if(remaining>1)round(1080-remaining,0,remaining,1920,0,i%2?'#3f255b':'#654496');
      }
      return canvas.toDataURL('image/jpeg',.90).split(',')[1];
    };
  },{sources:{...images,logo},levels:envelope});

  const shotFile=path.join(scratch,'motion-picture.mp4');
  const writer=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','12','-vcodec','mjpeg','-i','pipe:0','-vf','fps=24,format=yuv420p','-c:v','libx264','-preset','fast','-crf','20','-threads','4',shotFile],{stdio:['pipe','ignore','inherit']});
  const finished=once(writer,'close');
  try {
    for(let f=0;f<438;f++){
      const image=Buffer.from(await frame.evaluate(number=>window.renderFrame(number),f),'base64');
      if(f===3||f===75||f===248)fs.writeFileSync(path.join(scratch,`motion-frame-${f}.jpg`),image);
      if(!writer.stdin.write(image))await once(writer.stdin,'drain');
    }
    writer.stdin.end();
    const [exit]=await finished;
    if(exit!==0)throw Error(`Motion frame encode failed: ${exit}`);
  }catch(error){writer.kill();throw error;}
  const output=path.join(media,'interactup-explainer-motion.mp4');
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',shotFile,'-i',voice,'-map','0:v:0','-map','1:a:0','-af',normalizeVoice(voice),'-ar','48000','-c:v','copy','-c:a','aac','-b:a','160k','-t','36.5','-movflags','+faststart',output],{stdio:'inherit'});
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',output,'-vf','fps=2/3,scale=180:320,tile=6x4:padding=6:margin=6','-frames:v','1',path.join(__dirname,'explainer-motion-contact-sheet.jpg')],{stdio:'inherit'});
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-ss','0.85','-i',output,'-vf','scale=540:960','-frames:v','1',path.join(media,'interactup-motion-poster.jpg')],{stdio:'inherit'});
  console.log(`Rendered motion cut: ${output}`);
};
