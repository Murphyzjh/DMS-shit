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
