// Animate seller panels when reduced motion is not requested.
(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    return;
  }

  const items = [
    ...document.querySelectorAll(
      '.seller-main .pagehead, .seller-main .notice, .seller-main .panel, .seller-main .seller-card, .seller-main .empty'
    ),
  ];
  if (!items.length) {
    return;
  }

  items.forEach((item, index) => {
    item.classList.add('motion-ready');
    item.style.setProperty('--motion-delay', `${Math.min(index * 55, 330)}ms`);
  });

  if (!('IntersectionObserver' in window)) {
    items.forEach(item => item.classList.add('motion-in'));
    return;
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) {
        return;
      }
      entry.target.classList.add('motion-in');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.06, rootMargin: '0px 0px -18px' });

  items.forEach(item => observer.observe(item));
})();
