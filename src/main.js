import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Draggable } from 'gsap/Draggable';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, Draggable);

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
if (reduced) document.documentElement.classList.add('no-motion');

/* ---------- Smooth scroll ---------- */
let lenis = null;
if (!reduced) {
  lenis = new Lenis({ duration: 1.1, easing: (t) => 1 - Math.pow(1 - t, 4), smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    if (id.length < 2) return;
    const el = $(id);
    if (!el) return;
    e.preventDefault();
    closeMenus();
    lenis.scrollTo(id === '#top' ? 0 : el, { offset: id === '#promo' || id === '#book' ? -20 : -80 });
  }));
}

/* ---------- Loader: progress follows the real load, then the lens opens ---------- */
let stageReadyResolve;
const stageReady = new Promise((r) => { stageReadyResolve = r; });
function runLoader() {
  const el = $('[data-loader]');
  if (!el) return Promise.resolve();
  const count = $('[data-loader-count]', el);
  const arc = $('.loader__arc', el);
  const finish = () => { el.remove(); lenis?.start(); };
  lenis?.stop();
  const ready = Promise.all([document.fonts?.ready ?? Promise.resolve(), stageReady]);
  const cap = new Promise((r) => setTimeout(r, 5000));
  if (reduced) {
    return Promise.race([ready, cap]).then(() => new Promise((res) => {
      gsap.to(el, { autoAlpha: 0, duration: 0.3, onComplete: () => { finish(); res(); } });
    }));
  }
  let seen = false;
  try { seen = sessionStorage.getItem('sl-intro') === '1'; sessionStorage.setItem('sl-intro', '1'); } catch { /* private mode */ }
  const p = { v: 0 };
  const draw = () => { const n = Math.round(p.v); count.textContent = String(n); arc.style.strokeDasharray = `${n} 100`; };
  const creep = gsap.to(p, { v: 86, duration: seen ? 0.5 : 1.8, ease: 'power2.out', onUpdate: draw });
  const minTime = new Promise((r) => setTimeout(r, seen ? 500 : 1500));
  return Promise.race([Promise.all([ready, minTime]), cap]).then(() => new Promise((res) => {
    creep.kill();
    const far = () => `${Math.hypot(window.innerWidth, window.innerHeight) / 2 + 120}px`;
    gsap.timeline({ onComplete: finish })
      .to(p, { v: 100, duration: 0.45, ease: 'power2.inOut', onUpdate: draw })
      .to('.loader__count, .loader__word', { opacity: 0, y: -12, duration: 0.35, ease: 'power2.in', stagger: 0.04 }, '+=0.08')
      .to('.loader__core', { scale: 0.82, opacity: 0, duration: 0.45, ease: 'power3.in' }, '<')
      .fromTo(el, { '--r': '-90px' }, { '--r': far, duration: 1.15, ease: 'expo.inOut' }, '-=0.1')
      .call(res, null, '-=0.75');
  }));
}
const loaded = runLoader();

/* ---------- Nav: hide on the way down, return on the way up ---------- */
const nav = $('[data-nav]');
let lastY = 0;
ScrollTrigger.create({
  start: 0, end: 'max',
  onUpdate: (self) => {
    const y = self.scroll();
    const down = y > lastY && y > 200;
    const open = $('.nav__drop-btn[aria-expanded="true"], .nav__burger[aria-expanded="true"]');
    nav.classList.toggle('is-hidden', down && !open);
    lastY = y;
  },
});

/* ---------- Menus ---------- */
const dropBtn = $('.nav__drop-btn');
const mega = $('#services-menu');
const burger = $('.nav__burger');
const mobileMenu = $('#mobile-menu');
function setMega(open) {
  dropBtn.setAttribute('aria-expanded', String(open));
  if (open) {
    mega.hidden = false;
    mega.dataset.state = 'closed';
    requestAnimationFrame(() => requestAnimationFrame(() => { mega.dataset.state = 'open'; }));
  } else if (!mega.hidden) {
    mega.dataset.state = 'closed';
    const done = () => { if (dropBtn.getAttribute('aria-expanded') === 'false') mega.hidden = true; };
    reduced ? done() : setTimeout(done, 230);
  }
}
function setMobile(open) {
  burger.setAttribute('aria-expanded', String(open));
  burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  mobileMenu.hidden = !open;
}
function closeMenus() { setMega(false); setMobile(false); }
dropBtn.addEventListener('click', () => setMega(dropBtn.getAttribute('aria-expanded') !== 'true'));
burger.addEventListener('click', () => setMobile(burger.getAttribute('aria-expanded') !== 'true'));
$$('#mobile-menu a').forEach((a) => a.addEventListener('click', () => setMobile(false)));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (dropBtn.getAttribute('aria-expanded') === 'true') { setMega(false); dropBtn.focus(); }
  if (burger.getAttribute('aria-expanded') === 'true') { setMobile(false); burger.focus(); }
});
document.addEventListener('click', (e) => { if (!e.target.closest('.nav__drop')) setMega(false); });

