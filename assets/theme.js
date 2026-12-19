/* Pikletly theme: interactions ported from pikletly-homepage-v12.html and wired to native Shopify APIs. */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const T = window.theme || { routes: {}, strings: {} };
  const R = T.routes;
  const S = T.strings;
  const fmt = (str, vars) => String(str || '').replace(/{{\s*(\w+)\s*}}/g, (_, k) => (vars[k] ?? ''));
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Portals: drawers & overlays rendered by the header section live directly in <body> ---------- */
  function portals(scope = document) {
    $$('[data-portal]', scope).forEach((el) => {
      if (el.parentElement === document.body) return;
      el.dataset.portalOwner = el.closest('.shopify-section')?.id || '';
      if (el.id) $$('#' + CSS.escape(el.id)).forEach((old) => { if (old !== el && old.parentElement === document.body) old.remove(); });
      document.body.appendChild(el);
    });
  }

  /* ---------- Country flags (emoji from ISO code) ---------- */
  const flag = (iso) => (iso && iso.length === 2 ? String.fromCodePoint(...[...iso.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : '');
  function flags(scope = document) {
    $$('[data-flag-iso]', scope).forEach((el) => {
      if (el.dataset.flagDone) return;
      el.dataset.flagDone = 1;
      const f = flag(el.dataset.flagIso);
      if (el.tagName === 'OPTION') el.textContent = f + ' ' + el.textContent;
      else el.textContent = f;
    });
  }

  /* ---------- Toast ---------- */
  function toast(t) {
    const el = $('[data-toast]');
    if (!el) return;
    el.textContent = t;
    el.classList.add('on');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('on'), 2200);
  }

  /* ---------- Drawers, sheet, search, scrim (focus management from the design) ---------- */
  let lastFocus = null;
  const scrim = () => $('[data-scrim]');
  function openDrawer(id) {
    const d = document.getElementById(id);
    if (!d) return;
    closeAll(true);
    lastFocus = document.activeElement;
    d.classList.add('open');
    d.setAttribute('aria-hidden', 'false');
    scrim()?.classList.add('on');
    $$(`[data-open="${id}"]`).forEach((b) => b.setAttribute('aria-expanded', 'true'));
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('button,a,select', d)?.focus(), 50);
  }
  function closeAll(silent) {
    $$('.drawer.open').forEach((d) => { d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); });
    $$('[data-open]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    scrim()?.classList.remove('on');
    closeSheet(true);
    closeSearch(true);
    closeMarket();
    document.body.style.overflow = '';
    if (!silent) lastFocus?.focus?.();
  }

  /* ---------- Quick-view sheet for multi-variant products ---------- */
  let sheetData = null, sheetVariant = null;
  function openSheet(data) {
    const sheet = $('#sheet');
    if (!sheet) return;
    closeAll(true);
    lastFocus = document.activeElement;
    sheetData = data; sheetVariant = null;
    $('#sheetTitle').textContent = data.title;
    $('[data-sheet-price]', sheet).textContent = data.price;
    $('[data-sizes]', sheet).innerHTML = data.variants.map((v) => `<button type="button" aria-pressed="false" data-size="${v.id}"${v.available ? '' : ' disabled'}>${escapeHtml(v.title)}</button>`).join('');
    const g = $('[data-sizeguide]', sheet);
    if (data.guide) { g.href = data.guide; g.style.display = 'inline-flex'; } else g.style.display = 'none';
    const btn = $('[data-sheet-add]', sheet);
    btn.disabled = true; btn.textContent = S.selectSize;
    sheet.classList.add('open'); sheet.setAttribute('aria-hidden', 'false');
    scrim()?.classList.add('on');
    setTimeout(() => $('[data-size]:not([disabled])', sheet)?.focus(), 60);
  }
  function closeSheet(silent) {
    const sheet = $('#sheet');
    if (!sheet || !sheet.classList.contains('open')) return;
    sheet.classList.remove('open'); sheet.setAttribute('aria-hidden', 'true');
    if (!silent) { scrim()?.classList.remove('on'); lastFocus?.focus?.(); }
  }
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Cart (AJAX API + Section Rendering) ---------- */
  const drawerOn = () => T.cartType === 'drawer' && document.getElementById('cartDrawer');
  function renderCartSections(sections) {
    const html = sections && sections['cart-drawer'];
    if (!html) return;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const fresh = doc.querySelector('[data-cart-drawer]');
    const cur = $('[data-cart-drawer]');
    if (!fresh || !cur) return;
    $$('[data-cart-part]', fresh).forEach((part) => {
      const target = $(`[data-cart-part="${part.dataset.cartPart}"]`, cur);
      if (target) target.innerHTML = part.innerHTML;
    });
    updateCount(+fresh.dataset.cartCount || 0);
  }
  function updateCount(n) {
    $$('[data-count]').forEach((c) => { c.textContent = n; c.hidden = !n; });
  }
  async function cartFetch(url, body) {
    if (drawerOn()) { body.sections = 'cart-drawer'; body.sections_url = location.pathname; }
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok || data.status) throw new Error(data.description || data.message || S.error);
    return data;
  }
  async function addToCart(items, title, btn) {
    btn && btn.classList.add('cart-loading');
    try {
      const data = await cartFetch(R.cartAdd + '.js', { items });
      if (!drawerOn()) { location.href = R.cart; return; }
      renderCartSections(data.sections);
      toast(fmt(S.added, { title: title || (data.items && data.items[0] && data.items[0].product_title) || '' }));
      openDrawer('cartDrawer');
      return true;
    } catch (e) {
      toast(e.message || S.error);
      return false;
    } finally {
      btn && btn.classList.remove('cart-loading');
    }
  }
  async function changeLine(key, quantity) {
    const body = $('[data-cart-part="body"]');
    body && body.classList.add('cart-loading');
    try {
      const data = await cartFetch(R.cartChange + '.js', { id: key, quantity });
      renderCartSections(data.sections);
    } catch (e) { toast(e.message || S.error); }
    finally { body && body.classList.remove('cart-loading'); }
  }

  /* ---------- Global click delegation ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target;
    const o = t.closest('[data-open]');
    if (o) { e.preventDefault(); openDrawer(o.dataset.open); return; }
    if (t.closest('[data-close]') || t === scrim()) { closeAll(); return; }

    const qa = t.closest('[data-add-variant]');
    if (qa) { e.preventDefault(); const title = qa.closest('.pc')?.querySelector('.pc-name')?.textContent.trim(); addToCart([{ id: +qa.dataset.addVariant, quantity: 1 }], title, qa); return; }

    const qv = t.closest('[data-quick]');
    if (qv) {
      e.preventDefault();
      const json = qv.parentElement.querySelector('[data-quick-json]');
      if (json) try { openSheet(JSON.parse(json.textContent)); } catch (err) { /* malformed data */ }
      return;
    }

    const ql = t.closest('[data-qty-key]');
    if (ql) { e.preventDefault(); changeLine(ql.dataset.qtyKey, +ql.dataset.qty); return; }

    const step = t.closest('[data-qty] [data-step]');
    if (step) {
      const input = step.parentElement.querySelector('input');
      const min = input.min !== '' ? +input.min : 1;
      input.value = Math.max(min, (+input.value || 0) + +step.dataset.step);
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    if (!t.closest('[data-market-pop]') && !t.closest('[data-market-btn]')) closeMarket();
  });

  /* Sheet interactions */
  document.addEventListener('click', (e) => {
    const sheet = $('#sheet');
    if (!sheet || !sheet.contains(e.target)) return;
    const sz = e.target.closest('[data-size]');
    if (sz && sheetData) {
      $$('[data-size]', sheet).forEach((b) => b.setAttribute('aria-pressed', b === sz));
      sheetVariant = sheetData.variants.find((v) => String(v.id) === sz.dataset.size);
      const btn = $('[data-sheet-add]', sheet);
      btn.disabled = false;
      btn.textContent = fmt(S.addPrice, { price: sheetVariant.price });
    }
    if (e.target.closest('[data-close-sheet]')) closeSheet();
    if (e.target.closest('[data-sheet-add]') && sheetVariant) {
      const title = sheetData.title;
      closeSheet(true);
      addToCart([{ id: sheetVariant.id, quantity: 1 }], title);
    }
  });

  /* Keyboard: Escape + focus trap (from the design) */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeAll(); closeMega(); }
    const d = $('.drawer.open, .sheet.open, .search.open');
    if (e.key === 'Tab' && d) {
      const f = $$('a[href],button:not([disabled]),input:not([type=hidden]),select,summary', d).filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* Auto-submitting selects / inputs (localization, sort, cart page quantities) */
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-autosubmit]');
    if (!el || !el.form) return;
    if (el.form.requestSubmit) el.form.requestSubmit(); else el.form.submit();
  });

  /* ---------- Market (country/currency) popover ---------- */
  function closeMarket() {
    $$('[data-market-pop].open').forEach((p) => p.classList.remove('open'));
    $$('[data-market-btn]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-market-btn]');
    if (!b) return;
    const pop = b.parentElement.querySelector('[data-market-pop]');
    const open = !pop.classList.contains('open');
    closeMarket();
    if (open) { pop.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
  });

  /* ---------- Mega menus (one per top-level menu item with sub-links) ---------- */
  const header = () => $('[data-header]');
  const megaFor = (btn) => btn && document.getElementById(btn.getAttribute('aria-controls'));
  function openMega(m) {
    if (!m) return;
    $$('[data-mega].open').forEach((x) => { if (x !== m) x.classList.remove('open'); });
    m.classList.add('open');
    $$('[data-mega-btn]').forEach((b) => b.setAttribute('aria-expanded', String(megaFor(b) === m)));
  }
  function closeMega() {
    $$('[data-mega].open').forEach((x) => x.classList.remove('open'));
    $$('[data-mega-btn]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  }
  function activateCat(m, id) {
    $$('.mm-cat', m).forEach((x) => x.classList.toggle('is-active', x.dataset.cat === id));
    $$('.mm-panel', m).forEach((p) => p.classList.toggle('is-active', p.dataset.panel === id));
  }
  function initMega() {
    const h = header();
    const hover = matchMedia('(hover:hover)').matches;
    let t;
    $$('[data-mega-btn]').forEach((btn) => {
      const m = megaFor(btn);
      if (!m || btn.dataset.init) return;
      btn.dataset.init = 1;
      btn.addEventListener('click', () => (m.classList.contains('open') ? closeMega() : openMega(m)));
      if (hover) {
        [btn, m].forEach((el) => {
          el.addEventListener('mouseenter', () => { clearTimeout(t); if (!h || !h.classList.contains('hide')) openMega(m); });
          el.addEventListener('mouseleave', () => { t = setTimeout(closeMega, 160); });
        });
      }
      $$('.mm-cat', m).forEach((c) => { const act = () => activateCat(m, c.dataset.cat); c.addEventListener('mouseenter', act); c.addEventListener('focus', act); });
      m.addEventListener('click', (e) => { if (e.target.closest('a')) closeMega(); });
    });
    // close when the pointer moves to another top-level link
    $$('.nav > li > a.nav-link').forEach((a) => { if (!a.dataset.init) { a.dataset.init = 1; a.addEventListener('mouseenter', () => { clearTimeout(t); closeMega(); }); } });
  }

  /* ---------- Search overlay + predictive search ---------- */
  const search = () => $('[data-search]');
  function openSearch() {
    const s = search(); if (!s) return;
    closeAll(true);
    lastFocus = document.activeElement;
    s.classList.add('open');
    scrim()?.classList.add('on');
    setTimeout(() => $('[data-search-input]', s)?.focus(), 120);
  }
  function closeSearch(silent) {
    const s = search();
    if (!s || !s.classList.contains('open')) return;
    s.classList.remove('open');
    if (!silent) { scrim()?.classList.remove('on'); lastFocus?.focus?.(); }
  }
  let psCtrl = null, psTimer = null;
  async function runSearch(v) {
    const s = search(); if (!s) return;
    const res = $('[data-results]', s), q = $('[data-search-input]', s), live = $('[data-live]', s);
    v = v.trim();
    if (!v || !T.predictive) { res.innerHTML = ''; q.setAttribute('aria-expanded', 'false'); return; }
    psCtrl?.abort(); psCtrl = new AbortController();
    try {
      const url = `${R.predictive}?q=${encodeURIComponent(v)}&resources[type]=product,collection,page&resources[limit]=6&resources[options][prefix]=last&section_id=predictive-search`;
      const r = await fetch(url, { signal: psCtrl.signal });
      const html = await r.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const box = doc.querySelector('[data-ps-total]');
      res.innerHTML = box ? box.innerHTML : '';
      const n = box ? +box.dataset.psTotal : 0;
      q.setAttribute('aria-expanded', n > 0);
      if (live) live.textContent = fmt(S.results, { count: n });
    } catch (e) { if (e.name !== 'AbortError') res.innerHTML = ''; }
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-open-search]')) { e.preventDefault(); openSearch(); return; }
    if (e.target.closest('[data-close-search]')) { closeSearch(); return; }
    const chip = e.target.closest('[data-chips] .chip');
    if (chip) { const q = $('[data-search-input]'); q.value = chip.textContent.trim(); runSearch(q.value); q.focus(); }
  });
  document.addEventListener('input', (e) => {
    if (!e.target.matches('[data-search-input]')) return;
    clearTimeout(psTimer);
    psTimer = setTimeout(() => runSearch(e.target.value), 180);
  });

  /* ---------- Header hide on scroll ---------- */
  let lastY = 0;
  addEventListener('scroll', () => {
    const y = scrollY, h = header();
    if ($('[data-mega].open') && Math.abs(y - lastY) > 2) closeMega();
    if (h && T.hideHeader) h.classList.toggle('hide', y > lastY && y > 240);
    lastY = y;
  }, { passive: true });

  /* ---------- Reveal on scroll ---------- */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' }) : null;
  function reveals(scope = document) {
    $$('.reveal:not(.in)', scope).forEach((el) => (io ? io.observe(el) : el.classList.add('in')));
  }

  /* ---------- Newsletter client-side validation (design behaviour) ---------- */
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-news]');
    if (!f) return;
    const em = $('input[type=email]', f), msg = $('[data-news-msg]', f);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em.value)) {
      e.preventDefault();
      msg.classList.add('err'); msg.textContent = S.invalidEmail;
      em.setAttribute('aria-invalid', 'true'); em.focus();
    } else { em.removeAttribute('aria-invalid'); msg.classList.remove('err'); }
  });

  /* ---------- Footer accordions closed by default on mobile ---------- */
  function footerAccordions(scope = document) {
    // Footer columns stay open by default on every screen size.
  }

  /* ---------- Hero (fit headline, character sequence, ambience, parallax) ---------- */
  function initHero(h) {
    if (!h || h.dataset.init) return;
    h.dataset.init = 1;
    const f = $('.h3-fit', h), st = $('.h3-stage', h), t = $('.h3-title', h);
    if (!f || !st || !t) return;
    const text = f.textContent;
    f.setAttribute('aria-hidden', 'true');
    f.innerHTML = [...text].map((c, i) => `<span class="h3-ch" style="--i:${i}">${escapeHtml(c)}</span>`).join('');
    const sh = document.createElement('span'); sh.className = 'h3-fit h3-shine'; sh.setAttribute('aria-hidden', 'true'); sh.textContent = text; f.parentNode.appendChild(sh);
    const sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = text; f.parentNode.insertBefore(sr, f);
    const sd = +h.dataset.scaleD || 1.32, sm = +h.dataset.scaleM || 1.18;
    const fit = () => {
      t.style.fontSize = '100px'; t.style.transform = 'none';
      const w = st.clientWidth, fw = f.getBoundingClientRect().width;
      if (!fw) return;
      t.style.fontSize = (100 * w / fw) + 'px';
      t.style.transform = `scaleY(${innerWidth < 768 ? sm : sd})`;
      const hh = f.getBoundingClientRect().height;
      st.style.setProperty('--th', (hh / st.clientHeight * 100) + '%');
    };
    h._fit = fit;
    fit();
    const animate = h.dataset.animate !== 'false' && !reduceMotion && !document.body.classList.contains('shopify-design-mode');
    const run = () => {
      fit();
      const n = $$('.h3-ch', h).length;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        h.classList.add('go');
        const titleDone = animate ? (n - 1) * 45 + 700 : 0;
        setTimeout(() => { h.classList.add('s2'); setTimeout(() => h.classList.add('done'), animate ? 2200 : 0); }, titleDone);
      }));
    };
    if (!animate) { h.classList.add('go', 's2', 'done'); }
    const ready = document.fonts ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve();
    ready.then(run);
    if (matchMedia('(hover:hover) and (pointer:fine)').matches && !reduceMotion) {
      let tx = 0, ty = 0, cx = 0, cy = 0, raf = null;
      const step = () => {
        cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
        h.style.setProperty('--mx', cx.toFixed(4)); h.style.setProperty('--my', cy.toFixed(4));
        raf = Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001 ? requestAnimationFrame(step) : null;
      };
      h.addEventListener('pointermove', (e) => { const r = h.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width - 0.5; ty = (e.clientY - r.top) / r.height - 0.5; if (!raf) raf = requestAnimationFrame(step); });
      h.addEventListener('pointerleave', () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(step); });
    }
  }
  addEventListener('resize', () => $$('[data-hero]').forEach((h) => h._fit && h._fit()));

  /* ---------- Product page: variant picker + AJAX add to cart ---------- */
  function initProduct(sec) {
    if (!sec || sec.dataset.init) return;
    sec.dataset.init = 1;
    const picker = $('[data-variant-picker]', sec);
    const form = $('[data-product-form]', sec);
    const idInput = form && $('[data-variant-id]', form);
    const addBtn = form && $('[data-add-btn]', form);
    const addLabel = form && $('[data-add-label]', form);
    let variants = [];
    if (picker) try { variants = JSON.parse($('[data-variants]', picker).textContent); } catch (e) { variants = []; }

    const selected = () => $$('fieldset', picker).map((fs) => $('[aria-pressed="true"]', fs)?.dataset.value);
    function update() {
      const sel = selected();
      const v = variants.find((x) => x.options.every((o, i) => o === sel[i]));
      $$('[data-opt-current]', picker).forEach((el) => { el.textContent = sel[+el.dataset.optCurrent] || ''; });
      // mark values that have no available variant with the other current selections
      $$('[data-opt-index]', picker).forEach((b) => {
        const i = +b.dataset.optIndex;
        const test = sel.slice(); test[i] = b.dataset.value;
        const ok = variants.some((x) => x.available && x.options.every((o, k) => o === test[k]));
        b.classList.toggle('is-unavail', !ok);
        if (!b.classList.contains('vo-btn')) b.style.opacity = ok ? '' : '.45';
      });
      if (!v) {
        if (addBtn) { addBtn.disabled = true; addLabel.textContent = S.unavailable; }
        return;
      }
      if (idInput) idInput.value = v.id;
      const price = $('[data-price]', sec), cmp = $('[data-compare]', sec);
      if (price) price.textContent = v.price;
      if (cmp) { cmp.hidden = !v.compare; cmp.textContent = v.compare || ''; }
      if (addBtn) { addBtn.disabled = !v.available; addLabel.textContent = v.available ? S.addToBag : S.soldOut; }
      if (v.media) {
        const frame = $(`[data-media-id="${v.media}"]`, sec);
        $$('[data-media-id]', sec).forEach((f) => f.classList.toggle('is-active', f === frame));
        if (frame) {
          const list = frame.parentElement;
          if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: frame.offsetLeft - list.offsetLeft, behavior: 'smooth' });
        }
      }
      if (sec.dataset.url) history.replaceState(null, '', `${sec.dataset.url}?variant=${v.id}`);
    }
    picker && picker.addEventListener('click', (e) => {
      const b = e.target.closest('[data-opt-index]');
      if (!b) return;
      $$('button', b.parentElement).forEach((x) => x.setAttribute('aria-pressed', x === b));
      update();
    });
    if (picker) update();
    form && form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('[data-form-error]', form);
      if (err) err.textContent = '';
      const qty = Math.max(1, +($('input[name=quantity]', form)?.value || 1));
      const ok = await addToCart([{ id: +idInput.value, quantity: qty }], $('.pdp-title', sec)?.textContent.trim(), addBtn);
      if (!ok && err) err.textContent = S.error;
    });
  }

  /* ---------- Init / Theme editor support ---------- */
  function init(scope = document) {
    portals(scope);
    flags(document);
    initMega();
    $$('[data-hero]', scope).forEach(initHero);
    $$('[data-product-section]', scope).forEach(initProduct);
    reveals(scope);
    footerAccordions(scope);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => init()); else init();

  document.addEventListener('shopify:section:load', (e) => init(e.target));
  document.addEventListener('shopify:section:unload', (e) => {
    if (e.target.id) $$(`[data-portal-owner="${e.target.id}"]`).forEach((el) => el.remove());
  });
  document.addEventListener('shopify:block:select', (e) => {
    const el = e.target;
    if (el.classList.contains('mm-fcard')) openMega(el.closest('[data-mega]'));
  });
  document.addEventListener('shopify:block:deselect', () => closeMega());
})();

