/* Pikletly: Featured products (Favourites): AJAX pagination via the Section Rendering API.
   Page links are real URLs (?page=N), so everything still works without JavaScript. */
(() => {
  if (window.__pkFeatured) return;
  window.__pkFeatured = true;
  const cache = new Map();

  const sectionUrl = (id, page) => {
    const u = new URL(location.href);
    u.hash = '';
    u.searchParams.set('section_id', id);
    u.searchParams.set('page', page);
    return u.toString();
  };
  const fetchPage = (id, page) => {
    const key = id + ':' + page;
    if (!cache.has(key)) {
      cache.set(key, fetch(sectionUrl(id, page), { credentials: 'same-origin' })
        .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
        .catch((e) => { cache.delete(key); throw e; }));
    }
    return cache.get(key);
  };

  async function go(sec, page, { push = true, scroll = true } = {}) {
    const id = sec.dataset.sectionId;
    const body = sec.querySelector('[data-fp-body]');
    if (!body || sec.dataset.busy || +body.dataset.page === page) return;
    sec.dataset.busy = '1';
    sec.classList.add('fp-loading');
    body.setAttribute('aria-busy', 'true');
    try {
      const html = await fetchPage(id, page);
      const next = new DOMParser().parseFromString(html, 'text/html').querySelector('[data-fp-body]');
      if (!next) throw new Error('missing');
      body.replaceWith(next);
      if (push) {
        const u = new URL(location.href);
        if (page > 1) u.searchParams.set('page', page); else u.searchParams.delete('page');
        u.hash = '';
        history.pushState({ fp: id, page }, '', u.pathname + u.search);
      }
      const live = sec.querySelector('[data-fp-live]');
      const status = next.querySelector('[data-fp-status]');
      if (live && status) live.textContent = status.textContent;
      if (scroll) {
        const top = sec.getBoundingClientRect().top;
        if (top < 0 || top > innerHeight * 0.5) sec.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      }
      const first = next.querySelector('.pc-name a');
      first?.focus({ preventScroll: true });
      // Warm the cache for the neighbouring page
      const pages = +next.dataset.pages;
      if (page < pages) fetchPage(id, page + 1).catch(() => {});
    } catch (e) {
      const u = new URL(location.href);
      u.searchParams.set('page', page);
      location.href = u.pathname + u.search + '#best';
    } finally {
      delete sec.dataset.busy;
      sec.classList.remove('fp-loading');
      sec.querySelector('[data-fp-body]')?.removeAttribute('aria-busy');
    }
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-fp] a[data-fp-page]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(a.closest('[data-fp]'), parseInt(a.dataset.fpPage, 10));
  });
  // Prefetch on hover / touch for instant page changes
  const warm = (e) => {
    const a = e.target.closest?.('[data-fp] a[data-fp-page]');
    if (a) fetchPage(a.closest('[data-fp]').dataset.sectionId, parseInt(a.dataset.fpPage, 10)).catch(() => {});
  };
  document.addEventListener('pointerover', warm, { passive: true });
  document.addEventListener('touchstart', warm, { passive: true });

  addEventListener('popstate', () => {
    const page = parseInt(new URL(location.href).searchParams.get('page') || '1', 10) || 1;
    document.querySelectorAll('[data-fp]').forEach((sec) => go(sec, page, { push: false }));
  });
  document.addEventListener('shopify:section:load', () => cache.clear());
})();
