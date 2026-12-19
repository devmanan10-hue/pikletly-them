/* Pikletly Luxe homepage motion engine (no dependencies).
   Smooth wheel scrolling, intro curtain, split-text and clip reveals, parallax, 3D tilt, magnetic buttons,
   pinned horizontal rail, scroll-scrubbed manifesto, velocity marquee, sticky set gallery, 3D word ring,
   counters, expanding activity panels and a custom cursor. Respects prefers-reduced-motion. */
(() => {
  const doc = document, root = doc.documentElement, body = doc.body;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const EDITOR = body.classList.contains('shopify-design-mode');
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const $$ = (s, c = doc) => Array.from(c.querySelectorAll(s));

  let vh = innerHeight, vw = innerWidth;
  const st = { parallax: [], scale: [], scrub: [], rails: [], marquees: [], sets: [], rings: [], ctas: [], hero: null, heroBody: null };

  /* ---------- header height + transparent-at-top ---------- */
  const header = doc.querySelector('.header');
  const setHead = () => {
    if (header) root.style.setProperty('--lx-head-h', header.offsetHeight + 'px');
    const hero = doc.querySelector('.lx-hero');
    if (hero) root.style.setProperty('--lx-ann-h', Math.max(0, Math.round(hero.getBoundingClientRect().top + scrollY)) + 'px');
  };

  /* ---------- intro curtain ---------- */
  const ready = () => body.classList.add('lx-ready');
  function curtain() {
    let seen = false;
    try { seen = sessionStorage.getItem('lxIntro') === '1'; sessionStorage.setItem('lxIntro', '1'); } catch (e) {}
    if (RM || EDITOR || seen || !body.classList.contains('template-index')) { requestAnimationFrame(ready); return; }
    const c = doc.createElement('div');
    c.className = 'lx-curtain';
    c.setAttribute('aria-hidden', 'true');
    const word = (doc.querySelector('meta[property="og:site_name"]') || {}).content || 'Pikletly';
    c.innerHTML = '<div class="lx-curtain-word">' + Array.from(word).map((ch, i) => `<span style="--i:${i}">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('') + '</div><div class="lx-curtain-bar"><i></i></div>';
    body.appendChild(c);
    setTimeout(() => { c.classList.add('is-gone'); setTimeout(ready, 200); setTimeout(() => c.remove(), 1300); }, 1150);
  }

  /* ---------- smooth wheel scrolling (desktop) ---------- */
  let target = scrollY, current = scrollY, smoothing = false;
  const maxScroll = () => root.scrollHeight - vh;
  if (FINE && !RM && !EDITOR) {
    root.classList.add('lx-smooth');
    addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.defaultPrevented) return;
      if (e.target.closest && e.target.closest('.drawer, .cart-drawer, [aria-modal="true"], [role="dialog"], select, textarea, .sheet, [data-lx-native]')) return;
      if (getComputedStyle(body).overflow === 'hidden' || getComputedStyle(root).overflow === 'hidden') return;
      for (let n = e.target; n && n !== body && n.nodeType === 1; n = n.parentElement) {
        const oy = getComputedStyle(n).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return;
      }
      e.preventDefault();
      let d = e.deltaY;
      if (e.deltaMode === 1) d *= 40; else if (e.deltaMode === 2) d *= vh;
      if (!smoothing) { current = target = scrollY; }
      target = clamp(target + d, 0, maxScroll());
      smoothing = true;
    }, { passive: false });
    addEventListener('scroll', () => { if (!smoothing) target = current = scrollY; }, { passive: true });
    ['keydown', 'pointerdown', 'touchstart'].forEach((ev) => addEventListener(ev, () => { smoothing = false; }, { passive: true }));
  }

  /* ---------- split words ---------- */
  function split(el) {
    if (el.dataset.lxSplitDone) return;
    el.dataset.lxSplitDone = '1';
    let n = 0;
    const walk = (node) => {
      Array.from(node.childNodes).forEach((ch) => {
        if (ch.nodeType === 3) {
          const parts = ch.textContent.split(/(\s+)/);
          const frag = doc.createDocumentFragment();
          parts.forEach((p) => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(doc.createTextNode(' ')); return; }
            const o = doc.createElement('span'); o.className = 'lx-sw';
            const i = doc.createElement('span'); i.style.setProperty('--wi', n++); i.textContent = p;
            o.appendChild(i); frag.appendChild(o);
          });
          node.replaceChild(frag, ch);
        } else if (ch.nodeType === 1) walk(ch);
      });
    };
    walk(el);
  }

  /* ---------- observers ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('is-in');
      if (en.target.hasAttribute('data-lx-count')) count(en.target);
      io.unobserve(en.target);
    });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.01 });

  function count(el) {
    const end = parseFloat(el.dataset.lxCount) || 0;
    if (RM) { el.textContent = end; return; }
    const t0 = performance.now(), dur = 1600;
    const step = (t) => {
      const p = clamp((t - t0) / dur, 0, 1), e = 1 - Math.pow(1 - p, 4);
      el.textContent = Math.round(end * e);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---------- 3D tilt + magnetic buttons ---------- */
  function tilt(el) {
    if (el.dataset.lxTiltOn || !FINE || RM) return;
    el.dataset.lxTiltOn = '1';
    const max = parseFloat(el.dataset.lxTilt) || 7;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      el.style.transform = `perspective(1100px) rotateX(${(0.5 - py) * max}deg) rotateY(${(px - 0.5) * max}deg) scale3d(1.012,1.012,1)`;
      el.style.setProperty('--gx', px * 100 + '%');
      el.style.setProperty('--gy', py * 100 + '%');
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  }
  function magnet(el) {
    if (el.dataset.lxMagOn || !FINE || RM) return;
    el.dataset.lxMagOn = '1';
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.28}px, ${(e.clientY - r.top - r.height / 2) * 0.4}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transition = 'transform .7s cubic-bezier(.16,1,.3,1), color .6s'; el.style.transform = ''; setTimeout(() => { el.style.transition = ''; }, 700); });
  }

  /* ---------- activities ---------- */
  function acts(row) {
    if (row.dataset.lxActsOn) return;
    row.dataset.lxActsOn = '1';
    const items = $$('[data-lx-act]', row);
    const open = (it) => items.forEach((x) => x.classList.toggle('is-open', x === it));
    items.forEach((it) => { it.addEventListener('pointerenter', () => open(it)); it.addEventListener('focus', () => open(it)); });
  }


  /* ---------- inner pages: auto reveals ---------- */
  const AUTO = '.hp-card, .tr-card, .tr-step, .ct-card, .ct-form-wrap, .hf-topic, .pol-doc, .pol-side, .result, .rp .sec-head, .story-media';
  function autoReveal() {
    if (RM) return;
    $$(AUTO).forEach((el, i) => {
      if (el.hasAttribute('data-lx-reveal') || el.closest('[data-lx-reveal]')) return;
      el.setAttribute('data-lx-reveal', '');
      el.style.setProperty('--d', ((i % 4) * 0.07) + 's');
    });
  }

  /* ---------- product page: sticky buy bar + hover zoom ---------- */
  function stickyBuy(bar) {
    if (bar.dataset.lxOn) return;
    bar.dataset.lxOn = '1';
    const sec = bar.closest('[data-product-section]') || doc;
    const main = sec.querySelector('[data-add-btn]');
    const btn = bar.querySelector('[data-lx-sticky-add]');
    const price = bar.querySelector('[data-lx-sticky-price]');
    const src = sec.querySelector('[data-price]');
    if (!main || !btn) { bar.hidden = true; return; }
    let busy = false;
    const sync = () => {
      if (busy) return;
      busy = true;
      if (src && price && price.textContent !== src.textContent) price.textContent = src.textContent;
      if (btn.disabled !== main.disabled) btn.disabled = main.disabled;
      const lbl = main.querySelector('[data-add-label]');
      const span = btn.querySelector('span');
      if (lbl && span && span.textContent !== lbl.textContent.trim()) span.textContent = lbl.textContent.trim();
      busy = false;
    };
    const mo = new MutationObserver(sync);
    [src, main].forEach((n) => n && mo.observe(n, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['disabled'] }));
    sync();
    btn.addEventListener('click', () => { main.click(); });
    const footer = doc.querySelector('.footer, footer');
    let mainOut = false, footIn = false;
    const upd = () => {
      const show = mainOut && !footIn;
      bar.classList.toggle('is-on', show);
      bar.setAttribute('aria-hidden', show ? 'false' : 'true');
      btn.tabIndex = show ? 0 : -1;
      body.classList.toggle('lx-has-sticky', show);
    };
    new IntersectionObserver(([e]) => { mainOut = !e.isIntersecting && e.boundingClientRect.top < 0; upd(); }).observe(main);
    if (footer) new IntersectionObserver(([e]) => { footIn = e.isIntersecting; upd(); }).observe(footer);
  }
  function zoom(media) {
    if (media.dataset.lxZoom || !FINE || RM) return;
    media.dataset.lxZoom = '1';
    media.classList.add('lx-zoomable');
    media.addEventListener('pointermove', (e) => {
      const r = media.getBoundingClientRect();
      media.style.setProperty('--zx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
      media.style.setProperty('--zy', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      media.classList.add('is-zoom');
    });
    media.addEventListener('pointerleave', () => media.classList.remove('is-zoom'));
  }

  /* ---------- page transitions ---------- */
  if (!RM && !EDITOR) {
    doc.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.dataset.noTransition !== undefined) return;
      if (a.closest('.drawer, [role="dialog"], [aria-modal="true"]')) return;
      const raw = a.getAttribute('href') || '';
      if (/^(mailto|tel|javascript|#)/.test(raw)) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      if (/\/(cart\/(add|change|clear)|account\/logout|checkout)/.test(url.pathname)) return;
      e.preventDefault();
      body.classList.add('lx-leaving');
      setTimeout(() => { location.href = url.href; }, 380);
      setTimeout(() => body.classList.remove('lx-leaving'), 2500);
    });
    addEventListener('pageshow', () => body.classList.remove('lx-leaving'));
  }

  /* ---------- init (also re-run when the theme editor reloads a section) ---------- */
  function init() {
    vh = innerHeight; vw = innerWidth;
    setHead();
    autoReveal();
    $$('[data-lx-split]').forEach((el) => { split(el); io.observe(el); });
    $$('[data-lx-sticky-buy]').forEach(stickyBuy);
    $$('.pdp2 .pdp-media').forEach(zoom);
    $$('[data-lx-reveal], [data-lx-clip], [data-lx-count]').forEach((el) => io.observe(el));
    $$('[data-lx-tilt]').forEach(tilt);
    $$('[data-lx-magnet]').forEach(magnet);
    $$('.lx-acts-row').forEach(acts);

    st.parallax = $$('[data-lx-parallax]').map((el) => ({ el, k: parseFloat(el.dataset.lxParallax) || 0 }));
    st.hero = doc.querySelector('[data-lx-scrollscale]');
    st.heroBody = doc.querySelector('.lx-hero-body');
    st.scrub = $$('[data-lx-scrub]').map((el) => ({ el, words: $$('.lx-w, .lx-chip', el) }));
    st.marquees = $$('[data-lx-velocity]').map((el) => ({ el, x: 0, base: (parseFloat(el.dataset.lxVelocity) || 4) * 0.25, dir: -1, set: el.firstElementChild }));
    st.sets = $$('[data-lx-sets]').map((el) => ({ el, items: $$('[data-lx-set]', el), pics: $$('[data-lx-set-pic]', el), num: el.querySelector('[data-lx-set-num]'), active: -1 }));
    st.rings = $$('[data-lx-ring]').map((el) => ({ el, a: 0 }));
    st.ctas = $$('[data-lx-cta-frame]');
    st.rails = $$('[data-lx-rail]').map((el) => ({ el, track: el.querySelector('[data-lx-rail-track]'), bar: el.querySelector('[data-lx-rail-bar]'), dist: 0, pad: 0 }));
    layoutRails();
  }

  function layoutRails() {
    st.rails.forEach((r) => {
      const pin = vw >= 1025 && !RM && FINE;
      r.el.classList.toggle('is-native', !pin);
      r.track.style.transform = '';
      if (!pin) { r.el.style.removeProperty('--rail-h'); r.dist = 0; return; }
      r.pad = parseFloat(getComputedStyle(r.el).paddingTop) || 0;
      r.dist = Math.max(0, r.track.scrollWidth - vw);
      r.el.style.setProperty('--rail-h', (r.pad + vh + r.dist) + 'px');
    });
  }

  /* ---------- pointer (hero 3D + cursor) ---------- */
  let mx = 0, my = 0, cmx = 0, cmy = 0, px = vw / 2, py = vh / 2, cx = px, cy = py;
  let cursor = null;
  if (FINE && !RM) {
    cursor = doc.createElement('div'); cursor.className = 'lx-cursor'; body.appendChild(cursor);
    addEventListener('pointermove', (e) => {
      px = e.clientX; py = e.clientY; mx = (px / vw) * 2 - 1; my = (py / vh) * 2 - 1;
      cursor.classList.add('is-on');
      cursor.classList.toggle('is-big', !!(e.target.closest && e.target.closest('a, button, [data-lx-tilt]')));
    }, { passive: true });
    doc.addEventListener('pointerleave', () => cursor.classList.remove('is-on'));
  }

  /* ---------- frame loop ---------- */
  let lastY = scrollY, vel = 0, t0 = performance.now();
  function frame(now) {
    const dt = Math.min(64, now - t0); t0 = now;
    if (smoothing) {
      current = lerp(current, target, 0.095);
      if (Math.abs(target - current) < 0.4) { current = target; smoothing = false; }
      scrollTo(0, current);
    }
    const y = scrollY;
    vel = lerp(vel, y - lastY, 0.2); lastY = y;
    body.classList.toggle('lx-top', y < 40);

    if (!RM) {
      cmx = lerp(cmx, mx, 0.06); cmy = lerp(cmy, my, 0.06);
      if (st.hero) {
        const p = clamp(y / vh, 0, 1.2);
        st.hero.style.transform = `translate3d(${cmx * -14}px, ${p * vh * 0.28 + cmy * -10}px, 0) scale(${1 + p * 0.1}) rotateY(${cmx * 2.2}deg) rotateX(${cmy * -1.6}deg)`;
        if (st.heroBody) { st.heroBody.style.opacity = clamp(1 - p * 1.4, 0, 1); st.heroBody.style.transform = `translate3d(0, ${p * -60}px, 0)`; }
      }
      st.parallax.forEach(({ el, k }) => {
        const r = el.parentElement.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) return;
        el.style.transform = `translate3d(0, ${(r.top + r.height / 2 - vh / 2) * k}px, 0)`;
      });
      st.marquees.forEach((m) => {
        if (Math.abs(vel) > 0.6) m.dir = vel > 0 ? -1 : 1;
        m.x += (m.base + Math.min(Math.abs(vel) * 0.35, 30)) * m.dir * (dt / 16.7);
        const w = m.set ? m.set.offsetWidth : 1000;
        if (m.x <= -w) m.x += w; if (m.x > 0) m.x -= w;
        m.el.style.transform = `translate3d(${m.x}px,0,0) skewX(${clamp(vel * -0.25, -8, 8)}deg)`;
      });
      st.rings.forEach((r) => {
        r.a += (0.12 + Math.min(Math.abs(vel) * 0.08, 3)) * (dt / 16.7);
        r.el.style.setProperty('--ry', r.a + 'deg');
      });
      st.ctas.forEach((f) => {
        const r = f.getBoundingClientRect();
        const p = clamp(1 - r.top / vh, 0, 1);
        f.style.setProperty('--ci', (8 * (1 - p)).toFixed(2) + '%');
        f.style.setProperty('--cr', (28 * (1 - p)).toFixed(1) + 'px');
      });
    }
    st.scrub.forEach(({ el, words }) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      const p = RM ? 1 : clamp((vh * 0.82 - r.top) / (r.height + vh * 0.25), 0, 1);
      const lit = Math.round(p * words.length);
      words.forEach((w, i) => w.classList.toggle('is-lit', i < lit));
    });
    st.rails.forEach((r) => {
      if (!r.dist) return;
      const b = r.el.getBoundingClientRect();
      const p = clamp(-(b.top + r.pad) / r.dist, 0, 1);
      r.track.style.transform = `translate3d(${-p * r.dist}px,0,0)`;
      if (r.bar) r.bar.style.setProperty('--p', p);
    });
    st.sets.forEach((s) => {
      let best = 0, bd = Infinity;
      s.items.forEach((it, i) => { const r = it.getBoundingClientRect(); const d = Math.abs(r.top + r.height / 2 - vh / 2); if (d < bd) { bd = d; best = i; } });
      if (best !== s.active) {
        s.active = best;
        s.items.forEach((it, i) => it.classList.toggle('is-on', i === best));
        s.pics.forEach((pic, i) => pic.classList.toggle('is-on', i <= best));
        if (s.num) s.num.textContent = String(best + 1).padStart(2, '0');
      }
    });
    if (cursor) { cx = lerp(cx, px, 0.22); cy = lerp(cy, py, 0.22); cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`; }
    requestAnimationFrame(frame);
  }

  addEventListener('resize', () => { vh = innerHeight; vw = innerWidth; setHead(); layoutRails(); });
  addEventListener('load', () => { setHead(); layoutRails(); });
  doc.addEventListener('shopify:section:load', init);
  doc.addEventListener('shopify:section:unload', () => setTimeout(init, 50));

  init();
  curtain();
  requestAnimationFrame(frame);
})();