/* header-height var */
(() => {
  const set = () => {
    let h = 0;
    document.querySelectorAll('.shopify-section-group-header-group').forEach((el) => {
      if (getComputedStyle(el).position !== 'fixed') h += el.getBoundingClientRect().height;
    });
    document.documentElement.style.setProperty('--hh', Math.round(h) + 'px');
  };
  set();
  addEventListener('resize', set, { passive: true });
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(set);
    document.querySelectorAll('.shopify-section-group-header-group').forEach((el) => ro.observe(el));
  }
  document.addEventListener('shopify:section:load', set);
})();

/* Hero (phones): fit the model into the space below the hero text so it never covers the paragraphs */
(function () {
  var MIN_W = 170, GAP = 12;
  function fit() {
    document.querySelectorAll('[data-hero]').forEach(function (hero) {
      var sub = hero.querySelector('.h3-sub'), subj = hero.querySelector('.h3-subject'), img = subj && subj.querySelector('img');
      if (!sub || !img) return;
      subj.style.removeProperty('--subj-fit'); hero.style.removeProperty('min-height');
      if (window.innerWidth > 767) return;
      var ratio = (img.naturalHeight && img.naturalWidth) ? img.naturalHeight / img.naturalWidth : 1.67;
      var hb = hero.getBoundingClientRect(), sb = sub.getBoundingClientRect();
      var w = (hb.bottom - sb.bottom - GAP) / ratio;
      if (w < MIN_W) { hero.style.minHeight = Math.ceil(hb.height + (MIN_W - w) * ratio) + 'px'; w = MIN_W; }
      subj.style.setProperty('--subj-fit', Math.floor(w) + 'px');
    });
  }
  var raf;
  function queue() { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); }
  document.querySelectorAll('[data-hero] .h3-subject img').forEach(function (img) { if (!img.complete) img.addEventListener('load', queue, { once: true }); });
  window.addEventListener('resize', queue);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
  document.addEventListener('shopify:section:load', queue);
  queue();
})();