/* ---------- Hero headline: word by word ---------- */
const title = $('[data-split]');
if (title) {
  /* split on ordinary spaces only: a non-breaking space keeps "и бюджет" together */
  const words = title.textContent.trim().split(/[ \t\n\r]+/);
  title.setAttribute('aria-label', title.textContent.trim());
  title.replaceChildren(...words.flatMap((w, i) => {
    const s = document.createElement('span');
    s.className = 'w'; s.setAttribute('aria-hidden', 'true'); s.textContent = w;
    return i ? [document.createTextNode(' '), s] : [s];
  }));
  if (!reduced) loaded.then(() => {
    gsap.to($$('.w', title), { opacity: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.06, delay: 0.15, onComplete: () => title.classList.add('is-in') });
    gsap.from('.hero__lead, .hero__actions, .hero__facts', { opacity: 0, y: 14, duration: 0.8, ease: 'expo.out', stagger: 0.08, delay: 0.45, clearProps: 'all' });
  });
  else {
    title.classList.add('is-in');
  }
}

/* ---------- The stage: glass implant in light ---------- */
const stageEl = $('[data-stage]');
const canvas = $('[data-implant]');
function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
if (canvas && webglOK()) {
  import('./stage.js').then(({ mountStage }) => {
    const stage = mountStage(canvas, { reduced });
    requestAnimationFrame(() => requestAnimationFrame(stageReadyResolve));
    if (!reduced) {
      loaded.then(() => gsap.to(stage.state, { intro: 1, duration: 1.6, ease: 'expo.out', delay: 0.1 }));
      buildStory(stage);
    }
  }).catch(stageReadyResolve);
} else stageReadyResolve();

function buildStory(stage) {
  stageEl.classList.add('is-live');
  const steps = $$('.story__step');
  const hero = $('[data-hero]');
  const bar = $('[data-progress]');
  const show = (el) => ({ autoAlpha: 1, y: 0, duration: 0.5, ease: 'power3.out', onStart: () => el.classList.add('is-on'), onReverseComplete: () => el.classList.remove('is-on') });
  const hide = (el) => ({ autoAlpha: 0, y: -24, duration: 0.4, ease: 'power2.in', onComplete: () => el.classList.remove('is-on'), onReverseComplete: () => el.classList.add('is-on') });
  /* centre the card through GSAP: a CSS translate gets folded into the first tween and lost */
  gsap.set(steps, { autoAlpha: 0, y: 24, yPercent: window.matchMedia('(max-width: 62rem)').matches ? 0 : -50 });

  const s = stage.state;
  const tl = gsap.timeline({
    defaults: { ease: 'power2.inOut' },
    scrollTrigger: {
      trigger: stageEl, refreshPriority: 10, start: 'top top', end: 'bottom bottom', scrub: 0.8,
      onUpdate: (st) => { if (bar) bar.style.transform = `scaleX(${st.progress})`; },
    },
  });
  tl.to(hero, { autoAlpha: 0, y: -40, duration: 0.6, ease: 'power2.in' }, 0.2)
    .to(s, { center: 1, duration: 0.8 }, 0.2)
    .to(steps[0], show(steps[0]), 0.75)
    .to(s, { explode: 1, duration: 1.2 }, 1.2)
    .to(steps[0], hide(steps[0]), 1.6)
    .to(s, { crownLift: 1, duration: 1.0 }, 1.6)
    .to(steps[1], show(steps[1]), 1.7)
    .to(steps[1], hide(steps[1]), 2.9)
    .to(s, { abutLift: 1, duration: 0.9 }, 2.9)
    .to(steps[2], show(steps[2]), 3.0)
    .to(steps[2], hide(steps[2]), 4.1)
    .to(s, { fixDrop: 1, fixSpin: 1, duration: 1.1 }, 4.1)
    .to(steps[3], show(steps[3]), 4.2)
    .to(s, { crownLift: 0, abutLift: 0, fixDrop: 0, fixSpin: 2, explode: 0, duration: 1.2 }, 5.4)
    .to({}, { duration: 0.6 });
  /* the stage just grew to its scroll length: re-measure every trigger below it */
  ScrollTrigger.sort();
  ScrollTrigger.refresh();
}

