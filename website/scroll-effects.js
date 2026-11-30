/* Hero parallax: the cut-out product and the copy move at different speeds.
 * Writes CSS variables only, no layout reads, all inside one rAF. */
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const wide = window.matchMedia('(min-width: 800px)');
  let ticking = false;

  function update() {
    ticking = false;
    if (reduce.matches || !wide.matches) {
      document.documentElement.style.setProperty('--hero-shift', '0px');
      document.documentElement.style.setProperty('--hero-copy-shift', '0px');
      return;
    }
    const offset = Math.min(window.scrollY || 0, 700);
    document.documentElement.style.setProperty('--hero-shift', (offset * 0.05).toFixed(1) + 'px');
    document.documentElement.style.setProperty('--hero-copy-shift', (offset * -0.025).toFixed(1) + 'px');
  }

  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }, { passive: true });

  window.addEventListener('resize', update, { passive: true });
  update();
})();

/* Scroll-reveal: progressively reveal content as it enters the viewport. */
(function () {
  const selector = '.feature, .shop-heading, .filters, .catalog-toolbar, .product, .panel, .empty, .seller-card, .profile-card, .account-card, .auth-card, .order-card, .bag-item, .admin-card';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches) return;
  if (!('IntersectionObserver' in window)) {
    document.querySelectorAll(selector).forEach(el => el.classList.add('reveal', 'is-visible'));
    return;
  }
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -36px 0px' });
  let order = 0;
  function register(root) {
    root.querySelectorAll(selector).forEach(el => {
      if (el.dataset.revealBound) return;
      el.dataset.revealBound = '1';
      el.classList.add('reveal');
      el.style.setProperty('--reveal-delay', (Math.min(order++ % 6, 5) * 45) + 'ms');
      observer.observe(el);
    });
  }
  new MutationObserver(() => register(document)).observe(document.body, { childList: true, subtree: true });
  register(document);
})();

/* Back-to-top progress ring and keyboard search shortcut. */
(function () {
  const root = document.documentElement;
  const top = document.querySelector('.back-to-top');
  const search = document.querySelector('#nav-search-input');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let ticking = false;
  function update() {
    ticking = false;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const progress = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
    root.style.setProperty('--scroll-progress', progress.toFixed(2) + '%');
    if (top) top.classList.toggle('is-visible', window.scrollY > 520);
  }
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }, { passive: true });
  window.addEventListener('resize', update, { passive: true });
  if (top) {
    top.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });
    });
  }
  window.addEventListener('keydown', event => {
    const target = event.target;
    const typing = target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable);
    if (!typing && (event.key === '/' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k'))) {
      if (search) {
        event.preventDefault();
        search.focus();
        search.select();
      }
    } else if (event.key === 'Escape' && document.activeElement === search) {
      search.blur();
    }
  });
  update();
})();
