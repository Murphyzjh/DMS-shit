/* 对比摊 · 把非标商品变成可比
 *
 * 纯前端：只读 api/market.php（聚合现有表），不写库、不加字段。
 * - 集市卡片右上角「＋ 对比」，最多 3 件，存在 localStorage
 * - 底部浮条汇总，点「开始对比」进入 #compare
 * - 对比页把价格/成色/卖家/抢手程度并排，最后给一句建议
 */
(function () {
  // 游客也能对比：行情接口只读，不需要登录。离线单页没有 boot，直接跳过。
  const boot = window.HUISHI_BOOT;
  if (!boot) return;

  const KEY = 'huishi-compare-v1';
  const MAX = 3;
  const CONDITION_RANK = { 'New': 5, 'Like new': 4, 'Good': 3, 'Fair': 2, 'Not applicable': 1 };
  const CONDITION_LABEL = {
    'New': '全新', 'Like new': '几乎全新', 'Good': '轻微使用', 'Fair': '明显使用', 'Not applicable': '不适用'
  };

  let compare = load();
  let tray = null;
  let cache = null;
  let cacheKey = '';

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(saved)
        ? saved.filter(item => item && Number(item.id)).slice(0, MAX)
        : [];
    } catch (error) {
      return [];
    }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(compare)); } catch (error) { /* 忽略隐私模式 */ }
  }

  function cardProduct(button) {
    const card = button.closest('.product');
    if (!card) return null;
    const name = (card.querySelector('h3') || {}).textContent || '';
    const priceText = (card.querySelector('.price') || {}).textContent || '';
    const image = (card.querySelector('.art img') || {}).src || '';
    return {
      name: name.trim(),
      price: parseFloat(priceText.replace(/[^\d.]/g, '')) || 0,
      image: image || 'assets/photo-placeholder.png'
    };
  }

  function has(id) {
    return compare.some(item => Number(item.id) === Number(id));
  }

  /* 支持分享链接：index.php?compare=12001,12002,12003#compare */
  function seedFromUrl() {
    const raw = new URLSearchParams(location.search).get('compare');
    if (!raw) return;
    const ids = raw.split(',').map(Number).filter(value => value > 0).slice(0, MAX);
    if (!ids.length) return;
    compare = ids.map(id => {
      const known = (window.products || []).find(entry => Number(entry.id) === id) || {};
      return {
        id: id,
        name: known.name || ('商品 ' + id),
        price: Number(known.price) || 0,
        image: known.image || 'assets/photo-placeholder.png'
      };
    });
    save();
  }

  function money(value) {
    return '¥' + Number(value || 0).toFixed(2);
  }

  /* ---------- 集市卡片上的按钮 ---------- */

  window.compareButton = function (product) {
    const on = has(product.id);
    return `<button type="button" class="compare-toggle${on ? ' is-on' : ''}" data-compare="${product.id}" aria-pressed="${on}" title="${on ? '从对比摊移除' : '加入对比摊'}">${on ? '✓ 已对比' : '＋ 对比'}</button>`;
  };

  /* ---------- 浮条 ---------- */

  function ensureTray() {
    if (tray) return tray;
    tray = document.createElement('div');
    tray.id = 'compare-tray';
    tray.className = 'compare-tray';
    tray.hidden = true;
    tray.innerHTML = '<div class="compare-tray-label">对比摊<span class="compare-tray-count"></span></div>'
      + '<div class="compare-tray-items"></div>'
      + '<div class="compare-tray-actions"><button type="button" class="text" data-compare-clear>清空</button>'
      + '<button type="button" class="primary" data-compare-open>开始对比 →</button></div>';
    document.body.appendChild(tray);
    return tray;
  }

  function renderTray() {
    const bar = ensureTray();
    const route = location.hash.slice(1) || 'browse';
    if (!compare.length || route === 'compare') {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    bar.querySelector('.compare-tray-count').textContent = compare.length + ' / ' + MAX;
    bar.querySelector('.compare-tray-items').innerHTML = compare.map(item =>
      '<span class="compare-chip"><img src="' + escapeHTML(item.image || 'assets/photo-placeholder.png') + '" alt="">'
      + escapeHTML(item.name || '') + '<button type="button" data-compare-remove="' + item.id + '" aria-label="移除">×</button></span>'
    ).join('');
    const open = bar.querySelector('[data-compare-open]');
    open.disabled = compare.length < 2;
    open.textContent = compare.length < 2 ? '再选 1 件即可对比' : '开始对比 ' + compare.length + ' 件 →';
  }

  function toggle(id, product) {
    id = Number(id);
    if (has(id)) {
      compare = compare.filter(item => Number(item.id) !== id);
    } else {
      if (compare.length >= MAX) {
        if (typeof toast === 'function') toast('对比摊最多放 3 件，先移除一件吧');
        return;
      }
      const known = product || (window.products || []).find(entry => Number(entry.id) === id) || {};
      compare.push({
        id: id,
        name: known.name || ('商品 ' + id),
        price: Number(known.price) || 0,
        image: known.image || 'assets/photo-placeholder.png'
      });
    }
    save();
    syncToggles();
    renderTray();
    if ((location.hash.slice(1) || 'browse') === 'compare') renderComparePage();
  }

  function syncToggles() {
    document.querySelectorAll('[data-compare]').forEach(button => {
      const on = has(button.dataset.compare);
      button.classList.toggle('is-on', on);
      button.setAttribute('aria-pressed', String(on));
      button.textContent = on ? '✓ 已对比' : '＋ 对比';
    });
  }

  /* ---------- 对比页 ---------- */

  function conditionText(value) {
    return CONDITION_LABEL[value] || value || '未标注';
  }

  function bestIndex(items, score) {
    const values = items.map(score);
    const valid = values.filter(value => value !== null && value !== undefined);
    if (!valid.length) return -1;
    const bestValue = Math.max(...valid);
    const winners = values.filter(value => value === bestValue).length;
    // 并列时不标"最好"，避免误导。
    return winners === 1 ? values.indexOf(bestValue) : -1;
  }

  function cell(index, best, html) {
    return '<td' + (index === best ? ' class="is-best"' : '') + '>' + html + '</td>';
  }

  function verdict(items, markets) {
    const cheapest = bestIndex(items, item => -item.price);
    const finest = bestIndex(items, item => (CONDITION_RANK[item.condition] || 0) * 100000 - item.price);
    const hottest = bestIndex(items, item => item.cartCount);
    const lines = [];
    if (cheapest >= 0) {
      lines.push('预算优先：<strong>' + escapeHTML(items[cheapest].name) + '</strong>，' + money(items[cheapest].price) + '，是这几件里最便宜的。');
    }
    if (finest >= 0 && finest !== cheapest) {
      lines.push('成色优先：<strong>' + escapeHTML(items[finest].name) + '</strong>，' + escapeHTML(conditionText(items[finest].condition)) + '。');
    }
    if (hottest >= 0 && items[hottest].cartCount > 0) {
      lines.push('最抢手：<strong>' + escapeHTML(items[hottest].name) + '</strong>，已有 ' + items[hottest].cartCount + ' 人加入购物车，想买建议今天约面交。');
    }
    if (!lines.length) {
      lines.push('几件条件接近，按面交地点远近挑一件即可。');
    }
    return lines.join('<br>');
  }

  function hydrateTray() {
    if (!compare.length) return;
    const ids = compare.map(item => item.id);
    loadMarket(ids).then(data => {
      const byId = new Map((data.items || []).map(item => [item.id, item]));
      compare = compare.map(entry => {
        const item = byId.get(entry.id);
        return item ? { id: item.id, name: item.name, price: item.price, image: item.image } : entry;
      });
      save();
      renderTray();
    }).catch(() => {});
  }

  async function loadMarket(ids) {
    const key = ids.join(',');
    if (cache && cacheKey === key) return cache;
    const response = await fetch('api/market.php?ids=' + encodeURIComponent(key), { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok || !data || data.ok === false) {
      throw new Error((data && data.error) || '行情加载失败');
    }
    cache = data;
    cacheKey = key;
    return data;
  }

  function renderComparePage() {
    document.body.dataset.page = 'compare';
    document.querySelectorAll('nav a').forEach(link => link.classList.toggle('nav-active', link.hash === '#compare'));
    const heading = '<div class="shop-heading"><h1>对比摊<span class="small-caption">COMPARE</span></h1>'
      + '<p class="muted">二手是非标品，把价格、成色、卖家与抢手程度摆在一起看。</p></div>';

    if (compare.length < 2) {
      app.innerHTML = heading + '<div class="panel empty catalog-empty"><h2>再选一件就能对比</h2>'
        + '<p>在集市卡片右上角点「＋ 对比」，最多放 3 件。</p>'
        + '<a class="primary" href="#browse">去集市挑一件 →</a></div>';
      return;
    }

    app.innerHTML = heading + '<div class="panel"><p class="muted">正在计算同类行情…</p></div>';

    loadMarket(compare.map(item => item.id)).then(data => {
      if ((location.hash.slice(1) || 'browse') !== 'compare') return;
      const items = data.items || [];
      const markets = new Map((data.markets || []).map(market => [Number(market.categoryId), market]));
      if (items.length < 2) {
        app.innerHTML = heading + '<div class="panel empty"><h2>有商品刚被买走了</h2><p>刷新后重新挑几件对比吧。</p>'
          + '<a class="primary" href="#browse">回到集市 →</a></div>';
        return;
      }

      // 分享链接进来时只有 id，这里用行情数据补全浮条上的名称与价格。
      compare = items.map(item => ({ id: item.id, name: item.name, price: item.price, image: item.image }));
      save();
      renderTray();

      const cheapest = bestIndex(items, item => -item.price);
      const finest = bestIndex(items, item => (CONDITION_RANK[item.condition] || 0) * 100000 - item.price);
      const mostSales = bestIndex(items, item => item.sellerSales);
      const fewestReports = bestIndex(items, item => -item.sellerReports);
      const hottest = bestIndex(items, item => item.cartCount);

      const head = '<tr><th scope="col">对比项</th>' + items.map(item =>
        '<th scope="col"><a href="#product-' + item.id + '"><img src="' + escapeHTML(item.image) + '" alt="">'
        + '<span>' + escapeHTML(item.name) + '</span></a></th>').join('') + '</tr>';

      const priceRow = items.map((item, index) => {
        const market = markets.get(Number(item.categoryId));
        const hint = market ? '同类 P50 ' + money(market.p50) : '';
        return cell(index, cheapest, '<strong class="compare-price">' + money(item.price) + '</strong>'
          + (hint ? '<span class="compare-hint">' + hint + '</span>' : ''));
      }).join('');

      const marketRow = items.map((item, index) => {
        const market = markets.get(Number(item.categoryId));
        if (!market) return cell(index, -1, '—');
        const bar = '<span class="compare-bar"><i style="width:' + Math.max(2, Math.min(100, item.position)) + '%"></i></span>';
        return cell(index, -1, '价格低于 ' + (100 - item.position) + '% 的同类<br>'
          + '<span class="compare-hint">在售 ' + market.available + ' 件 · P25–P75 ' + money(market.p25) + '–' + money(market.p75) + '</span>'
          + bar
          + '<span class="compare-hint">成交 ' + market.soldCount + ' 笔 · 均价 ' + money(market.soldAvg) + '</span>');
      }).join('');

      const conditionRow = items.map((item, index) =>
        cell(index, finest, escapeHTML(conditionText(item.condition)))).join('');

      const deliveryRow = items.map((item, index) =>
        cell(index, -1, item.requiresShipping ? '面交' : '无需发货')).join('');

      const salesRow = items.map((item, index) =>
        cell(index, mostSales, item.sellerSales > 0 ? item.sellerSales + ' 笔成交' : '<span class="compare-hint">新卖家 · 暂无成交</span>')).join('');

      const reportRow = items.map((item, index) =>
        cell(index, fewestReports, item.sellerReports > 0 ? item.sellerReports + ' 次核实' : '0 次')).join('');

      const cartRow = items.map((item, index) =>
        cell(index, hottest, item.cartCount > 0 ? item.cartCount + ' 人正在考虑' : '暂无人加购')).join('');

      const actionRow = items.map((item, index) =>
        '<td>' + (item.status === 'available'
          ? '<a class="compare-action" href="#product-' + item.id + '">查看商品 →</a>'
          : '<span class="compare-hint">已售出</span>') + '</td>').join('');

      app.innerHTML = heading
        + '<div class="compare-wrap"><table class="compare-table"><thead>' + head + '</thead><tbody>'
        + '<tr><th scope="row">价格</th>' + priceRow + '</tr>'
        + '<tr><th scope="row">同类行情</th>' + marketRow + '</tr>'
        + '<tr><th scope="row">成色</th>' + conditionRow + '</tr>'
        + '<tr><th scope="row">交付</th>' + deliveryRow + '</tr>'
        + '<tr><th scope="row">卖家成交</th>' + salesRow + '</tr>'
        + '<tr><th scope="row">违规核实</th>' + reportRow + '</tr>'
        + '<tr><th scope="row">正在考虑</th>' + cartRow + '</tr>'
        + '<tr><th scope="row">下一步</th>' + actionRow + '</tr>'
        + '</tbody></table></div>'
        + '<section class="panel compare-verdict"><h2>帮你决定</h2><p>' + verdict(items, markets) + '</p>'
        + '<p class="compare-hint">「同类行情」来自会拾自己的在售与成交数据，不接外部平台；数据越用越准。</p></section>'
        + '<div class="compare-foot"><button type="button" class="secondary" data-compare-clear>清空对比摊</button>'
        + '<a class="text" href="#browse">继续逛 →</a></div>';
      window.showQueryTiming && window.showQueryTiming(data.ms, '行情查询耗时');
    }).catch(error => {
      app.innerHTML = heading + '<div class="panel empty"><h2>行情加载失败</h2><p>' + escapeHTML(error.message) + '</p>'
        + '<button type="button" class="secondary" id="compare-retry">重试</button></div>';
    });
  }

  /* ---------- 路由与事件 ---------- */

  const baseRender = window.render;
  window.render = function () {
    if ((location.hash.slice(1) || 'browse') === 'compare') {
      renderTray();
      renderComparePage();
      window.scrollTo(0, 0);
      return;
    }
    baseRender();
    renderTray();
    syncToggles();
  };

  window.addEventListener('hashchange', renderTray);

  document.addEventListener('click', event => {
    const toggleButton = event.target.closest('[data-compare]');
    if (toggleButton) {
      event.preventDefault();
      toggle(toggleButton.dataset.compare, cardProduct(toggleButton));
      return;
    }
    const remove = event.target.closest('[data-compare-remove]');
    if (remove) {
      event.preventDefault();
      toggle(remove.dataset.compareRemove);
      return;
    }
    if (event.target.closest('[data-compare-clear]')) {
      compare = [];
      save();
      syncToggles();
      renderTray();
      if ((location.hash.slice(1) || 'browse') === 'compare') renderComparePage();
      return;
    }
    if (event.target.closest('[data-compare-open]')) {
      location.hash = 'compare';
      return;
    }
    if (event.target.closest('#compare-retry')) {
      cache = null;
      cacheKey = '';
      renderComparePage();
    }
  });

  renderTray();
  seedFromUrl();
  syncToggles();
  if (compare.some(item => !item.name || item.name.indexOf('商品 ') === 0)) hydrateTray();
  if ((location.hash.slice(1) || 'browse') === 'compare') renderComparePage();
})();