/* ---------- Promotions: a deck that fans out, cards you can pull ---------- */
const mm = gsap.matchMedia();
const promo = $('.promo');
const deck = $('[data-deck]');
const cards = $$('[data-card]', deck);

mm.add({ wide: '(min-width: 62rem)', motion: '(prefers-reduced-motion: no-preference)' }, (ctx) => {
  const { wide, motion } = ctx.conditions;
  if (!wide) return;
  promo.classList.add('is-fan');
  const n = cards.length;
  const cardW = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--card-w')) || 300;
  const fanPos = () => {
    const w = deck.clientWidth - 64;
    const spacing = Math.min(cardW * 0.94, (w - cardW) / (n - 1));
    return cards.map((_, i) => {
      const o = i - (n - 1) / 2;
      return { x: o * spacing, y: Math.abs(o) ** 2 * 14, rotation: o * 4.5 };
    });
  };
  let pos = fanPos();
  cards.forEach((c, i) => gsap.set(c, { zIndex: i + 1 }));
  const stacked = cards.map((_, i) => ({ x: (i - (n - 1) / 2) * 3, y: i * -4, rotation: (i % 2 ? 1 : -1) * (2 + i) }));

  if (motion) {
    cards.forEach((c, i) => gsap.set(c, stacked[i]));
    const fan = gsap.timeline({ scrollTrigger: { trigger: promo, start: 'top 75%', end: 'top 10%', scrub: 0.9 } });
    cards.forEach((c, i) => fan.to(c, { x: () => pos[i].x, y: () => pos[i].y, rotation: () => pos[i].rotation, ease: 'power3.out', duration: 1 }, i * 0.04));
  } else {
    cards.forEach((c, i) => gsap.set(c, pos[i]));
  }

  /* lift the card under the pointer so its text reads whole */
  const lift = [];
  if (finePointer) cards.forEach((c, i) => {
    const enter = () => { c.classList.add('is-lift'); c.style.zIndex = 50; };
    const leave = () => { c.classList.remove('is-lift'); if (!c.classList.contains('is-drag')) c.style.zIndex = i + 1; };
    c.addEventListener('pointerenter', enter); c.addEventListener('pointerleave', leave);
    lift.push(() => { c.removeEventListener('pointerenter', enter); c.removeEventListener('pointerleave', leave); });
  });

  const onResize = () => { pos = fanPos(); ScrollTrigger.refresh(); };
  window.addEventListener('resize', onResize);

  /* pulling cards is a mouse gesture: on touch screens the deck must not swallow page scroll */
  const drags = !finePointer ? [] : Draggable.create(cards, {
    type: 'x,y', minimumMovement: 6, zIndexBoost: true,
    onPress() { this.target.classList.add('is-drag'); gsap.to(this.target, { scale: 1.03, rotation: 0, duration: 0.2, ease: 'power3.out' }); },
    onRelease() {
      const i = cards.indexOf(this.target);
      this.target.classList.remove('is-drag');
      gsap.to(this.target, { x: pos[i].x, y: pos[i].y, rotation: pos[i].rotation, scale: 1, duration: motion ? 0.9 : 0.01, ease: 'elastic.out(1, 0.7)' });
    },
  });

  return () => {
    window.removeEventListener('resize', onResize);
    drags.forEach((d) => d.kill());
    lift.forEach((off) => off());
    promo.classList.remove('is-fan');
    gsap.set(cards, { clearProps: 'all' });
  };
});

