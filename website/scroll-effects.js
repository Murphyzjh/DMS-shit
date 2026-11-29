/* 首屏视差：滚动时让抠图商品与文案以不同速度移动。
 * 只写 CSS 变量，不做布局读写；一趟 rAF 内完成。 */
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
