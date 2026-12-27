// InteractUp — Stage Spotlight custom cursor (desktop mouse only, reduced-motion safe)
(function(){
  if (!window.matchMedia) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.matchMedia('(pointer: fine) and (hover: hover)').matches) return;

  var root = document.documentElement;
  var dot = document.createElement('div');
  var ring = document.createElement('div');
  dot.className = 'iu-cursor-dot';
  ring.className = 'iu-cursor-ring';
  dot.setAttribute('aria-hidden', 'true');
  ring.setAttribute('aria-hidden', 'true');
  document.body.append(ring, dot);

  var mx = -100, my = -100, rx = -100, ry = -100;
  var visible = false, active = false, raf = 0;

  var INTERACTIVE = 'a,button,summary,[role="button"],label.check,.chip,.path-card,.pod,.card-link';
  var NATIVE_TEXT = 'input,textarea,select,[contenteditable="true"],video,audio';
  var DARK_SURFACE = '.intro,.stage-hero,.stage-head,.booth-console,.stage-cta,.podium-band,.sidebar,.site-footer';

  function classify(target){
    if (!target || !target.closest) return;
    var isText = !!target.closest(NATIVE_TEXT);
    var isLink = !isText && !!target.closest(INTERACTIVE);
    var isStage = root.dataset.theme === 'dark' || !!target.closest(DARK_SURFACE);
    dot.classList.toggle('is-text', isText);
    ring.classList.toggle('is-text', isText);
    dot.classList.toggle('is-link', isLink);
    ring.classList.toggle('is-link', isLink);
    dot.classList.toggle('is-stage', isStage);
    ring.classList.toggle('is-stage', isStage);
  }

  function show(){
    if (!visible){
      visible = true;
      dot.classList.add('is-on');
      ring.classList.add('is-on');
      root.classList.add('has-cursor');
    }
    if (!raf){
      raf = requestAnimationFrame(tick);
    }
  }

  function hide(){
    visible = false;
    dot.classList.remove('is-on', 'is-down');
    ring.classList.remove('is-on', 'is-down');
  }

  function tick(){
    rx += (mx - rx) * 0.18;
    ry += (my - ry) * 0.18;
    dot.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0)';
    ring.style.transform = 'translate3d(' + rx.toFixed(2) + 'px,' + ry.toFixed(2) + 'px,0)';
    if (visible && (Math.abs(mx - rx) > 0.15 || Math.abs(my - ry) > 0.15)){
      raf = requestAnimationFrame(tick);
    } else {
      rx = mx; ry = my;
      ring.style.transform = 'translate3d(' + rx + 'px,' + ry + 'px,0)';
      raf = 0;
    }
  }

  window.addEventListener('pointermove', function(e){
    if (e.pointerType && e.pointerType !== 'mouse') return;
    mx = e.clientX; my = e.clientY;
    if (!active){ rx = mx; ry = my; active = true; }
    classify(e.target);
    show();
  }, { passive: true });

  window.addEventListener('pointerdown', function(e){
    if (e.pointerType && e.pointerType !== 'mouse') return;
    dot.classList.add('is-down');
    ring.classList.add('is-down');
  }, { passive: true });

  window.addEventListener('pointerup', function(){
    dot.classList.remove('is-down');
    ring.classList.remove('is-down');
  }, { passive: true });

  document.addEventListener('pointerleave', hide, { passive: true });
  window.addEventListener('blur', hide, { passive: true });
})();
