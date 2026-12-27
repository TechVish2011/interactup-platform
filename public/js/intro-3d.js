// InteractUp scroll film: a single WebGL scene the camera flies through as you scroll.
// Chapters: Opening ring -> Stage (students) -> Campus city (colleges) -> Talent network
// (companies) -> Community globe -> Portal into the site.
import * as THREE from './vendor/three.module.min.js';

const intro = document.querySelector('.intro');
if (intro) boot();

function boot() {
  const root = document.documentElement;
  const canvas = intro.querySelector('.intro__canvas');
  const slides = [...intro.querySelectorAll('.intro__slide')];
  const bar = intro.querySelector('.intro__bar i');
  const cue = intro.querySelector('.intro__cue');
  const fade = intro.querySelector('.intro__fade');
  const shade = intro.querySelector('.intro__shade');
  const skip = document.querySelector('.intro__skip');
  const site = document.getElementById('site');
  let isStatic = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- page chrome: skip button + header takeover ----------
  function chrome() {
    const r = intro.getBoundingClientRect();
    const showHeaderHide = !isStatic && r.bottom > innerHeight * .62;
    const showSkip = !isStatic && r.bottom > innerHeight * .96;
    skip && skip.classList.toggle('is-hidden', !showSkip);
    root.classList.toggle('intro-on', showHeaderHide);
  }
  document.querySelectorAll('.intro__skip, .intro [data-skip]').forEach(btn => {
    btn.addEventListener('click', e => {
      if (!site) return;
      e.preventDefault();
      const hdrH = document.querySelector('.site-header')?.offsetHeight || 0;
      window.scrollTo({ top: Math.max(0, site.getBoundingClientRect().top + window.scrollY - hdrH), behavior: 'instant' });
      site.focus({ preventScroll: true });
      history.replaceState(null, '', '#site');
      chrome();
    });
  });

  let renderer = null;
  if (!isStatic) {
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (_) { renderer = null; }
    if (!renderer) isStatic = true;
  }
  if (isStatic) {
    root.classList.add('intro--static');
    slides.forEach(s => { s.style.opacity = ''; s.style.transform = ''; });
    chrome();
    addEventListener('scroll', chrome, { passive: true });
    return;
  }

  const small = Math.min(innerWidth, innerHeight) < 600;
  const DENSITY = small ? .55 : 1;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75));
  renderer.setClearColor(0x07051a, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07051a, .0105);
  const camera = new THREE.PerspectiveCamera(55, 1, .1, 600);

  // ---------- helpers ----------
  const rng = (seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(20261227);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const smooth = t => t * t * (3 - 2 * t);
  const easeOutBack = t => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const C = {
    violet: new THREE.Color('#8b6cff'), orange: new THREE.Color('#ff9a4d'), pink: new THREE.Color('#ff5fa2'),
    cyan: new THREE.Color('#5fd4ff'), cream: new THREE.Color('#fff2df'), white: new THREE.Color('#ffffff')
  };
  const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

  const GLOW = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.22, 'rgba(255,255,255,.6)');
    gr.addColorStop(.5, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const sprite = (color, scale, opacity = 1) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, opacity, ...ADD }));
    s.scale.setScalar(scale); return s;
  };
  const points = (pos, cols, size, opacity = 1) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (cols) g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ size, map: GLOW, vertexColors: !!cols, opacity, sizeAttenuation: true, ...ADD }));
  };
  // A gradient neon ring with two soft halo shells (cheap bloom).
  function neonRing(R, tube, a = C.violet, b = C.orange) {
    const grp = new THREE.Group();
    const geo = new THREE.TorusGeometry(R, tube, 18, 240);
    const pos = geo.attributes.position, cols = [], c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const ang = Math.atan2(pos.getY(i), pos.getX(i));
      c.lerpColors(a, b, (Math.sin(ang) + 1) / 2); cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    grp.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true })));
    [[3.2, .2], [8, .07]].forEach(([k, o]) => {
      const h = new THREE.Mesh(new THREE.TorusGeometry(R, tube * k, 12, 160), new THREE.MeshBasicMaterial({ vertexColors: false, color: a.clone().lerp(b, .5), opacity: o, ...ADD }));
      grp.add(h);
    });
    return grp;
  }
  const shader = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vY;
      void main(){ vUv = uv; vY = position.y; vec4 mv = modelViewMatrix * vec4(position,1.0);
      vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vY; ${frag}`,
    ...ADD, ...extra
  });

  // ---------- lights + starfield ----------
  scene.add(new THREE.AmbientLight(0x9a88ff, .55));
  const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(6, 12, 8); scene.add(key);

  {
    const n = Math.round(5200 * DENSITY), pos = [], cols = [], c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      pos.push((rng() - .5) * 320, (rng() - .5) * 190, 90 - rng() * 860);
      c.copy(rng() < .7 ? C.white : rng() < .5 ? C.violet : C.orange).multiplyScalar(.5 + rng() * .5);
      cols.push(c.r, c.g, c.b);
    }
    scene.add(points(pos, cols, .55, .9));
  }

  const chapters = [];
  const chapter = z => { const g = new THREE.Group(); g.position.z = z; scene.add(g); chapters.push(g); return g; };

  // ---------- 0 · Opening ring ----------
  const S0 = chapter(0);
  const ring0 = neonRing(9, .2); S0.add(ring0);
  const orbitA = new THREE.Mesh(new THREE.TorusGeometry(12.5, .03, 6, 200), new THREE.MeshBasicMaterial({ color: 0xffffff, opacity: .35, ...ADD }));
  const orbitB = new THREE.Mesh(new THREE.TorusGeometry(15, .025, 6, 200), new THREE.MeshBasicMaterial({ color: C.orange, opacity: .3, ...ADD }));
  orbitA.rotation.set(1.1, .3, 0); orbitB.rotation.set(-.9, -.5, 0); S0.add(orbitA, orbitB);
  const moonA = sprite(C.cream, 1.6); const moonB = sprite(C.orange, 1.3); orbitA.add(moonA); orbitB.add(moonB);
  S0.add(sprite(C.violet, 34, .3));
  const swirl0 = (() => {
    const n = Math.round(2200 * DENSITY), pos = [], cols = [], c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, r = 9 + (rng() + rng() + rng() - 1.5) * 4.5;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, (rng() - .5) * 3);
      c.lerpColors(C.violet, C.orange, (Math.sin(a) + 1) / 2).lerp(C.white, rng() * .3); cols.push(c.r, c.g, c.b);
    }
    return points(pos, cols, .22, .85);
  })();
  S0.add(swirl0);

  // ---------- 1 · The stage (students) ----------
  const S1 = chapter(-120);
  const metal = new THREE.MeshStandardMaterial({ color: 0xd9d4f0, metalness: .9, roughness: .22 });
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(10, 10.6, .8, 96), new THREE.MeshStandardMaterial({ color: 0x17112f, metalness: .5, roughness: .32 }));
  floor.position.y = -.4; S1.add(floor);
  const edge = neonRing(10.25, .07, C.orange, C.pink); edge.rotation.x = Math.PI / 2; edge.position.y = .02; S1.add(edge);
  const polar = new THREE.PolarGridHelper(9.6, 24, 6, 96, 0x8b6cff, 0x8b6cff);
  polar.material.transparent = true; polar.material.opacity = .22; polar.position.y = .015; S1.add(polar);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: GLOW, color: 0xffc58f, opacity: .75, ...ADD }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = .03; S1.add(pool);
  const mic = new THREE.Group(); S1.add(mic);
  const micBase = new THREE.Mesh(new THREE.CylinderGeometry(.55, .7, .12, 48), metal); micBase.position.y = .06;
  const micStand = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, 3.4, 16), metal); micStand.position.y = 1.75;
  const micNeck = new THREE.Mesh(new THREE.TorusGeometry(.2, .05, 10, 32), metal); micNeck.position.y = 3.42; micNeck.rotation.x = Math.PI / 2;
  const micHead = new THREE.Mesh(new THREE.SphereGeometry(.34, 32, 24), new THREE.MeshStandardMaterial({ color: 0x2b2440, metalness: .7, roughness: .4 }));
  micHead.position.y = 3.72;
  const micMesh = new THREE.Mesh(new THREE.SphereGeometry(.355, 14, 10), new THREE.MeshBasicMaterial({ color: 0xcfc6ff, wireframe: true, opacity: .55, ...ADD }));
  micMesh.position.y = 3.72;
  const micGlow = sprite(C.orange, 3.2, .7); micGlow.position.y = 3.72;
  mic.add(micBase, micStand, micNeck, micHead, micMesh, micGlow);
  const beams = [];
  [[-7, 17, 4, C.violet], [7, 17, 3, C.orange], [0, 18, -7, C.pink]].forEach(([x, y, z, col]) => {
    const spot = new THREE.SpotLight(col, 5, 40, .34, .6, 0);
    spot.position.set(x, y, z); spot.target.position.set(0, 0, 0); S1.add(spot, spot.target);
    const geo = new THREE.ConeGeometry(3.8, 18, 48, 1, true); geo.translate(0, -9, 0);
    const mat = shader(`uniform vec3 uColor; uniform float uOpacity;
      void main(){ float h = clamp(-vY / 18.0, 0.0, 1.0); float f = abs(dot(normalize(vN), normalize(vV)));
      float a = pow(f, 2.2) * (1.0 - h * .75) * smoothstep(0.0, .06, h) * uOpacity;
      gl_FragColor = vec4(uColor * a, a);
      #include <colorspace_fragment>
      }`, { uColor: { value: col.clone() }, uOpacity: { value: .55 } }, { side: THREE.DoubleSide });
    const cone = new THREE.Mesh(geo, mat); cone.position.set(x, y, z);
    const lamp = sprite(col, 3, .9); lamp.position.set(x, y, z);
    S1.add(cone, lamp);
    beams.push({ cone, spot, base: new THREE.Vector3(x, y, z), phase: beams.length * 2.1 });
  });
  const audience = (() => {
    const seats = [];
    for (let r = 0; r < 6; r++) {
      const R = 13 + r * 1.7, count = Math.floor((R * Math.PI * 2 * .8) / .95);
      for (let i = 0; i < count; i++) {
        const a = Math.PI * .6 + (i / count) * Math.PI * 1.6 + (r % 2) * .02;
        seats.push([Math.cos(a) * R, -1.3 + r * .55, Math.sin(a) * R]);
      }
    }
    const mesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.27, .5, 4, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .55, metalness: .1 }), seats.length);
    const m = new THREE.Matrix4(), c = new THREE.Color(), phone = [], pcol = [];
    seats.forEach(([x, y, z], i) => {
      m.makeTranslation(x, y + .52, z); mesh.setMatrixAt(i, m);
      c.lerpColors(new THREE.Color('#2a2060'), new THREE.Color('#5b3fb0'), rng()); mesh.setColorAt(i, c);
      if (rng() < .55) { phone.push(x, y + 1.35, z); c.copy(rng() < .7 ? C.cream : C.orange); pcol.push(c.r, c.g, c.b); }
    });
    S1.add(mesh);
    const lights = points(phone, pcol, .5, 0); S1.add(lights);
    return lights;
  })();

  // ---------- 2 · Campus city (colleges) ----------
  const S2 = chapter(-260);
  const grid2 = new THREE.GridHelper(150, 50, 0x8b6cff, 0x3a2a7a);
  grid2.material.transparent = true; grid2.material.opacity = .45; S2.add(grid2);
  const ground2 = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.MeshStandardMaterial({ color: 0x0c0924, roughness: .9 }));
  ground2.rotation.x = -Math.PI / 2; ground2.position.y = -.02; S2.add(ground2);
  const stripes = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 4; x++) {
      const gr = g.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, '#ffd2a1'); gr.addColorStop(.5, x % 2 ? '#b59cff' : '#ffb27a'); gr.addColorStop(1, '#6b4fd8');
      g.fillStyle = gr; g.fillRect(6 + x * 15, 4, 6, 56);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const N2 = small ? 11 : 13, SP = 3.4, half = (N2 - 1) / 2;
  const towers = [];
  for (let i = 0; i < N2; i++) for (let j = 0; j < N2; j++) {
    const x = (i - half) * SP, z = (j - half) * SP, d = Math.hypot(x, z);
    if (d < 6.5) continue;
    towers.push({ x, z, d, h: 1.2 + rng() * 4 + Math.max(0, 1 - d / 30) * rng() * 6, w: 1.6 + rng() * .9 });
  }
  const maxD = Math.max(...towers.map(t => t.d));
  const city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0),
    (() => { const wall = new THREE.MeshStandardMaterial({ color: 0x241c52, roughness: .45, metalness: .35, emissive: 0xffffff, emissiveMap: stripes, emissiveIntensity: .9 }); const roof = new THREE.MeshStandardMaterial({ color: 0x3b2f7e, roughness: .3, metalness: .5, emissive: 0x2a1d66, emissiveIntensity: .6 }); return [wall, wall, roof, wall, wall, wall]; })(), towers.length);
  { const c = new THREE.Color(); towers.forEach((t, i) => { c.setHSL(.7 + rng() * .08, .45, .35 + rng() * .2); city.setColorAt(i, c); }); }
  S2.add(city);
  const hall = new THREE.Group(); S2.add(hall);
  const hallBase = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.4, 2.2, 48), new THREE.MeshStandardMaterial({ color: 0x2b2160, metalness: .4, roughness: .35 }));
  hallBase.position.y = 1.1;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3.6, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a2c86, metalness: .6, roughness: .25 }));
  dome.position.y = 2.2;
  const domeWire = new THREE.Mesh(new THREE.SphereGeometry(3.65, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.orange, wireframe: true, opacity: .45, ...ADD }));
  domeWire.position.y = 2.2;
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(.05, .14, 4.5, 8), metal); spire.position.y = 8;
  const beacon = sprite(C.orange, 3, 1); beacon.position.y = 10.4;
  const hallRing = neonRing(4.6, .05, C.violet, C.orange); hallRing.rotation.x = Math.PI / 2; hallRing.position.y = .05;
  hall.add(hallBase, dome, domeWire, spire, beacon, hallRing);
  S2.add((() => { const l = new THREE.PointLight(0xb59cff, 2.2, 90, 0); l.position.set(0, 22, 0); return l; })());
  const traffic = (() => {
    const n = Math.round(90 * DENSITY), cars = [], pos = new Float32Array(n * 3), cols = [];
    for (let i = 0; i < n; i++) {
      cars.push({ axis: rng() < .5 ? 0 : 1, lane: (Math.floor(rng() * (N2 - 1)) - half + .5) * SP, speed: (rng() < .5 ? -1 : 1) * (6 + rng() * 8), off: rng() * 60 });
      const c = rng() < .5 ? C.orange : C.cyan; cols.push(c.r, c.g, c.b);
    }
    const p = points(Array.from(pos), cols, .7, .95); S2.add(p);
    return { p, cars, n };
  })();

  // ---------- 3 · Talent network (companies) ----------
  const S3 = chapter(-400);
  const hubs = [new THREE.Vector3(-8, 3, 0), new THREE.Vector3(8, -2.5, -3), new THREE.Vector3(1, 5, 7)];
  const hubMeshes = hubs.map((h, i) => {
    const g = new THREE.Group(); g.position.copy(h);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 0), new THREE.MeshStandardMaterial({ color: 0xff9a4d, emissive: 0xff7a2e, emissiveIntensity: .7, flatShading: true, metalness: .3, roughness: .3 }));
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6, 1), new THREE.MeshBasicMaterial({ color: i === 1 ? C.pink : C.orange, wireframe: true, opacity: .4, ...ADD }));
    g.add(core, shell, sprite(C.orange, 9, .55)); S3.add(g); return { g, core, shell };
  });
  const net = (() => {
    const n = Math.round(190 * DENSITY), nodes = [];
    for (let i = 0; i < n; i++) {
      const u = rng() * 2 - 1, a = rng() * Math.PI * 2, r = 9 + rng() * 15, s = Math.sqrt(1 - u * u);
      const v = new THREE.Vector3(Math.cos(a) * s * r, u * r * .7, Math.sin(a) * s * r);
      let best = 0; hubs.forEach((h, k) => { if (v.distanceTo(h) < v.distanceTo(hubs[best])) best = k; });
      nodes.push({ v, hub: best, d: v.length(), phase: rng(), speed: .25 + rng() * .35 });
    }
    nodes.sort((a, b) => a.d - b.d);
    const npos = [], ncol = [], lpos = [], lcol = [], c = new THREE.Color();
    nodes.forEach(nd => {
      c.copy(rng() < .6 ? C.violet : C.cyan).lerp(C.white, .2);
      npos.push(nd.v.x, nd.v.y, nd.v.z); ncol.push(c.r, c.g, c.b);
      const h = hubs[nd.hub]; lpos.push(nd.v.x, nd.v.y, nd.v.z, h.x, h.y, h.z);
      lcol.push(c.r * .7, c.g * .7, c.b * .7, 1, .6, .3);
    });
    const dots = points(npos, ncol, .9, .95); S3.add(dots);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3));
    lg.setAttribute('color', new THREE.Float32BufferAttribute(lcol, 3));
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, opacity: .55, ...ADD }));
    S3.add(lines);
    const pulses = points(new Array(nodes.length * 3).fill(0), null, .55, 1);
    pulses.material.color = new THREE.Color('#ffd9b0'); S3.add(pulses);
    return { nodes, lines, pulses, dots };
  })();

  // ---------- 4 · Community globe ----------
  const S4 = chapter(-540);
  const globe = new THREE.Group(); S4.add(globe);
  const GR = 13;
  {
    const n = Math.round(3400 * DENSITY), pos = [], cols = [], c = new THREE.Color(), golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), th = golden * i;
      pos.push(Math.cos(th) * r * GR, y * GR, Math.sin(th) * r * GR);
      c.lerpColors(C.violet, C.pink, clamp(1 - (y + 1) / 1.4)).lerp(C.orange, clamp((-.2 - y) * 1.2));
      cols.push(c.r, c.g, c.b);
    }
    globe.add(points(pos, cols, .3, .95));
  }
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(GR - .25, 48, 32), new THREE.MeshBasicMaterial({ color: 0x0a0722 })));
  S4.add(new THREE.Mesh(new THREE.SphereGeometry(GR * 1.16, 48, 32), shader(`uniform vec3 uColor;
    void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(1.0 - f, 2.6) * .9;
    gl_FragColor = vec4(uColor * a, a);
    #include <colorspace_fragment>
    }`, { uColor: { value: C.violet.clone() } }, { side: THREE.BackSide })));
  const arcs = [];
  for (let i = 0; i < 46; i++) {
    const rv = () => new THREE.Vector3(rng() - .5, rng() - .5, rng() - .5).normalize().multiplyScalar(GR);
    const a = rv(), b = rv(); const dd = a.distanceTo(b); if (dd < 6 || dd > GR * 1.7) { i--; continue; }
    const mid = a.clone().add(b).multiplyScalar(.5).normalize().multiplyScalar(GR * (1.25 + a.distanceTo(b) / GR * .25));
    const pts = new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(60);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: i % 3 ? C.orange : C.cream, opacity: .8, ...ADD }));
    line.geometry.setDrawRange(0, 0); globe.add(line);
    const head = sprite(C.cream, 1.1, 0); globe.add(head);
    arcs.push({ line, pts, head, delay: i / 46 });
  }
  const orbit4 = new THREE.Mesh(new THREE.TorusGeometry(19, .05, 6, 220), new THREE.MeshBasicMaterial({ color: C.orange, opacity: .5, ...ADD }));
  orbit4.rotation.set(1.25, .2, .3); S4.add(orbit4);
  const moon4 = sprite(C.cream, 2.4); orbit4.add(moon4);

  // ---------- 5 · Portal ----------
  const S5 = chapter(-660);
  const portal = neonRing(12, .38); S5.add(portal);
  const portal2 = new THREE.Mesh(new THREE.TorusGeometry(13.8, .05, 6, 240), new THREE.MeshBasicMaterial({ color: C.cream, opacity: .5, ...ADD }));
  S5.add(portal2);
  const discMat = shader(`uniform float uOpacity; uniform float uTime; uniform vec3 uA; uniform vec3 uB;
    void main(){ float d = length(vUv - .5) * 2.0; float ripple = .5 + .5 * sin(d * 26.0 - uTime * 2.4);
    vec3 col = mix(uA, uB, smoothstep(0.0, 1.0, d)); float a = (1.0 - smoothstep(.55, 1.0, d)) * (0.55 + ripple * .25) * uOpacity;
    gl_FragColor = vec4(col * a, a);
    #include <colorspace_fragment>
    }`, { uOpacity: { value: .25 }, uTime: { value: 0 }, uA: { value: C.cream.clone() }, uB: { value: C.violet.clone() } }, { side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(12, 96), discMat); S5.add(disc);
  const vortex = (() => {
    const n = Math.round(3000 * DENSITY), pos = [], cols = [], c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const u = rng(), r = 2.5 + u * 34, a = rng() * Math.PI * 2 + u * 7;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, u * u * 45 + (rng() - .5) * 2);
      c.lerpColors(C.cream, C.violet, u).lerp(C.orange, rng() * .35); cols.push(c.r, c.g, c.b);
    }
    const p = points(pos, cols, .3, .9); S5.add(p); return p;
  })();

  // ---------- camera choreography ----------
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const KEYS = [
    [0, V(0, 2, 50), V(0, 0, 0)],
    [.07, V(6, 1.5, 27), V(0, 0, 0)],
    [.13, V(0, .5, 7), V(0, 0, -30)],
    [.18, V(0, 7.5, -88), V(0, 1.8, -120)],
    [.25, V(14, 5, -108), V(0, 2.2, -120)],
    [.32, V(-11, 3.6, -111), V(0, 2.6, -120)],
    [.37, V(0, 24, -206), V(0, 0, -250)],
    [.45, V(27, 17, -240), V(0, 2, -260)],
    [.53, V(-12, 11, -281), V(0, 4, -262)],
    [.585, V(0, 4, -360), V(0, 0, -400)],
    [.655, V(-19, 6, -386), V(0, 0, -400)],
    [.725, V(15, -3, -379), V(0, 0, -400)],
    [.775, V(0, 3, -500), V(0, 0, -540)],
    [.855, V(27, 10, -527), V(0, 0, -540)],
    [.925, V(5, 1, -616), V(0, 0, -660)],
    [1, V(0, 0, -657.5), V(0, 0, -720)]
  ];
  const posCurve = new THREE.CatmullRomCurve3(KEYS.map(k => k[1]), false, 'centripetal');
  const lookCurve = new THREE.CatmullRomCurve3(KEYS.map(k => k[2]), false, 'centripetal');
  const tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  function curveT(p) {
    let i = 0; while (i < KEYS.length - 2 && p > KEYS[i + 1][0]) i++;
    const u = clamp((p - KEYS[i][0]) / (KEYS[i + 1][0] - KEYS[i][0]));
    const eased = u * .35 + smooth(u) * .65; // soft "beats" at each shot
    return (i + eased) / (KEYS.length - 1);
  }

  // ---------- text timeline (fades like captions in a film) ----------
  const WINDOWS = [[-1, .115], [.165, .335], [.385, .545], [.595, .73], [.785, .94]];
  const LABELS = [[0, 'Intro'], [.15, '01 Students'], [.36, '02 Colleges'], [.575, '03 Companies'], [.765, '04 Communities'], [.94, 'Enter']];
  let lastLabel = '';
  function captions(p) {
    const F = .028;
    slides.forEach((s, i) => {
      const [a, b] = WINDOWS[i];
      const o = Math.min(smooth(seg(p, a, a + F)), 1 - smooth(seg(p, b - F, b)));
      const y = (1 - smooth(seg(p, a, a + F))) * 26 - smooth(seg(p, b - F, b)) * 26;
      s.style.opacity = o.toFixed(3);
      s.style.transform = `translateY(${y.toFixed(1)}px)`;
      s.classList.toggle('is-active', o > .5);
    });
    let label = LABELS[0][1]; for (const [at, l] of LABELS) if (p >= at) label = l;
    if (cue && label !== lastLabel) { cue.textContent = label; lastLabel = label; }
  }

  // ---------- sizing ----------
  let W = 0, H = 0;
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = W < 700 ? 68 : 55;
    // Push the subject right on wide screens (text sits left) and up on phones (text sits low).
    if (W > 900) camera.setViewOffset(W, H, -W * .17, 0, W, H);
    else if (W < 700) camera.setViewOffset(W, H, 0, H * .16, W, H);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  const fadeColor = () => { if (fade) fade.style.background = '#0b091d'; };

  // ---------- loop ----------
  let target = 0, current = 0, visible = true, running = false, last = performance.now(), mx = 0, my = 0, smx = 0, smy = 0;
  const progress = () => { const r = intro.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tp = new THREE.Vector3();

  function update(p, t, dt) {
    // camera
    const ct = curveT(p);
    posCurve.getPoint(ct, tmpP); lookCurve.getPoint(ct, tmpL);
    smx += (mx - smx) * Math.min(1, dt * 3); smy += (my - smy) * Math.min(1, dt * 3);
    if (W < 700) tmpP.sub(tmpL).multiplyScalar(1.35).add(tmpL); // portrait: pull back so subjects fit
    camera.position.copy(tmpP);
    camera.lookAt(tmpL);
    right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
    camera.position.addScaledVector(right, smx * 1.4).addScaledVector(up, -smy * .9);
    camera.lookAt(tmpL);
    camera.rotateZ(Math.sin(p * Math.PI * 5) * .035);
    chapters.forEach(g => { g.visible = Math.abs(camera.position.z - g.position.z) < 230; });

    // 0 · ring
    if (S0.visible) {
      ring0.rotation.z = t * .12 + p * 3; swirl0.rotation.z = -t * .05 - p * 6;
      orbitA.rotation.z = t * .3; orbitB.rotation.z = -t * .22;
      moonA.position.set(12.5, 0, 0); moonB.position.set(-15, 0, 0);
    }
    // 1 · stage
    if (S1.visible) {
      const s = seg(p, .15, .34);
      beams.forEach((b, i) => {
        const sway = Math.sin(t * .6 + b.phase) * 2.2;
        tp.set(sway, 0, Math.cos(t * .5 + b.phase) * 1.6);
        b.spot.target.position.copy(tp);
        const dir = tp.clone().sub(b.base).normalize();
        b.cone.quaternion.setFromUnitVectors(V(0, -1, 0), dir);
        b.cone.material.uniforms.uOpacity.value = .35 + .3 * smooth(s);
      });
      audience.material.opacity = smooth(seg(p, .2, .31)) * (.75 + Math.sin(t * 4) * .1);
      micGlow.material.opacity = .45 + Math.sin(t * 2.4) * .2 + s * .3;
      mic.rotation.y = t * .2;
    }
    // 2 · city
    if (S2.visible) {
      const s = seg(p, .335, .49);
      towers.forEach((tw, i) => {
        const g = clamp((s - (tw.d / maxD) * .55) / .45);
        const k = Math.max(.001, g < 1 ? easeOutBack(g) : 1);
        m4.compose(tp.set(tw.x, 0, tw.z), q.identity(), sc.set(tw.w, tw.h * k, tw.w)); city.setMatrixAt(i, m4);
      });
      city.instanceMatrix.needsUpdate = true;
      const hs = smooth(seg(p, .33, .42));
      hall.scale.set(1, Math.max(.001, hs), 1);
      beacon.material.opacity = (.6 + Math.sin(t * 5) * .4) * hs;
      domeWire.rotation.y = t * .15;
      const arr = traffic.p.geometry.attributes.position.array, span = N2 * SP;
      traffic.cars.forEach((c, i) => {
        const along = ((c.off + t * c.speed) % span + span) % span - span / 2;
        arr[i * 3] = c.axis ? c.lane : along; arr[i * 3 + 1] = .3; arr[i * 3 + 2] = c.axis ? along : c.lane;
      });
      traffic.p.geometry.attributes.position.needsUpdate = true;
      traffic.p.material.opacity = smooth(seg(p, .4, .47));
    }
    // 3 · network
    if (S3.visible) {
      const s = smooth(seg(p, .56, .7)), n = net.nodes.length, shown = Math.floor(n * s);
      net.lines.geometry.setDrawRange(0, shown * 2);
      net.dots.material.opacity = .25 + .7 * smooth(seg(p, .54, .62));
      const arr = net.pulses.geometry.attributes.position.array;
      net.nodes.forEach((nd, i) => {
        const h = hubs[nd.hub];
        if (i < shown) { const f = (t * nd.speed + nd.phase) % 1; tp.copy(nd.v).lerp(h, f); }
        else tp.copy(h);
        arr[i * 3] = tp.x; arr[i * 3 + 1] = tp.y; arr[i * 3 + 2] = tp.z;
      });
      net.pulses.geometry.attributes.position.needsUpdate = true;
      hubMeshes.forEach((h, i) => { h.core.rotation.set(t * .4 + i, t * .3, 0); h.shell.rotation.set(-t * .2, t * .25 + i, 0); h.g.scale.setScalar(.85 + .15 * Math.sin(t * 1.5 + i * 2)); });
      S3.rotation.y = t * .04 + p * .8;
    }
    // 4 · globe
    if (S4.visible) {
      const s = seg(p, .75, .9);
      globe.rotation.y = t * .06 + p * 2.2; globe.rotation.x = .28;
      arcs.forEach(a => {
        const r = clamp((s - a.delay * .6) / .4), cnt = Math.floor(r * a.pts.length);
        a.line.geometry.setDrawRange(0, cnt);
        a.head.material.opacity = r > 0 && r < 1 ? 1 : 0;
        if (cnt > 0) a.head.position.copy(a.pts[Math.min(cnt, a.pts.length - 1)]);
      });
      orbit4.rotation.z = t * .25;
      moon4.position.set(19, 0, 0);
    }
    // 5 · portal
    if (S5.visible) {
      const s = seg(p, .88, 1);
      portal.rotation.z = t * .2; portal2.rotation.z = -t * .15;
      vortex.rotation.z = t * .18 + s * 4;
      discMat.uniforms.uTime.value = t;
      discMat.uniforms.uOpacity.value = .25 + smooth(s) * 2.6 + smooth(seg(p, .96, 1)) * 6;
      portal.scale.setScalar(1 + smooth(seg(p, .95, 1)) * .25);
    }

    captions(p);
    if (bar) bar.style.width = (p * 100).toFixed(2) + '%';
    if (shade) shade.style.opacity = (1 - smooth(seg(p, .945, .985))).toFixed(3);
    if (fade) fade.style.opacity = smooth(seg(p, .975, .999)).toFixed(3);
  }

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    current += (target - current) * (1 - Math.exp(-dt * 7));
    if (Math.abs(target - current) < .00005) current = target;
    update(current, now / 1000, dt);
    renderer.render(scene, camera);
    if (visible) requestAnimationFrame(frame); else running = false;
  }
  function wake() {
    target = progress(); chrome();
    if (visible && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
  }

  root.classList.add('intro--gl');
  resize(); fadeColor();
  target = current = progress();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }).observe(intro);
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', () => { resize(); wake(); });
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });
  new MutationObserver(fadeColor).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); root.classList.add('intro--static'); isStatic = true; chrome(); });
  wake();
}