/* Hero product card: widen just enough for the product title to sit on one line */
(function () {
  function fitCards() {
    document.querySelectorAll('[data-hero] .h3-card').forEach(function (card) {
      var name = card.querySelector('.h3c-name'), stage = card.closest('.h3-stage') || card.parentElement;
      if (!name) return;
      card.style.removeProperty('width');
      var extra = name.scrollWidth - name.clientWidth;
      if (extra <= 0) return;
      var cap = stage.clientWidth * (window.innerWidth > 767 ? 0.3 : 0.48);
      card.style.width = Math.min(card.offsetWidth + extra + 2, Math.max(cap, card.offsetWidth)) + 'px';
    });
  }
  var raf;
  function queue() { cancelAnimationFrame(raf); raf = requestAnimationFrame(fitCards); }
  window.addEventListener('resize', queue);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
  document.addEventListener('shopify:section:load', queue);
  queue();
})();

/* ---------- Smooth accordions: FAQ page + product page ---------- */
(function () {
  var SEL = 'details.acc, details.hf-q';
  var reduce = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var EASE = 'cubic-bezier(.2,.7,.2,1)';
  function closedHeight(d, sum) {
    var cs = getComputedStyle(d);
    return sum.getBoundingClientRect().height + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  }
  document.addEventListener('click', function (e) {
    var sum = e.target.closest && e.target.closest('summary');
    if (!sum) return;
    var d = sum.parentElement;
    if (!d || !d.matches(SEL) || reduce.matches || !d.animate) return;
    if (e.target.closest('a')) return;
    e.preventDefault();
    var start = d.getBoundingClientRect().height;
    var opening = !d.open || d.classList.contains('is-closing');
    if (d._anim) { d._anim.onfinish = null; d._anim.cancel(); }
    d.style.overflow = 'hidden';
    var end;
    if (opening) {
      d.classList.remove('is-closing');
      d.open = true;
      d.style.height = '';
      end = d.getBoundingClientRect().height;
    } else {
      d.classList.add('is-closing');
      end = closedHeight(d, sum);
    }
    var dur = Math.min(520, Math.max(260, Math.abs(end - start) * 1.1));
    d._anim = d.animate({ height: [start + 'px', end + 'px'] }, { duration: dur, easing: EASE });
    d._anim.onfinish = function () {
      if (!opening) { d.open = false; d.classList.remove('is-closing'); }
      d.style.overflow = ''; d.style.height = ''; d._anim = null;
    };
  });
})();
