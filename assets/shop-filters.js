/* Pikletly: Shop filters: instant search, category, price range, on-sale and sorting.
   Product data comes from the collection's `sf-data` view (templates/collection.sf-data.liquid),
   so results, counts and price bounds always reflect the live catalogue. State is kept in the URL. */
(() => {
  const SORTS = ['best-selling', 'created-descending', 'price-ascending', 'price-descending'];
  const norm = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function money(cents, format) {
    const n = Number(cents) / 100;
    const fmt = (dec, th, ds) => {
      const [i, d] = n.toFixed(dec).split('.');
      return i.replace(/\B(?=(\d{3})+(?!\d))/g, th) + (d ? ds + d : '');
    };
    return String(format || '{{amount}}').replace(/{{\s*(\w+)\s*}}/, (_, k) => ({
      amount: fmt(2, ',', '.'),
      amount_no_decimals: fmt(0, ',', '.'),
      amount_with_comma_separator: fmt(2, '.', ','),
      amount_no_decimals_with_comma_separator: fmt(0, '.', ','),
      amount_with_apostrophe_separator: fmt(2, "'", '.'),
      amount_with_space_separator: fmt(2, ' ', ','),
    }[k] ?? fmt(2, ',', '.'))).replace(/<[^>]*>/g, '');
  }

  function init(root) {
    if (!root || root.dataset.sfInit) return;
    const cfgEl = root.querySelector('[data-sf-config]');
    if (!cfgEl) return;
    root.dataset.sfInit = '1';
    const cfg = JSON.parse(cfgEl.textContent);
    cfg.cats = (cfg.cats || []).filter(Boolean);
    const S = cfg.strings;
    const $ = (s) => root.querySelector(s);
    const $$ = (s) => [...root.querySelectorAll(s)];
    const panel = $('[data-sf-panel]');
    const grid = $('[data-sf-grid]');
    const qIn = $('[data-sf-q]');
    const sortIn = $('[data-sf-sort]');
    const lo = $('[data-sf-lo]'), hi = $('[data-sf-hi]'), loN = $('[data-sf-lo-n]'), hiN = $('[data-sf-hi-n]');
    const saleIn = $('[data-sf-sale]');

    /* ---- State (from URL) ---- */
    const url = new URL(location.href);
    const P = url.searchParams;
    const state = {
      q: P.get('q') || '',
      cats: new Set((P.get('category') || '').split(',').filter(Boolean)),
      min: P.has('min') && P.get('min') !== '' ? Math.round(parseFloat(P.get('min')) * 100) : null,
      max: P.has('max') && P.get('max') !== '' ? Math.round(parseFloat(P.get('max')) * 100) : null,
      sale: P.get('sale') === '1',
      sort: SORTS.includes(P.get('sort_by')) ? P.get('sort_by') : (SORTS.includes(cfg.sort) ? cfg.sort : 'best-selling'),
      shown: cfg.per,
    };
    if (Number.isNaN(state.min)) state.min = null;
    if (Number.isNaN(state.max)) state.max = null;
    if (qIn) qIn.value = state.q;
    if (sortIn) sortIn.value = state.sort;
    if (saleIn) saleIn.checked = state.sale;

    let all = [], cats = [], bounds = { lo: 0, hi: 0 };

    /* ---- Matching ---- */
    const inCat = (p, c) => (c.type ? p.type === c.type : p.cols.includes(c.h));
    const terms = () => norm(state.q).split(/\s+/).filter(Boolean);
    function match(p, skip, tq) {
      if (skip !== 'q' && tq.length && !tq.every((t) => p.kw.includes(t))) return false;
      if (skip !== 'cat' && state.cats.size && !cats.some((c) => state.cats.has(c.h) && inCat(p, c))) return false;
      if (skip !== 'price') {
        if (state.min != null && p.pmax < state.min) return false;
        if (state.max != null && p.p > state.max) return false;
      }
      if (skip !== 'sale' && state.sale && !p.sale) return false;
      return true;
    }
    const sorters = {
      'best-selling': (a, b) => a.rank - b.rank,
      'created-descending': (a, b) => b.d - a.d || a.rank - b.rank,
      'price-ascending': (a, b) => a.p - b.p || a.rank - b.rank,
      'price-descending': (a, b) => b.p - a.p || a.rank - b.rank,
    };

    /* ---- Category options ---- */
    function buildCats() {
      const box = $('[data-sf-cats]');
      cats = cfg.cats.map((c) => ({ h: c.h, t: c.t }));
      if (!cats.length) {
        const types = [...new Set(all.map((p) => p.type).filter(Boolean))].sort();
        cats = types.map((t) => ({ h: 'type-' + norm(t).replace(/[^a-z0-9]+/g, '-'), t, type: t }));
      }
      cats = cats.filter((c) => all.some((p) => inCat(p, c)));
      if (!box) return;
      const group = box.closest('[data-sf-group]');
      if (cats.length < 2) { group.hidden = true; return; }
      box.innerHTML = cats.map((c) => `<label class="sf-cat"><input type="checkbox" value="${esc(c.h)}"${state.cats.has(c.h) ? ' checked' : ''}><span class="sf-cat-ui"><span class="sf-cat-t">${esc(c.t)}</span><span class="sf-n" data-n></span></span></label>`).join('');
      box.addEventListener('change', (e) => {
        const i = e.target.closest('input');
        if (!i) return;
        i.checked ? state.cats.add(i.value) : state.cats.delete(i.value);
        update();
      });
    }

    /* ---- Price slider ---- */
    const unit = (c) => c / 100;
    function buildPrice() {
      const box = $('[data-sf-price]');
      if (!box) return;
      bounds.lo = Math.floor(Math.min(...all.map((p) => p.p)) / 100);
      bounds.hi = Math.ceil(Math.max(...all.map((p) => p.pmax)) / 100);
      if (!(bounds.hi > bounds.lo)) { box.closest('[data-sf-group]').hidden = true; return; }
      [lo, hi].forEach((r) => { r.min = bounds.lo; r.max = bounds.hi; r.step = 1; });
      [loN, hiN].forEach((n) => { n.min = bounds.lo; n.max = bounds.hi; n.step = 1; });
      syncPrice();
      const fromRange = (which) => {
        let a = +lo.value, b = +hi.value;
        if (a > b) { if (which === 'lo') a = b; else b = a; }
        lo.value = a; hi.value = b;
        setPrice(a, b);
      };
      lo.addEventListener('input', () => fromRange('lo'));
      hi.addEventListener('input', () => fromRange('hi'));
      const fromNum = () => {
        let a = loN.value === '' ? bounds.lo : Math.max(bounds.lo, Math.min(+loN.value, bounds.hi));
        let b = hiN.value === '' ? bounds.hi : Math.max(bounds.lo, Math.min(+hiN.value, bounds.hi));
        if (a > b) [a, b] = [b, a];
        setPrice(a, b);
        syncPrice();
      };
      loN.addEventListener('change', fromNum);
      hiN.addEventListener('change', fromNum);
    }
    let priceT;
    function setPrice(a, b) {
      state.min = a <= bounds.lo ? null : Math.round(a * 100);
      state.max = b >= bounds.hi ? null : Math.round(b * 100);
      paintTrack();
      loN.value = a; hiN.value = b;
      clearTimeout(priceT);
      priceT = setTimeout(update, 90);
    }
    function syncPrice() {
      if (!lo) return;
      const a = state.min == null ? bounds.lo : Math.max(bounds.lo, Math.min(unit(state.min), bounds.hi));
      const b = state.max == null ? bounds.hi : Math.max(bounds.lo, Math.min(unit(state.max), bounds.hi));
      lo.value = a; hi.value = b; loN.value = Math.floor(a); hiN.value = Math.ceil(b);
      paintTrack();
    }
    function paintTrack() {
      const f = $('[data-sf-fill]');
      if (!f || bounds.hi <= bounds.lo) return;
      const span = bounds.hi - bounds.lo;
      f.style.left = ((+lo.value - bounds.lo) / span) * 100 + '%';
      f.style.right = (100 - ((+hi.value - bounds.lo) / span) * 100) + '%';
    }

    /* ---- Render ---- */
    function count(n) { return (n === 1 ? S.count_one : S.count_other).replace('[n]', n); }
    function activeList() {
      const out = [];
      if (state.q.trim()) out.push({ k: 'q', label: S.search.replace('[q]', state.q.trim()) });
      cats.forEach((c) => { if (state.cats.has(c.h)) out.push({ k: 'cat', v: c.h, label: c.t }); });
      if (state.min != null || state.max != null) {
        const a = state.min == null ? bounds.lo * 100 : state.min, b = state.max == null ? bounds.hi * 100 : state.max;
        out.push({ k: 'price', label: money(a, cfg.money) + ' to ' + money(b, cfg.money) });
      }
      if (state.sale) out.push({ k: 'sale', label: S.on_sale });
      return out;
    }
    function render() {
      const tq = terms();
      const res = all.filter((p) => match(p, null, tq)).sort(sorters[state.sort]);
      const shown = res.slice(0, state.shown);
      grid.innerHTML = shown.map((p) => p.html).join('');
      grid.hidden = res.length === 0;
      $('[data-sf-empty]').hidden = res.length !== 0;

      const c = $('[data-sf-count]');
      if (c) c.textContent = count(res.length);
      $$('[data-sf-total]').forEach((el) => (el.textContent = `(${res.length})`));

      const more = $('[data-sf-more-wrap]');
      more.hidden = res.length <= cfg.per;
      $('[data-sf-progress]').textContent = S.showing.replace('[a]', shown.length).replace('[b]', res.length);
      $('[data-sf-bar-fill]').style.width = (res.length ? (shown.length / res.length) * 100 : 0) + '%';
      $('[data-sf-more]').hidden = shown.length >= res.length;

      // Facet counts (each ignores its own filter so options stay selectable)
      $$('[data-sf-cats] .sf-cat').forEach((el, i) => {
        const cat = cats[i];
        const n = all.filter((p) => match(p, 'cat', tq) && inCat(p, cat)).length;
        el.querySelector('[data-n]').textContent = n;
        el.classList.toggle('is-zero', n === 0 && !state.cats.has(cat.h));
      });
      const sn = $('[data-sf-sale-n]');
      if (sn) {
        const n = all.filter((p) => match(p, 'sale', tq) && p.sale).length;
        sn.textContent = n;
        saleIn.closest('.sf-switch').classList.toggle('is-zero', n === 0 && !state.sale);
        if (!all.some((p) => p.sale)) saleIn.closest('[data-sf-group]').hidden = true;
      }

      // Active chips, badge, reset buttons
      const act = activeList();
      const chips = $('[data-sf-chips]');
      chips.hidden = act.length === 0;
      chips.innerHTML = act.map((a, i) => `<button type="button" class="sf-chip" data-chip="${i}" aria-label="${esc(S.remove.replace('[f]', a.label))}">${esc(a.label)}<svg aria-hidden="true"><use href="#i-x"/></svg></button>`).join('')
        + (act.length > 1 ? `<button type="button" class="sf-chip sf-chip--reset" data-sf-reset>${esc(S.reset)}</button>` : '');
      chips.querySelectorAll('[data-chip]').forEach((b) => b.addEventListener('click', () => removeChip(act[+b.dataset.chip])));
      const badge = $('[data-sf-badge]');
      const nf = act.filter((a) => a.k !== 'q').length;
      if (badge) { badge.hidden = nf === 0; badge.textContent = nf; }
      $$('.sf-head [data-sf-reset]').forEach((b) => (b.hidden = nf === 0));
      const clr = $('[data-sf-q-clear]');
      if (clr) clr.hidden = !state.q;
      writeUrl();
    }
    function update() { state.shown = cfg.per; render(); }
    function removeChip(a) {
      if (a.k === 'q') { state.q = ''; if (qIn) qIn.value = ''; }
      if (a.k === 'cat') { state.cats.delete(a.v); const i = root.querySelector(`[data-sf-cats] input[value="${CSS.escape(a.v)}"]`); if (i) i.checked = false; }
      if (a.k === 'price') { state.min = state.max = null; syncPrice(); }
      if (a.k === 'sale') { state.sale = false; if (saleIn) saleIn.checked = false; }
      update();
    }
    function resetAll() {
      state.q = ''; state.cats.clear(); state.min = state.max = null; state.sale = false;
      if (qIn) qIn.value = '';
      if (saleIn) saleIn.checked = false;
      $$('[data-sf-cats] input').forEach((i) => (i.checked = false));
      syncPrice();
      update();
    }
    function writeUrl() {
      const u = new URL(location.href);
      ['q', 'category', 'min', 'max', 'sale', 'sort_by', 'page'].forEach((k) => u.searchParams.delete(k));
      if (state.q.trim()) u.searchParams.set('q', state.q.trim());
      if (state.cats.size) u.searchParams.set('category', [...state.cats].join(','));
      if (state.min != null) u.searchParams.set('min', unit(state.min));
      if (state.max != null) u.searchParams.set('max', unit(state.max));
      if (state.sale) u.searchParams.set('sale', '1');
      if (state.sort !== 'best-selling') u.searchParams.set('sort_by', state.sort);
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    }

    /* ---- Events ---- */
    let qT;
    qIn?.addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(() => { state.q = qIn.value; update(); }, 160); });
    $('[data-sf-q-clear]')?.addEventListener('click', () => { qIn.value = ''; state.q = ''; update(); qIn.focus(); });
    $('[data-sf-bar]').addEventListener('submit', (e) => { e.preventDefault(); if (qIn) { state.q = qIn.value; update(); qIn.blur(); } });
    sortIn?.addEventListener('change', () => { state.sort = sortIn.value; update(); });
    saleIn?.addEventListener('change', () => { state.sale = saleIn.checked; update(); });
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-sf-reset]')) resetAll();
      if (e.target.closest('[data-sf-more]')) {
        const from = state.shown;
        state.shown += cfg.per;
        render();
        grid.children[from]?.querySelector('a[href]:not([tabindex="-1"])')?.focus({ preventScroll: true });
      }
    });

    /* ---- Mobile / tablet drawer ---- */
    const openBtn = $('[data-sf-open]'), scrimEl = $('[data-sf-scrim]');
    let lastFocus = null;
    const mq = matchMedia('(max-width: 1024px)');
    function openPanel() {
      lastFocus = document.activeElement;
      panel.classList.add('open'); scrimEl.classList.add('on');
      openBtn.setAttribute('aria-expanded', 'true');
      panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
      document.body.style.overflow = 'hidden';
      setTimeout(() => panel.querySelector('.sf-close')?.focus(), 60);
    }
    function closePanel() {
      if (!panel.classList.contains('open')) return;
      panel.classList.remove('open'); scrimEl.classList.remove('on');
      openBtn.setAttribute('aria-expanded', 'false');
      panel.removeAttribute('role'); panel.removeAttribute('aria-modal');
      document.body.style.overflow = '';
      lastFocus?.focus?.();
    }
    if (panel) {
      openBtn?.addEventListener('click', openPanel);
      scrimEl?.addEventListener('click', closePanel);
      panel.querySelectorAll('[data-sf-close]').forEach((b) => b.addEventListener('click', closePanel));
      document.addEventListener('keydown', (e) => {
        if (!panel.classList.contains('open')) return;
        if (e.key === 'Escape') closePanel();
        if (e.key === 'Tab') {
          const f = [...panel.querySelectorAll('button:not([hidden]),input,select,summary,a[href]')].filter((x) => x.offsetParent !== null);
          if (!f.length) return;
          if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
        }
      });
      mq.addEventListener?.('change', (e) => { if (!e.matches) closePanel(); });
    }

    /* ---- Load data ---- */
    root.classList.add('sf-loading');
    grid.setAttribute('aria-busy', 'true');
    const feed = (p) => fetch(`${cfg.url}?view=sf-data&sort_by=best-selling&page=${p}`, { credentials: 'same-origin' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
    feed(1)
      .then(async (first) => {
        const n = Math.min(first.pages || 1, 20);
        const rest = n > 1 ? await Promise.all(Array.from({ length: n - 1 }, (_, i) => feed(i + 2))) : [];
        all = [first, ...rest].flatMap((pg) => pg.products).map((p, i) => ({
          ...p, rank: i, kw: norm([p.t, p.type, p.vendor, ...(p.tags || []), ...(p.colt || [])].join(' ')),
        }));
        buildCats();
        buildPrice();
        root.classList.add('sf-ready');
        root.querySelector('[data-sf-native]')?.setAttribute('hidden', '');
        render();
      })
      .catch(() => root.classList.add('sf-failed'))
      .finally(() => { root.classList.remove('sf-loading'); grid.removeAttribute('aria-busy'); });
  }

  const boot = (scope = document) => scope.querySelectorAll('[data-shop]').forEach(init);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => boot());
  else boot();
  document.addEventListener('shopify:section:load', (e) => boot(e.target));
})();
