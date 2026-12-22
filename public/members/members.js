// Small helpers shared by every members page.
// SP.store keeps game scores and preferences in this browser only (no account needed).
window.SP = (() => {
  const toastEl = () => document.getElementById('toast');
  let timer;
  return {
    toast(msg) {
      const t = toastEl(); if (!t) return;
      t.textContent = msg; t.classList.add('show');
      clearTimeout(timer); timer = setTimeout(() => t.classList.remove('show'), 2400);
    },
    get(key, fallback = null) {
      try { const v = localStorage.getItem('sp_' + key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
    },
    set(key, value) { try { localStorage.setItem('sp_' + key, JSON.stringify(value)); } catch {} },
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    safeUrl: u => /^(https:\/\/|\/)/.test(u || '') ? u : '',
    left(ms) {
      const s = Math.max(0, Math.floor(ms / 1000));
      const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
      const p = n => String(n).padStart(2, '0');
      return `${d}d ${p(h)}h ${p(m)}m ${p(x)}s`;
    },
  };
})();
// Remember the first day this browser came aboard, for the member pass.
if (!SP.get('since')) SP.set('since', Date.now());

// ---------- Motion (pass 2): slow, cinematic, driven by scroll ----------
document.addEventListener('DOMContentLoaded', () => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bar = document.querySelector('.bar');

  // Bar sits clear over a hero, then turns solid once you scroll past it.
  const onHero = document.body.classList.contains('has-hero');
  const setBar = () => bar && bar.classList.toggle('solid', !onHero || scrollY > 40);
  setBar(); addEventListener('scroll', setBar, { passive: true });

  // Big titles: letters rise one after another.
  document.querySelectorAll('[data-split]').forEach(el => {
    const words = el.textContent.trim().split(/\s+/);
    let i = 0;
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = words.map(w => `<span class="w" aria-hidden="true">${[...w].map(ch => `<span class="ch" style="--d:${(i++) * 38}ms">${ch}</span>`).join('')}</span>`).join(' ');
    requestAnimationFrame(() => el.classList.add('in'));
  });

  if (still) { SP.reveal = root => (root || document).querySelectorAll('[data-reveal]').forEach(el => el.classList.add('in')); SP.reveal(); return; }

  // Reveal on scroll, once.
  // Clipped photos have no visible area yet, so their parent is watched instead.
  const owner = new Map();
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { (owner.get(e.target) || [e.target]).forEach(x => x.classList.add('in')); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: .1 });
  SP.reveal = root => (root || document).querySelectorAll('[data-reveal]:not(.in)').forEach(el => {
    el.style.setProperty('--rd', `${(+el.dataset.reveal || 0) * 90}ms`);
    const t = el.classList.contains('duo') ? el.parentElement : el;
    owner.set(t, [...(owner.get(t) || []), el]); io.observe(t);
  });
  SP.reveal();

  // Parallax and scroll-linked scenes.
  const par = [...document.querySelectorAll('[data-parallax]')];
  const words = [...document.querySelectorAll('[data-words]')].map(el => {
    el.innerHTML = el.textContent.trim().split(/\s+/).map(w => `<span>${w}</span>`).join(' ');
    return el;
  });
  const fades = [...document.querySelectorAll('[data-scrollfade]')];
  let ticking = false;
  function frame() {
    ticking = false;
    const vh = innerHeight;
    par.forEach(el => { const r = el.getBoundingClientRect(); const p = (r.top + r.height / 2 - vh / 2) / vh; el.style.transform = `translate3d(0, ${(p * (+el.dataset.parallax || 60)).toFixed(1)}px, 0) scale(1.12)`; });
    fades.forEach(el => { const p = Math.min(1, Math.max(0, scrollY / (vh * .7))); el.style.opacity = 1 - p * .9; el.style.transform = `translate3d(0, ${p * -60}px, 0) scale(${1 - p * .06})`; });
    words.forEach(el => {
      const r = el.getBoundingClientRect(), spans = el.children;
      const p = Math.min(1, Math.max(0, (vh * .85 - r.top) / (r.height + vh * .45)));
      const lit = Math.round(p * spans.length);
      for (let i = 0; i < spans.length; i++) spans[i].classList.toggle('lit', i < lit);
    });
  }
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); frame();
});

// Signature footer: size the house name so it spans exactly the page width.
(() => {
  const fit = () => document.querySelectorAll('.signature').forEach(s => {
    const span = s.firstElementChild; if (!span) return;
    span.style.fontSize = '100px';
    const w = s.clientWidth - parseFloat(getComputedStyle(s).paddingLeft) * 2;
    span.style.fontSize = (100 * w / span.scrollWidth).toFixed(2) + 'px';
  });
  addEventListener('load', fit); addEventListener('resize', fit);
  if (document.fonts) document.fonts.ready.then(fit);
})();
