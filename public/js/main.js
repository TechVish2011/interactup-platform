// InteractUp — navigation, toast, styled confirm modal, reveal motion, counters
(function(){
  var btn=document.getElementById('menuBtn'), nav=document.getElementById('mainNav');
  var groups=Array.from(document.querySelectorAll('.nav-group'));
  function setGroup(group,open){
    group.classList.toggle('open',open);
    group.querySelector('.nav-drop').setAttribute('aria-expanded',String(open));
  }
  function closeGroups(except){ groups.forEach(function(group){ if(group!==except) setGroup(group,false); }); }
  function setMenu(open){
    if(!btn||!nav) return;
    nav.classList.toggle('open',open);
    btn.setAttribute('aria-expanded',String(open));
    if(!open) closeGroups();
  }
  groups.forEach(function(group){
    group.querySelector('.nav-drop').addEventListener('click',function(){
      closeGroups(group); setGroup(group,!group.classList.contains('open'));
    });
    group.addEventListener('focusout',function(event){ if(event.relatedTarget&&!group.contains(event.relatedTarget)) setGroup(group,false); });
  });
  if(btn&&nav){
    btn.addEventListener('click',function(){ setMenu(!nav.classList.contains('open')); });
    nav.addEventListener('focusout',function(event){ if(event.relatedTarget&&event.relatedTarget!==btn&&!nav.contains(event.relatedTarget)) setMenu(false); });
  }
  document.addEventListener('click',function(event){
    if(!event.target.closest('.nav-group')) closeGroups();
    if(nav&&btn&&!nav.contains(event.target)&&!btn.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown',function(event){
    if(event.key!=='Escape') return;
    var group=groups.find(function(item){ return item.classList.contains('open'); });
    if(group){ setGroup(group,false); group.querySelector('.nav-drop').focus(); event.preventDefault(); }
    else if(nav&&nav.classList.contains('open')){ setMenu(false); btn.focus(); event.preventDefault(); }
  });

  var hdr=document.querySelector('.site-header');
  if(hdr){
    var onS=function(){ hdr.classList.toggle('scrolled', window.scrollY>8); };
    window.addEventListener('scroll',onS,{passive:true}); onS();
  }

  document.querySelectorAll('[data-toggle-pass]').forEach(function(inp){
    var w=document.createElement('div'); w.className='pass-wrap'; inp.parentNode.insertBefore(w,inp); w.appendChild(inp);
    var b=document.createElement('button'); b.type='button'; b.className='pass-toggle'; b.textContent='Show'; b.setAttribute('aria-label','Show password');
    b.addEventListener('click',function(){
      var s=inp.type==='password'; inp.type=s?'text':'password';
      b.textContent=s?'Hide':'Show'; b.setAttribute('aria-label',s?'Hide password':'Show password');
    });
    w.appendChild(b);
  });

  // Styled confirmation dialog replacing window.confirm
  var cDialog=document.getElementById('confirmDialog'), cMsg=document.getElementById('confirmMessage'),
      cOk=document.getElementById('confirmOk'), cCancel=document.getElementById('confirmCancel');
  window.confirmAction=function(message, onConfirm){
    if(!cDialog||typeof cDialog.showModal!=='function'){
      if(window.confirm(message||'Are you sure?')) onConfirm();
      return;
    }
    cMsg.textContent=message||'Are you sure you want to continue?';
    function cleanup(){
      cOk.removeEventListener('click',ok);
      cCancel.removeEventListener('click',cancel);
      cDialog.removeEventListener('cancel',cancel);
    }
    function ok(){ cleanup(); cDialog.close(); onConfirm(); }
    function cancel(){ cleanup(); cDialog.close(); }
    cOk.addEventListener('click',ok);
    cCancel.addEventListener('click',cancel);
    cDialog.addEventListener('cancel',cancel);
    cDialog.showModal();
    cCancel.focus();
  };

  document.querySelectorAll('[data-confirm]').forEach(function(el){
    el.addEventListener('click',function(e){
      if(el.dataset.confirmed==='1'){ delete el.dataset.confirmed; return; }
      e.preventDefault();
      window.confirmAction(el.getAttribute('data-confirm')||'Are you sure?', function(){
        el.dataset.confirmed='1';
        var form=el.closest('form');
        if(form && typeof form.requestSubmit==='function') form.requestSubmit(el);
        else el.click();
      });
    });
  });

  // Prevent double submits on the actually clicked submit button
  document.querySelectorAll('form[method="post"]').forEach(function(f){
    f.addEventListener('submit',function(e){
      var b=e.submitter||f.querySelector('button[type=submit]');
      if(b&&!b.hasAttribute('data-keep')) setTimeout(function(){ b.disabled=true; b.textContent='Please wait…'; },0);
    });
  });

  window.showToast=function(msg){
    var t=document.getElementById('toast'); if(!t) return;
    t.textContent=msg; t.classList.add('show');
    setTimeout(function(){ t.classList.remove('show'); }, 3400);
  };

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var reveals = document.querySelectorAll('.reveal');
  if(reveals.length){
    if(reduced || !('IntersectionObserver' in window)){
      reveals.forEach(function(el){ el.classList.add('in'); });
    } else {
      var revObs = new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
          if(entry.isIntersecting){ entry.target.classList.add('in'); revObs.unobserve(entry.target); }
        });
      }, { rootMargin: '0px 0px -40px 0px', threshold: 0.05 });
      reveals.forEach(function(el){ revObs.observe(el); });
    }
  }

  function animateCount(el){
    if(el.dataset.counted) return;
    el.dataset.counted='1';
    var target=parseInt(el.getAttribute('data-count'),10)||0;
    if(reduced || target<=3){ el.textContent=target.toLocaleString('en-IN'); return; }
    var start=performance.now(), dur=450;
    function tick(now){
      var p=Math.min((now-start)/dur,1);
      var eased=1-Math.pow(1-p,3);
      el.textContent=Math.round(target*eased).toLocaleString('en-IN');
      if(p<1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  var counters=document.querySelectorAll('[data-count]');
  if(counters.length){
    if(reduced || !('IntersectionObserver' in window)){
      counters.forEach(animateCount);
    } else {
      var cObs=new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
          if(entry.isIntersecting){ animateCount(entry.target); cObs.unobserve(entry.target); }
        });
      }, { threshold: 0.2 });
      counters.forEach(function(el){ cObs.observe(el); });
    }
  }
})();
