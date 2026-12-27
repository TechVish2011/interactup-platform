// InteractUp — navigation, toast, confirm dialogs, animated counters
(function(){
  // Navigation disclosures stay synchronized with their expanded state.
  var btn=document.getElementById('menuBtn'), nav=document.getElementById('mainNav');
  var groups=Array.from(document.querySelectorAll('.nav-group'));
  function setGroup(group,open){
    group.classList.toggle('open',open);
    group.querySelector('.nav-drop').setAttribute('aria-expanded',String(open));
  }
  function closeGroups(except){ groups.forEach(function(group){ if(group!==except) setGroup(group,false); }); }
  function setMenu(open){
    if(!btn||!nav)return;
    nav.classList.toggle('open',open);
    btn.setAttribute('aria-expanded',String(open));
    if(!open)closeGroups();
  }
  groups.forEach(function(group){
    group.querySelector('.nav-drop').addEventListener('click',function(){
      closeGroups(group); setGroup(group,!group.classList.contains('open'));
    });
    group.addEventListener('focusout',function(event){ if(event.relatedTarget&&!group.contains(event.relatedTarget))setGroup(group,false); });
  });
  if(btn&&nav){
    btn.addEventListener('click',function(){ setMenu(!nav.classList.contains('open')); });
    nav.addEventListener('focusout',function(event){ if(event.relatedTarget&&event.relatedTarget!==btn&&!nav.contains(event.relatedTarget))setMenu(false); });
  }
  document.addEventListener('click',function(event){
    if(!event.target.closest('.nav-group'))closeGroups();
    if(nav&&btn&&!nav.contains(event.target)&&!btn.contains(event.target))setMenu(false);
  });
  document.addEventListener('keydown',function(event){
    if(event.key!=='Escape')return;
    const group=groups.find(item=>item.classList.contains('open'));
    if(group){ setGroup(group,false); group.querySelector('.nav-drop').focus(); event.preventDefault(); }
    else if(nav?.classList.contains('open')){ setMenu(false); btn.focus(); event.preventDefault(); }
  });
  // Sticky header shadow on scroll
  var hdr=document.querySelector('.site-header');
  if(hdr){ var onS=function(){ hdr.classList.toggle('scrolled', window.scrollY>8); }; window.addEventListener('scroll',onS,{passive:true}); onS(); }
  // Show/hide password
  document.querySelectorAll('[data-toggle-pass]').forEach(function(inp){
    var w=document.createElement('div'); w.className='pass-wrap'; inp.parentNode.insertBefore(w,inp); w.appendChild(inp);
    var b=document.createElement('button'); b.type='button'; b.className='pass-toggle'; b.textContent='Show'; b.setAttribute('aria-label','Show password');
    b.addEventListener('click',function(){ var s=inp.type==='password'; inp.type=s?'text':'password'; b.textContent=s?'Hide':'Show'; b.setAttribute('aria-label',s?'Hide password':'Show password'); });
    w.appendChild(b);
  });
  // Disable submit button after click to prevent double submits
  document.querySelectorAll('form[method="post"]').forEach(function(f){
    f.addEventListener('submit',function(){ var b=f.querySelector('button[type=submit]'); if(b&&!b.hasAttribute('data-keep')) setTimeout(function(){ b.disabled=true; b.textContent='Please wait…'; },0); });
  });
  window.showToast=function(msg){
    var t=document.getElementById('toast'); if(!t) return;
    t.textContent=msg; t.classList.add('show');
    setTimeout(function(){ t.classList.remove('show'); }, 3400);
  };
  document.querySelectorAll('[data-confirm]').forEach(function(el){
    el.addEventListener('click',function(e){
      if(!window.confirm(el.getAttribute('data-confirm')||'Are you sure?')) e.preventDefault();
    });
  });
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Subtle 3D tilt on marked cards (desktop pointers only)
  if(!reduced && window.matchMedia && window.matchMedia('(pointer:fine)').matches){
    document.querySelectorAll('[data-tilt]').forEach(function(el){
      el.addEventListener('mousemove', function(e){
        var r = el.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5;
        var y = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = 'perspective(900px) rotateY(' + (x*7).toFixed(2) + 'deg) rotateX(' + (-y*7).toFixed(2) + 'deg)';
      });
      el.addEventListener('mouseleave', function(){ el.style.transform = ''; });
    });
  }
  document.querySelectorAll('[data-count]').forEach(function(el){
    var target=parseInt(el.getAttribute('data-count'),10)||0;
    if(reduced){ el.textContent=target.toLocaleString('en-IN'); return; }
    var start=performance.now(), dur=1100;
    function tick(now){
      var p=Math.min((now-start)/dur,1);
      el.textContent=Math.round(target*p).toLocaleString('en-IN');
      if(p<1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
})();