/* ---------- Prices: odometer prices, a strike that draws, tilt with glare ---------- */
const fmt = new Intl.NumberFormat('ru-RU');
function buildOdometer(el) {
  const text = el.textContent.trim();
  el.setAttribute('aria-label', text);
  const wrap = document.createElement('span');
  wrap.className = 'odo';
  wrap.setAttribute('aria-hidden', 'true');
  const strips = [];
  for (const ch of text) {
    if (/\d/.test(ch)) {
      const col = document.createElement('span');
      col.className = 'odo__col';
      const strip = document.createElement('span');
      strip.className = 'odo__strip';
      for (let k = 0; k < 20; k++) { const d = document.createElement('span'); d.textContent = String(k % 10); strip.appendChild(d); }
      col.appendChild(strip);
      wrap.appendChild(col);
      strips.push({ strip, digit: Number(ch) });
    } else {
      const s = document.createElement('span');
      s.textContent = ch === ' ' ? ' ' : ch;
      wrap.appendChild(s);
    }
  }
  el.replaceChildren(wrap);
  /* rest on 0, roll one full turn plus the digit, left digits settle last */
  strips.forEach(({ strip }) => gsap.set(strip, { yPercent: 0 }));
  return () => strips.forEach(({ strip, digit }, i) => gsap.to(strip, {
    yPercent: -((10 + digit) / 20) * 100, duration: 1.4 + (strips.length - i) * 0.12, ease: 'expo.out', delay: 0.05 * i,
  }));
}
const tickets = $$('.ticket');
const rolls = tickets.map((t) => { const o = $('[data-odo]', t); return reduced || !o ? () => {} : buildOdometer(o); });
const arrive = (i) => { const t = tickets[i]; if (!t || t.classList.contains('is-in')) return; t.classList.add('is-in'); rolls[i](); };
if (reduced) tickets.forEach((t) => t.classList.add('is-in'));
else {
  /* desktop: the tickets are a deck; scrolling deals the next one over the last */
  mm.add('(min-width: 62rem)', () => {
    const section = $('.prices');
    section.classList.add('is-stacked');
    ScrollTrigger.create({ trigger: section, start: 'top 70%', once: true, onEnter: () => arrive(0) });
    gsap.set(tickets.slice(1), { yPercent: 120, rotationX: -28, opacity: 0 });
    const tl = gsap.timeline({
      defaults: { ease: 'none', duration: 1 },
      scrollTrigger: { trigger: section, pin: true, start: 'center center', end: () => '+=' + window.innerHeight * 1.5, scrub: 0.8, invalidateOnRefresh: true, refreshPriority: 5 },
    });
    tickets.slice(1).forEach((t, k) => {
      const at = k;
      tl.to(tickets.slice(0, k + 1), { scale: (n) => 0.92 - (k - n) * 0.04, yPercent: (n) => -7 - (k - n) * 5, '--dim': 1 }, at)
        .to(t, { yPercent: 0, rotationX: 0, ease: 'power2.out' }, at)
        .to(t, { opacity: 1, duration: 0.25 }, at)
        .call(() => arrive(k + 1), null, at + 0.6);
    });
    tl.to({}, { duration: 0.35 });
    return () => { section.classList.remove('is-stacked'); gsap.set(tickets, { clearProps: 'transform,opacity,--dim' }); };
  });
  /* narrow: each ticket rises in on its own */
  mm.add('(max-width: 61.99rem)', () => {
    tickets.forEach((t, i) => {
      gsap.from(t, { opacity: 0, y: 40, rotateX: -8, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: t, start: 'top 88%', once: true } });
      ScrollTrigger.create({ trigger: t, start: 'top 80%', once: true, onEnter: () => arrive(i) });
    });
  });
}
if (finePointer && !reduced) {
  $$('[data-tilt]').forEach((card) => {
    const rx = gsap.quickTo(card, 'rotationX', { duration: 0.5, ease: 'power3.out' });
    const ry = gsap.quickTo(card, 'rotationY', { duration: 0.5, ease: 'power3.out' });
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      ry((px - 0.5) * 6); rx((0.5 - py) * 6);
      card.style.setProperty('--gx', `${px * 100}%`);
      card.style.setProperty('--gy', `${py * 100}%`);
      card.style.setProperty('--gs', `${100 - px * 100}%`);
    });
    card.addEventListener('pointerleave', () => { rx(0); ry(0); });
  });
}
const pricePhoto = $('.prices__photo img');
if (pricePhoto && !reduced) {
  gsap.fromTo(pricePhoto, { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: '.prices', start: 'top bottom', end: 'bottom top', scrub: true } });
}

