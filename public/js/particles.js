// InteractUp — subtle ambient stage & page particle motion
(function(){
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var root = document.documentElement;
  var finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  var pointer = { x: -9999, y: -9999, active: false };
  if (finePointer) {
    window.addEventListener('pointermove', function(e){
      pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true;
    }, { passive: true });
    window.addEventListener('pointerleave', function(){ pointer.active = false; }, { passive: true });
  }

  function makeField(canvas, opts){
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var w = 0, h = 0, dpr = 1, pts = [];
    var isStage = opts.mode === 'stage';

    function countFor(width, height){
      var area = (width * height) / 10000;
      var base = isStage ? Math.round(area * 0.56) : Math.round(area * 0.48);
      var mobile = window.innerWidth < 700;
      return Math.max(mobile ? 18 : 28, Math.min(mobile ? 30 : (isStage ? 60 : 58), base));
    }

    function seed(n){
      pts = [];
      for (var i = 0; i < n; i++){
        var warm = Math.random() < (isStage ? 0.42 : 0.36);
        var depth = 0.4 + Math.random() * 0.9;
        pts.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * (isStage ? 0.28 : 0.24) * depth,
          vy: (isStage ? -(0.12 + Math.random() * 0.32) : (Math.random() - 0.5) * 0.22) * depth,
          r: (isStage ? 1.15 : 1.35) + Math.random() * (isStage ? 2.1 : 1.85),
          warm: warm,
          a: 0.28 + Math.random() * 0.52,
          phase: Math.random() * Math.PI * 2,
          tw: 0.6 + Math.random() * 1.4
        });
      }
    }

    function resize(){
      var rect = opts.fixed ? { width: window.innerWidth, height: window.innerHeight } : canvas.parentElement.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.35 : 1.6);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var target = countFor(w, h);
      if (!pts.length || Math.abs(pts.length - target) > 8) seed(target);
      else pts.forEach(function(p){ if (p.x > w) p.x = Math.random() * w; if (p.y > h) p.y = Math.random() * h; });
    }

    function step(t, dt){
      ctx.clearRect(0, 0, w, h);
      var dark = isStage || root.dataset.theme === 'dark';
      var rect = opts.fixed ? null : canvas.getBoundingClientRect();
      var px = pointer.active ? (opts.fixed ? pointer.x : pointer.x - rect.left) : -9999;
      var py = pointer.active ? (opts.fixed ? pointer.y : pointer.y - rect.top) : -9999;
      var linkDist = window.innerWidth < 700 ? 88 : 118;
      var linkDist2 = linkDist * linkDist;
      var scale = dt * 60;

      for (var i = 0; i < pts.length; i++){
        var p = pts[i];
        p.x += p.vx * scale;
        p.y += p.vy * scale;

        if (pointer.active && px >= -120 && px <= w + 120 && py >= -120 && py <= h + 120){
          var dx = p.x - px, dy = p.y - py, d2 = dx * dx + dy * dy;
          if (d2 > 4 && d2 < 19600){
            var f = (1 - Math.sqrt(d2) / 140) * 0.045 * scale;
            p.x += (dx / Math.sqrt(d2)) * f * 8;
            p.y += (dy / Math.sqrt(d2)) * f * 8;
          }
        }

        if (p.x < -16) p.x = w + 16;
        else if (p.x > w + 16) p.x = -16;
        if (p.y < -16) p.y = h + 16;
        else if (p.y > h + 16) p.y = -16;
      }

      // Delicate proximity filaments
      ctx.lineWidth = 0.8;
      for (var a = 0; a < pts.length; a++){
        var pa = pts[a];
        for (var b = a + 1; b < pts.length; b++){
          var pb = pts[b];
          var lx = pa.x - pb.x, ly = pa.y - pb.y, ld2 = lx * lx + ly * ly;
          if (ld2 < linkDist2){
            var ratio = 1 - Math.sqrt(ld2) / linkDist;
            var la = ratio * (dark ? 0.2 : 0.17);
            ctx.strokeStyle = (pa.warm && pb.warm)
              ? 'rgba(255,154,77,' + la.toFixed(3) + ')'
              : (dark ? 'rgba(184,158,255,' + la.toFixed(3) + ')' : 'rgba(78,53,202,' + la.toFixed(3) + ')');
            ctx.beginPath();
            ctx.moveTo(pa.x, pa.y);
            ctx.lineTo(pb.x, pb.y);
            ctx.stroke();
          }
        }
      }

      // Luminous motes
      for (var k = 0; k < pts.length; k++){
        var m = pts[k];
        var pulse = 0.65 + 0.35 * Math.sin(t * m.tw + m.phase);
        var alpha = m.a * pulse * (dark ? (isStage ? 0.88 : 0.74) : 0.62);
        var rgb = m.warm
          ? (dark ? '255,168,98' : '228,108,28')
          : (dark ? '194,174,255' : '82,56,212');
        if (dark && m.r > 2.2){
          ctx.fillStyle = 'rgba(' + rgb + ',' + (alpha * 0.22).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(' + rgb + ',' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    resize();
    return { canvas: canvas, resize: resize, step: step, visible: true, fixed: !!opts.fixed };
  }

  var fields = [];

  // 1. Page-wide subtle ambient background canvas
  var bgCanvas = document.createElement('canvas');
  bgCanvas.className = 'bg-particles';
  bgCanvas.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(bgCanvas, document.body.firstChild);
  var bgField = makeField(bgCanvas, { mode: 'page', fixed: true });
  if (bgField) fields.push(bgField);

  // 2. Stage-band embers inside dark obsidian hero/headers
  var stageTargets = document.querySelectorAll('.stage-hero, .stage-head, .stage-cta');
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function(entries){
    entries.forEach(function(e){
      var f = e.target._iuField;
      if (f) f.visible = e.isIntersecting;
    });
  }, { rootMargin: '120px 0px' }) : null;

  stageTargets.forEach(function(el){
    var sc = document.createElement('canvas');
    sc.className = 'stage-particles';
    sc.setAttribute('aria-hidden', 'true');
    el.insertBefore(sc, el.firstChild);
    var f = makeField(sc, { mode: 'stage', fixed: false });
    if (f){
      el._iuField = f;
      fields.push(f);
      if (io) io.observe(el);
    }
  });

  if (!fields.length) return;

  var resizeTimer = null;
  window.addEventListener('resize', function(){
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function(){ fields.forEach(function(f){ f.resize(); }); }, 150);
  }, { passive: true });

  var last = performance.now();
  function loop(now){
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!document.hidden && !root.classList.contains('intro-on')){
      var t = now / 1000;
      for (var i = 0; i < fields.length; i++){
        if (fields[i].visible) fields[i].step(t, dt);
      }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
