// InteractUp — navigation, toast, confirm dialogs, animated counters
(function(){
  // Preloader (loading page): reveal once loaded, always clean up
  var pre=document.getElementById('preloader');
  if(pre){
    var hidePre=function(){ pre.classList.add('done'); setTimeout(function(){ if(pre.parentNode) pre.parentNode.removeChild(pre); },600); };
    if(document.readyState==='complete') setTimeout(hidePre,1150);
    else window.addEventListener('load',function(){ setTimeout(hidePre,1150); });
    setTimeout(hidePre,2800); // safety fallback
  }

  // Dropdown nav groups (click/keyboard; hover handled in CSS on desktop)
  document.querySelectorAll('.nav-group').forEach(function(g){
    var b=g.querySelector('.nav-drop'); if(!b) return;
    b.addEventListener('click',function(e){ e.stopPropagation();
      var open=g.classList.toggle('open'); b.setAttribute('aria-expanded',open);
      document.querySelectorAll('.nav-group').forEach(function(o){ if(o!==g){ o.classList.remove('open'); var ob=o.querySelector('.nav-drop'); if(ob) ob.setAttribute('aria-expanded','false'); } });
    });
  });
  document.addEventListener('click',function(){ document.querySelectorAll('.nav-group.open').forEach(function(g){ g.classList.remove('open'); }); });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape') document.querySelectorAll('.nav-group.open').forEach(function(g){ g.classList.remove('open'); }); });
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
  var btn=document.getElementById('menuBtn'), nav=document.getElementById('mainNav');
  if(btn&&nav) btn.addEventListener('click',function(){ nav.classList.toggle('open'); btn.setAttribute('aria-expanded', nav.classList.contains('open')); });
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
  // Scroll reveal: tag content blocks, animate in as they enter the viewport
  if(!reduced && 'IntersectionObserver' in window){
    var targets = document.querySelectorAll('.card, .stat, .section-head, .metric, .table-wrap, .form-card');
    targets.forEach(function(el){ el.classList.add('reveal'); });
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){ if(en.isIntersecting){ en.target.classList.add('in'); io.unobserve(en.target); } });
    }, {threshold: 0.12});
    targets.forEach(function(el){ io.observe(el); });
  }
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