/* ---------- Bento: tiles open, photos drift, the ring draws, figures count ---------- */
$$('[data-count]').forEach((el) => {
  const target = Number(el.dataset.count);
  if (reduced) return;
  const o = { v: 0 };
  el.textContent = '0';
  ScrollTrigger.create({
    trigger: el, start: 'top 88%', once: true,
    onEnter: () => gsap.to(o, { v: target, duration: 2, ease: 'expo.out', delay: 0.3, onUpdate: () => { el.textContent = fmt.format(Math.round(o.v)); } }),
  });
});
const bento = $('[data-bento]');
const tiles = $$('[data-tile]');
if (bento && !reduced) {
  /* the mosaic: tiles start flung apart and tumbled, scroll pulls them into the grid */
  const spin = [-14, 11, -9, 13, -6, 10];
  mm.add({ wide: '(min-width: 62rem)', narrow: '(max-width: 61.99rem)' }, (ctx) => {
    if (ctx.conditions.wide) {
      const off = (t, axis) => axis === 'x'
        ? (t.offsetLeft + t.offsetWidth / 2 - bento.offsetWidth / 2) * 1.35
        : (t.offsetTop + t.offsetHeight / 2 - bento.offsetHeight / 2) * 1.1 + 280;
      const tl = gsap.timeline({ scrollTrigger: { trigger: bento, start: 'top bottom', end: 'top 12%', scrub: 1.2, invalidateOnRefresh: true } });
      tiles.forEach((t, i) => tl.from(t, {
        x: () => off(t, 'x'), y: () => off(t, 'y'), rotation: spin[i % spin.length] * 1.4, rotationX: 30, rotationY: () => (off(t, 'x') > 0 ? -28 : 28), scale: 0.55, opacity: 0,
        ease: 'power1.out', duration: 1,
      }, i * 0.07));
    } else {
      tiles.forEach((t, i) => gsap.from(t, {
        xPercent: i % 2 ? 24 : -24, rotation: i % 2 ? 6 : -6, scale: 0.9, opacity: 0, ease: 'power2.out',
        scrollTrigger: { trigger: t, start: 'top 100%', end: 'top 60%', scrub: 1 },
      }));
    }
  });
  tiles.forEach((tile) => {
    const img = $('.tile__img', tile);
    if (img) gsap.fromTo(img, { scale: 1.18, yPercent: -4 }, { scale: 1.04, yPercent: 4, ease: 'none', scrollTrigger: { trigger: tile, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
}
const ring = $('[data-ring]');
if (ring && !reduced) {
  const v = { p: 0 };
  ScrollTrigger.create({
    trigger: ring, start: 'top 85%', once: true,
    onEnter: () => gsap.to(v, { p: Number(ring.dataset.ring), duration: 2, delay: 0.3, ease: 'expo.out', onUpdate: () => { ring.style.strokeDasharray = `${v.p} 100`; } }),
  });
}

/* equipment chips: arrive in a wave, then one light passes along them once */
const gear = $$('.gear li');
if (gear.length && !reduced) {
  gsap.set(gear, { opacity: 0, y: 10 });
  ScrollTrigger.create({
    trigger: '.gear', start: 'top 90%', once: true,
    onEnter: () => {
      gsap.to(gear, { opacity: 1, y: 0, duration: 0.6, ease: 'expo.out', stagger: 0.06 });
      gear.forEach((li, i) => {
        gsap.delayedCall(0.6 + i * 0.16, () => li.classList.add('is-lit'));
        gsap.delayedCall(1.1 + i * 0.16, () => li.classList.remove('is-lit'));
      });
    },
  });
}

/* ---------- Doctors: the curved wall (rotation from distance to the centre) ---------- */
const docs = $$('[data-doc]');
const docIndex = $('[data-doc-index]');
function curveDoctors() {
  if ($('[data-doctors]').classList.contains('is-ribbon')) return;
  const mid = window.innerWidth / 2;
  let best = 0, bestD = Infinity;
  docs.forEach((d, i) => {
    const r = d.getBoundingClientRect();
    const c = r.left + r.width / 2;
    const n = gsap.utils.clamp(-1.4, 1.4, (c - mid) / (window.innerWidth * 0.55));
    if (Math.abs(n) < bestD) { bestD = Math.abs(n); best = i; }
    if (!reduced) d.style.transform = `translateZ(${-Math.abs(n) * 140}px) rotateY(${n * -24}deg) scale(${1 - Math.abs(n) * 0.06})`;
  });
  if (docIndex) docIndex.textContent = String(best + 1).padStart(2, '0');
}
const rail = $('[data-track]');
rail?.addEventListener('scroll', () => requestAnimationFrame(curveDoctors), { passive: true });
window.addEventListener('resize', curveDoctors);
requestAnimationFrame(curveDoctors);

/* ---------- Addresses: the map draws in, lanes and pins light each other ---------- */
const map = $('[data-map]');
if (map) {
  const lines = $$('.map__river, .map__ring:not(.map__ring--sad)', map);
  const pins = $$('.pin', map);
  const lanes = $$('[data-clinic]');
  const setActive = (id) => {
    lanes.forEach((l) => l.classList.toggle('is-active', l.dataset.clinic === id));
    pins.forEach((p) => p.classList.toggle('is-active', p.dataset.pin === id));
  };
  lanes.forEach((l) => {
    l.addEventListener('pointerenter', () => setActive(l.dataset.clinic));
    l.addEventListener('focusin', () => setActive(l.dataset.clinic));
  });
  pins.forEach((p) => p.addEventListener('click', () => {
    setActive(p.dataset.pin);
    const lane = lanes.find((l) => l.dataset.clinic === p.dataset.pin);
    const det = lane && $('details', lane);
    if (det) det.open = true;
  }));
  setActive('city');
  if (!reduced) {
    lines.forEach((ln) => {
      const len = ln.getTotalLength();
      gsap.set(ln, { strokeDasharray: len, strokeDashoffset: len });
    });
    gsap.set($$('.pin__dot, .pin text', map), { opacity: 0, scale: 0.4, transformOrigin: '50% 50%' });
    const tl = gsap.timeline({ scrollTrigger: { trigger: map, start: 'top 75%', once: true } });
    gsap.set('.map__ring--sad', { opacity: 0 });
    tl.to(lines, { strokeDashoffset: 0, duration: 1.8, ease: 'power2.inOut', stagger: 0.15 })
      .to('.map__ring--sad', { opacity: 1, duration: 0.8 }, '-=1.2')
      .to($$('.pin__dot', map), { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(2)', stagger: 0.12 }, '-=0.9')
      .to($$('.pin text', map), { opacity: 1, scale: 1, duration: 0.5, ease: 'power3.out', stagger: 0.12 }, '-=0.6');
    $$('.lane').forEach((el, i) => gsap.from(el, { opacity: 0, x: -24, duration: 0.8, ease: 'expo.out', delay: i * 0.07, scrollTrigger: { trigger: '.lanes', start: 'top 80%', once: true } }));
  }
}

/* ---------- Doctors: a ribbon in depth; scroll flies each doctor out of the distance to the front ---------- */
mm.add('(min-width: 62rem) and (prefers-reduced-motion: no-preference)', () => {
  const section = $('[data-doctors]');
  const track = $('[data-track]');
  const metas = docs.map((d) => $('.doc__meta', d));
  const n = docs.length;
  const st = { p: 0 };
  section.classList.add('is-ribbon');
  const clamp01 = gsap.utils.clamp(0, 1);
  const place = () => {
    const vw = window.innerWidth;
    docs.forEach((d, i) => {
      const k = i - st.p;
      const a = Math.abs(k);
      /* behind: up and to the right, deeper; passed: towards the camera and gone */
      const x = k * vw * 0.13, y = -k * 64, z = -k * 560;
      const op = k < 0 ? clamp01(1 + k / 0.9) : clamp01(1 - (k - 3.2));
      d.style.transform = `translate(-50%, -50%) translate3d(${x}px, ${y}px, ${z}px) rotateY(${-16 + Math.min(a, 1) * -6}deg)`;
      d.style.opacity = op.toFixed(3);
      d.style.pointerEvents = a < 0.5 ? 'auto' : 'none';
      if (metas[i]) metas[i].style.opacity = clamp01(1 - a * 1.6).toFixed(3);
    });
    if (docIndex) docIndex.textContent = String(Math.round(st.p) + 1).padStart(2, '0');
  };
  place();
  const tw = gsap.to(st, {
    p: n - 1, ease: 'none', onUpdate: place,
    scrollTrigger: { trigger: '.doctors__pin', pin: true, start: 'top top', end: () => '+=' + window.innerHeight * 0.7 * (n - 1), scrub: 0.9, invalidateOnRefresh: true },
  });
  /* keyboard: a focused doctor is brought to the front */
  const onFocus = (e) => {
    const li = e.target.closest('.doc');
    const s = tw.scrollTrigger;
    if (!li || !s) return;
    const y = s.start + (docs.indexOf(li) / (n - 1)) * (s.end - s.start);
    lenis ? lenis.scrollTo(y, { immediate: true }) : window.scrollTo(0, y);
  };
  track.addEventListener('focusin', onFocus);
  return () => {
    track.removeEventListener('focusin', onFocus);
    section.classList.remove('is-ribbon');
    docs.forEach((d, i) => { d.style.transform = ''; d.style.opacity = ''; d.style.pointerEvents = ''; if (metas[i]) metas[i].style.opacity = ''; });
    requestAnimationFrame(curveDoctors);
  };
});

/* ---------- Doctors: a ripple of light on hover (PixiJS, created on demand) ---------- */
if (finePointer && !reduced) {
  let pixiPromise = null;
  const loadPixi = () => (pixiPromise ||= import('./ripple.js'));
  $$('[data-ripple]').forEach((fig) => {
    let busy = false;
    fig.closest('a').addEventListener('pointerenter', async (e) => {
      if (busy) return;
      busy = true;
      try {
        const { ripple } = await loadPixi();
        const r = fig.getBoundingClientRect();
        await ripple(fig, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      } catch { /* the photo stays as it is */ }
      busy = false;
    });
  });
}

/* ---------- Booking band and footer wordmark: live light ---------- */
const bookCanvas = $('[data-caustics="book"]');
const markCanvas = $('[data-caustics="mark"]');
if (webglOK()) {
  import('./caustics.js').then(async ({ mountCaustics }) => {
    if (bookCanvas) mountCaustics(bookCanvas, { mode: 'full', reduced });
    if (markCanvas) {
      try { await document.fonts.load('300 100px Onest'); } catch { /* fallback face */ }
      mountCaustics(markCanvas, { mode: 'mask', text: 'SLclinic', reduced });
      markCanvas.parentElement.classList.add('is-live');
    }
  });
}

/* ---------- Form: posts nowhere (concept) ---------- */
$$('form[data-endpoint]').forEach((form) => {
  const help = $('.form__help', form);
  const phone = $('#f-phone', form);
  phone.addEventListener('input', () => {
    const d = phone.value.replace(/\D/g, '').replace(/^8/, '7').slice(0, 11);
    if (!d) { phone.value = ''; return; }
    const n = d.startsWith('7') ? d.slice(1) : d;
    let out = '+7';
    if (n.length) out += ' (' + n.slice(0, 3);
    if (n.length >= 3) out += ')';
    if (n.length > 3) out += ' ' + n.slice(3, 6);
    if (n.length > 6) out += '-' + n.slice(6, 8);
    if (n.length > 8) out += '-' + n.slice(8, 10);
    phone.value = out;
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fields = $$('input', form);
    let firstBad = null;
    fields.forEach((f) => {
      let ok = f.checkValidity();
      if (f === phone && f.value) ok = f.value.replace(/\D/g, '').length === 11;
      f.toggleAttribute('aria-invalid', !ok);
      if (!ok) { f.setAttribute('aria-describedby', help.id); firstBad ||= f; } else f.removeAttribute('aria-describedby');
    });
    help.classList.toggle('is-error', !!firstBad);
    if (firstBad) {
      help.textContent = firstBad === phone ? 'Проверьте номер: нужно 10 цифр после +7.' : firstBad.type === 'email' ? 'Email выглядит неполным, например name@mail.ru.' : 'Напишите, как к вам обращаться.';
      firstBad.focus();
      return;
    }
    if (!form.dataset.endpoint) {
      help.textContent = 'Это концепт сайта: заявка не отправлена. Позвоните +7 (495) 045-45-45.';
      return;
    }
  });
});

window.addEventListener('load', () => ScrollTrigger.refresh());
