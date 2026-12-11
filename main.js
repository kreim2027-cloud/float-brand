(() => {
  'use strict';

  const root = document.documentElement;
  const wmSpan = document.querySelector('.wordmark span');
  const scene = document.getElementById('scene');
  const layersWrap = document.getElementById('layers');
  const layers = Array.from(layersWrap.querySelectorAll('.layer')).map(el => ({
    el,
    inner: el.querySelector('.layer__in'),
    depth: parseFloat(el.dataset.depth || '0'),
    stages: (el.dataset.stages || '').split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n)),
    on: false
  }));
  const hero = document.getElementById('hero');
  const wordmark = document.getElementById('wordmark');
  const intro = document.getElementById('intro');
  const panelItems = Array.from(document.querySelectorAll('.panel__item'));
  const chips = Array.from(document.querySelectorAll('#chips .chip'));
  const railFill = document.getElementById('railFill');
  const hint = document.getElementById('hint');
  const nav = document.getElementById('nav');

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* palette per stage: bg, bg2, accent, accent2, ink, glow */
  const PALETTES = [
    { bg:[6,7,11],   bg2:[11,14,22],  accent:[255,178,76],  accent2:[255,122,47], ink:[246,239,227], glow:[255,150,60] },
    { bg:[10,6,7],   bg2:[23,10,13],  accent:[255,91,74],   accent2:[255,46,99],  ink:[250,237,233], glow:[255,72,72] },
    { bg:[4,16,15],  bg2:[6,34,31],   accent:[63,227,198],  accent2:[20,184,166], ink:[232,251,246], glow:[30,205,182] },
    { bg:[8,6,15],   bg2:[21,12,38],  accent:[183,156,255], accent2:[139,92,246], ink:[240,236,255], glow:[152,112,255] },
    { bg:[8,6,3],    bg2:[23,18,11],  accent:[242,200,121], accent2:[213,162,76], ink:[251,243,226], glow:[232,182,102] }
  ];
  const N = PALETTES.length;

  const mix = (a, b, t) => [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];

  let lastPalette = '';
  function applyPalette(stageF) {
    const i = Math.min(N - 1, Math.max(0, Math.floor(stageF)));
    const j = Math.min(N - 1, i + 1);
    const t = Math.min(1, Math.max(0, stageF - i));
    const a = PALETTES[i], b = PALETTES[j];
    const key = i + ':' + Math.round(t * 40);
    if (key === lastPalette) return;
    lastPalette = key;
    const s = root.style;
    s.setProperty('--bg', mix(a.bg, b.bg, t).join(','));
    s.setProperty('--bg2', mix(a.bg2, b.bg2, t).join(','));
    s.setProperty('--accent', mix(a.accent, b.accent, t).join(','));
    s.setProperty('--accent2', mix(a.accent2, b.accent2, t).join(','));
    s.setProperty('--ink', mix(a.ink, b.ink, t).join(','));
    s.setProperty('--glow', mix(a.glow, b.glow, t).join(','));
  }

  let currentStage = -1;
  function setStage(n) {
    if (n === currentStage) return;
    currentStage = n;
    scene.dataset.stage = String(n);
    panelItems.forEach((el, idx) => el.classList.toggle('is-on', idx === n));
    chips.forEach((el, idx) => el.classList.toggle('is-on', idx === n));
    layers.forEach(l => {
      const on = l.stages.indexOf(n) !== -1;
      if (on !== l.on) {
        l.on = on;
        l.el.classList.toggle('is-on', on);
      }
    });
  }

  /* ---------- scroll progress ---------- */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let targetP = 0;
  let smoothP = 0;

  function readScroll() {
    const rect = scene.getBoundingClientRect();
    const total = scene.offsetHeight - window.innerHeight;
    targetP = clamp(-rect.top / Math.max(1, total), 0, 1);
  }

  /* ---------- pointer parallax ---------- */
  let mx = 0, my = 0, smx = 0, smy = 0;
  if (!reduce) {
    window.addEventListener('pointermove', e => {
      mx = (e.clientX / window.innerWidth) * 2 - 1;
      my = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }

  /* ---------- frame ---------- */
  let lastRail = -1;
  function frame() {
    smoothP += (targetP - smoothP) * (reduce ? 1 : 0.12);
    smx += (mx - smx) * 0.07;
    smy += (my - smy) * 0.07;

    const stageF = smoothP * (N - 1);
    applyPalette(stageF);
    setStage(Math.round(stageF));

    const pct = Math.round(smoothP * 1000) / 10;
    if (pct !== lastRail) {
      lastRail = pct;
      railFill.style.width = pct + '%';
    }

    if (layersWrap) {
      for (const l of layers) {
        if (!l.on) continue;
        const dx = smx * l.depth * 64;
        const dy = smy * l.depth * 48 + (smoothP - 0.5) * l.depth * -150;
        l.inner.style.transform =
          'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0) rotate(var(--r,0deg))';
      }
    }

    hero.style.transform =
      'translate(-50%,-50%) translate3d(' + (smx * -9).toFixed(1) + 'px,' +
      (smy * -7).toFixed(1) + 'px,0)';

    wordmark.style.transform =
      'translate(-50%,-50%) translate3d(' + (smx * -16).toFixed(1) + 'px,' +
      (smy * -12 + (smoothP - 0.5) * -90).toFixed(1) + 'px,0)';

    intro.classList.toggle('is-out', smoothP > 0.055);
    hint.classList.toggle('is-hidden', smoothP > 0.015);

    requestAnimationFrame(frame);
  }

  /* ---------- chips: jump to a stage ---------- */
  chips.forEach(chip => {
    chip.addEventListener('click', () => {
      const i = parseInt(chip.dataset.goto, 10);
      const top = scene.offsetTop + (i / (N - 1)) * (scene.offsetHeight - window.innerHeight);
      window.scrollTo({ top, behavior: reduce ? 'instant' : 'smooth' });
    });
  });

  /* ---------- nav + reveal ---------- */
  const onScrollUi = () => nav.classList.toggle('is-solid', window.scrollY > 30);
  window.addEventListener('scroll', readScroll, { passive: true });
  window.addEventListener('scroll', onScrollUi, { passive: true });
  window.addEventListener('resize', readScroll);

  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  function jumpTo(i) {
    const top = scene.offsetTop + (clamp(i, 0, N - 1) / (N - 1)) * (scene.offsetHeight - window.innerHeight);
    window.scrollTo({ top, behavior: 'instant' });
    readScroll();
    smoothP = targetP;
  }

  const PARAMS = new URLSearchParams(location.search);
  if (PARAMS.get('flat') !== null) {
    document.body.classList.add('is-flat');
    document.querySelectorAll('.reveal').forEach(el => el.classList.add('in'));
    return;
  }

  const FIXED = PARAMS.get('fixed');
  if (FIXED !== null) {
    const i = clamp(parseInt(FIXED, 10) || 0, 0, N - 1);
    document.body.classList.add('is-fixed');
    applyPalette(i);
    setStage(i);
    railFill.style.width = (i / (N - 1) * 100) + '%';
    if (i > 0) { intro.classList.add('is-out'); }
    hint.classList.add('is-hidden');
    document.querySelectorAll('.reveal').forEach(el => el.classList.add('in'));
    fitWordmark();
    return;
  }

  const qs = new URLSearchParams(location.search).get('s');
  if (qs !== null) {
    jumpTo(parseInt(qs, 10) || 0);
    setTimeout(() => jumpTo(parseInt(qs, 10) || 0), 250);
  }

  function makeMotes() {
    const box = document.getElementById('motes');
    if (!box || reduce) return;
    for (let i = 0; i < 14; i++) {
      const d = document.createElement('div');
      const s = 1.5 + Math.random() * 2.5;
      d.className = 'mote';
      d.style.cssText = 'left:' + (4 + Math.random() * 92).toFixed(1) + '%;top:' + (30 + Math.random() * 66).toFixed(1) +
        '%;width:' + s.toFixed(1) + 'px;height:' + s.toFixed(1) + 'px;--dur:' + (14 + Math.random() * 12).toFixed(1) +
        's;--dly:-' + (Math.random() * 18).toFixed(1) + 's;--dx:' + (Math.random() * 60 - 30).toFixed(0) + 'px;opacity:.45';
      box.appendChild(d);
    }
  }

  function fitWordmark() {
    if (!wmSpan) return;
    const vw = window.innerWidth;
    const target = vw < 760 ? 0.84 : 0.56;
    wmSpan.style.fontSize = '10vw';
    const w = wmSpan.getBoundingClientRect().width;
    if (!w) return;
    const fs = 0.1 * vw * (target * vw) / w;
    wmSpan.style.fontSize = Math.min(fs, vw * 0.62) + 'px';
  }
  fitWordmark();
  makeMotes();
  window.addEventListener('resize', fitWordmark);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitWordmark);

  readScroll();
  smoothP = targetP;
  onScrollUi();
  requestAnimationFrame(frame);
})();
