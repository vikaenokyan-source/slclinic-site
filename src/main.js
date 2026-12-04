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
  const words = title.textContent.trim().split(/\s+/);
  title.setAttribute('aria-label', title.textContent.trim());
  title.replaceChildren(...words.flatMap((w, i) => {
    const s = document.createElement('span');
    s.className = 'w'; s.setAttribute('aria-hidden', 'true'); s.textContent = w;
    return i ? [document.createTextNode(' '), s] : [s];
  }));
  if (!reduced) {
    gsap.to($$('.w', title), { opacity: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.06, delay: 0.15, onComplete: () => title.classList.add('is-in') });
    gsap.from('.hero__lead, .hero__actions, .hero__facts', { opacity: 0, y: 14, duration: 0.8, ease: 'expo.out', stagger: 0.08, delay: 0.45, clearProps: 'all' });
  } else {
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
    if (!reduced) {
      gsap.to(stage.state, { intro: 1, duration: 1.6, ease: 'expo.out', delay: 0.1 });
      buildStory(stage);
    }
  });
}

function buildStory(stage) {
  stageEl.classList.add('is-live');
  const steps = $$('.story__step');
  const hero = $('[data-hero]');
  const bar = $('[data-progress]');
  const show = (el) => ({ autoAlpha: 1, y: 0, duration: 0.5, ease: 'power3.out', onStart: () => el.classList.add('is-on'), onReverseComplete: () => el.classList.remove('is-on') });
  const hide = (el) => ({ autoAlpha: 0, y: -24, duration: 0.4, ease: 'power2.in', onComplete: () => el.classList.remove('is-on'), onReverseComplete: () => el.classList.add('is-on') });
  gsap.set(steps, { autoAlpha: 0, y: 24 });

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

/* ---------- Bento: figures count up, one band of light crosses ---------- */
const fmt = new Intl.NumberFormat('ru-RU');
$$('[data-count]').forEach((el) => {
  const target = Number(el.dataset.count);
  if (reduced) return;
  const o = { v: 0 };
  el.textContent = '0';
  ScrollTrigger.create({
    trigger: el, start: 'top 85%', once: true,
    onEnter: () => gsap.to(o, { v: target, duration: 1.8, ease: 'expo.out', onUpdate: () => { el.textContent = fmt.format(Math.round(o.v)); } }),
  });
});
const sweep = $('.bento__sweep');
if (sweep && !reduced) {
  ScrollTrigger.create({
    trigger: '[data-bento]', start: 'top 60%', once: true,
    onEnter: () => gsap.fromTo(sweep, { xPercent: -120, opacity: 1 }, { xPercent: 560, duration: 2.2, ease: 'power2.inOut', onComplete: () => gsap.set(sweep, { opacity: 0 }) }),
  });
}
$$('.tile, .price, .lane').forEach((el, i) => {
  if (reduced) return;
  gsap.from(el, { opacity: 0, y: 24, duration: 0.8, ease: 'expo.out', delay: (i % 4) * 0.06, scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
});

/* ---------- Doctors: pinned horizontal run ---------- */
mm.add('(min-width: 62rem) and (prefers-reduced-motion: no-preference)', () => {
  const section = $('[data-doctors]');
  const track = $('[data-track]');
  section.classList.add('is-pinned');
  const dist = () => Math.max(0, track.scrollWidth - window.innerWidth + 64);
  const tw = gsap.to(track, {
    x: () => -dist(), ease: 'none',
    scrollTrigger: { trigger: '.doctors__pin', pin: true, start: 'top top', end: () => '+=' + dist(), scrub: 0.6, invalidateOnRefresh: true },
  });
  /* keyboard: bring a focused doctor into view by scrolling the page to the matching point of the run */
  const onFocus = (e) => {
    const li = e.target.closest('.doc');
    const st = tw.scrollTrigger;
    if (!li || !st) return;
    const want = Math.min(dist(), Math.max(0, li.offsetLeft - 64));
    const y = st.start + (dist() ? want / dist() : 0) * (st.end - st.start);
    lenis ? lenis.scrollTo(y, { immediate: true }) : window.scrollTo(0, y);
  };
  track.addEventListener('focusin', onFocus);
  return () => { track.removeEventListener('focusin', onFocus); tw.scrollTrigger?.kill(); tw.kill(); section.classList.remove('is-pinned'); gsap.set(track, { clearProps: 'all' }); };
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
