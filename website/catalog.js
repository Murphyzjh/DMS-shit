/* Browse catalogue: keyword search, type/fulfillment/price/condition filters,
   pagination and URL state. Reads through the read-only ShopData adapter. */

const shopState = {
  q: '',
  category: 'all',
  type: 'all',
  fulfill: 'all',
  condition: 'all',
  min: null,
  max: null,
  sort: 'default',
  page: 1,
  pageSize: 12
};
const shopView = { loading: true, error: null, data: null, seq: 0 };
let shopStarted = false;

const TYPE_LABELS = { all: '全部', physical: '实物', virtual: '虚拟' };
const FULFILL_LABELS = { all: '全部', meetup: '面交', shipping: '快递', digital: '线上交付' };

function huishiVisible(p) {
  return window.ShopData ? ShopData.visible(p) : !!p;
}

function huishiPad(n) { return String(n).padStart(2, '0'); }

function huishiBadges(p) {
  const out = [];
  if (p.reportStatus === 'pending') out.push('<span class="status-badge is-reported">被举报 · 待审核</span>');
  if (p.status === 'reserved') out.push('<span class="status-badge is-reserved">已预订</span>');
  return out.join('');
}

function readUrlState() {
  const p = new URLSearchParams(location.search);
  const num = v => (v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
  shopState.q = p.get('q') || '';
  shopState.category = p.get('cat') || 'all';
  shopState.type = ['all', 'physical', 'virtual'].includes(p.get('type')) ? p.get('type') : 'all';
  shopState.fulfill = ['all', 'meetup', 'shipping', 'digital'].includes(p.get('fulfill')) ? p.get('fulfill') : 'all';
  shopState.condition = p.get('condition') || 'all';
  shopState.min = num(p.get('min'));
  shopState.max = num(p.get('max'));
  shopState.sort = ['default', 'price_asc', 'price_desc', 'newest'].includes(p.get('sort')) ? p.get('sort') : 'default';
  shopState.page = Math.max(1, Number(p.get('page')) || 1);
}

function writeUrlState() {
  const p = new URLSearchParams();
  if (new URLSearchParams(location.search).get('demo') === '1') p.set('demo', '1');
  if (shopState.q) p.set('q', shopState.q);
  if (shopState.category !== 'all') p.set('cat', shopState.category);
  if (shopState.type !== 'all') p.set('type', shopState.type);
  if (shopState.fulfill !== 'all') p.set('fulfill', shopState.fulfill);
  if (shopState.condition !== 'all') p.set('condition', shopState.condition);
  if (shopState.min !== null) p.set('min', shopState.min);
  if (shopState.max !== null) p.set('max', shopState.max);
  if (shopState.sort !== 'default') p.set('sort', shopState.sort);
  if (shopState.page > 1) p.set('page', shopState.page);
  const query = p.toString();
  const file = location.pathname.split('/').pop() || 'index.html';
  const url = file + (query ? '?' + query : '') + (location.hash || '#browse');
  history.replaceState(null, '', url);
}

function normalizeState() {
  if (shopState.type === 'virtual') {
    if (shopState.condition !== 'all') shopState.condition = 'all';
    if (!['all', 'digital'].includes(shopState.fulfill)) shopState.fulfill = 'all';
  }
  if (shopState.type === 'physical' && shopState.fulfill === 'digital') shopState.fulfill = 'all';
}

function syncSearchInputs() {
  const header = document.querySelector('#nav-search-input');
  if (header) header.value = shopState.q;
}

function applyShopState(patch, options = {}) {
  Object.assign(shopState, patch);
  if (options.resetPage !== false) shopState.page = 1;
  normalizeState();
  writeUrlState();
  syncSearchInputs();
  loadCatalogue({ scroll: !!options.scroll });
}

/* ---------- filters ---------- */

function facetsOf(data) {
  if (data && data.facets) return data.facets;
  const cats = new Map();
  const types = new Map();
  const fulfills = new Map();
  const conditions = new Map();
  products.filter(huishiVisible).forEach(p => {
    cats.set(p.categoryId, { id: p.categoryId, name: p.categoryName, count: (cats.get(p.categoryId)?.count || 0) + 1 });
    types.set(p.itemType, (types.get(p.itemType) || 0) + 1);
    fulfills.set(p.fulfillment, (fulfills.get(p.fulfillment) || 0) + 1);
    if (p.condition) conditions.set(p.condition, (conditions.get(p.condition) || 0) + 1);
  });
  return {
    categories: [...cats.values()],
    types: [...types.entries()].map(([value, count]) => ({ value, count })),
    fulfillments: [...fulfills.entries()].map(([value, count]) => ({ value, count })),
    conditions: [...conditions.entries()].map(([value, count]) => ({ value, count })),
    price: { min: 0, max: 0 }
  };
}

function countOf(list, value) {
  const hit = (list || []).find(x => String(x.value ?? x.id) === String(value));
  return hit ? Number(hit.count) || 0 : 0;
}

function categoriesHtml(facets) {
  const cats = facets.categories || [];
  const allCount = cats.reduce((n, c) => n + (Number(c.count) || 0), 0);
  return `<h2>商品分类</h2><button class="category ${shopState.category === 'all' ? 'chosen' : ''}" data-shop-category="all">全部商品<span>${huishiPad(allCount)}</span></button>${cats.map(c => `<button class="category ${String(shopState.category) === String(c.id) ? 'chosen' : ''}" data-shop-category="${c.id}">${escapeHTML(c.name)}<span>${huishiPad(c.count)}</span></button>`).join('')}`;
}

function typeHtml(facets) {
  return `<div class="filter-group type-group"><h2>物品类型</h2><div class="shop-chips">${['all', 'physical', 'virtual'].map(value => `<button type="button" class="shop-chip ${shopState.type === value ? 'chosen' : ''}" data-shop-type="${value}">${TYPE_LABELS[value]}<span>${value === 'all' ? huishiPad((facets.types || []).reduce((n, x) => n + Number(x.count || 0), 0)) : huishiPad(countOf(facets.types, value))}</span></button>`).join('')}</div></div>`;
}

function fulfillHtml(facets) {
  const allowed = shopState.type === 'virtual' ? ['all', 'digital'] : shopState.type === 'physical' ? ['all', 'meetup', 'shipping'] : ['all', 'meetup', 'shipping', 'digital'];
  return `<div class="filter-group fulfill-group"><h2>交付方式</h2><select id="fulfill-filter" aria-label="按交付方式筛选">${allowed.map(value => `<option value="${value}" ${shopState.fulfill === value ? 'selected' : ''}>${value === 'all' ? '全部交付方式' : FULFILL_LABELS[value]}</option>`).join('')}</select></div>`;
}

function conditionHtml(facets) {
  if (shopState.type === 'virtual') return '';
  const options = facets.conditions || [];
  return `<div class="filter-group"><h2>成色</h2><select id="condition-filter" aria-label="按成色筛选"><option value="all">全部成色</option>${options.map(c => `<option value="${escapeHTML(c.value)}" ${shopState.condition === c.value ? 'selected' : ''}>${escapeHTML(c.value)}（${c.count}）</option>`).join('')}</select><p class="filter-inline-note">仅适用于实物商品</p></div>`;
}

function filtersHtml(facets) {
  return `<aside class="filters">${categoriesHtml(facets)}${typeHtml(facets)}${fulfillHtml(facets)}<div class="filter-group"><h2>价格区间</h2><div class="price-range"><input id="price-min" type="number" min="0" step="1" inputmode="numeric" placeholder="最低" aria-label="最低价格" value="${shopState.min ?? ''}"><span>–</span><input id="price-max" type="number" min="0" step="1" inputmode="numeric" placeholder="最高" aria-label="最高价格" value="${shopState.max ?? ''}"></div></div>${conditionHtml(facets)}<button class="clear-filters" id="clear-shop-filters" type="button">清除筛选</button><div class="filter-note"><span>交易方式</span><p>面交 · 快递 · 线上交付</p><span>商品数量</span><p>单件闲置 · 售完即止</p></div></aside>`;
}

/* ---------- cards / pagination ---------- */

function cardHtml(p) {
  const soldOut = p.status !== 'available' || p.stock <= 0;
  const stockText = p.stock > 1 ? `剩余 ${p.stock} 件` : '仅 1 件';
  const metaRight = p.itemType === 'virtual' ? '线上交付' : p.fulfillment === 'shipping' ? '可快递' : '面交';
  const sellerLine = p.seller + (p.fulfillment === 'meetup' && p.place ? ' · ' + p.place : '');
  const actions = account === 'guest' ? '' : `<button class="primary wide ${cart.includes(p.id) ? 'added' : ''}" data-add="${p.id}" ${soldOut ? 'disabled' : ''}>${soldOut ? '暂不可购买' : cart.includes(p.id) ? '已加入购物车 ✓' : '加入购物车 +'}</button><button class="text wide buy-now" data-buy="${p.id}" ${soldOut ? 'disabled' : ''}>立即购买 ↗</button>`;
  return `<article class="product"><button class="product-image-button" data-detail="${p.id}" aria-label="查看${escapeHTML(p.name)}">${art(p)}${huishiBadges(p)}<span class="image-action">查看商品 ↗</span></button><div class="product-meta"><span>${escapeHTML(p.categoryName)}</span><span>${metaRight}</span></div><h3>${escapeHTML(p.name)}</h3><p class="product-seller">${escapeHTML(sellerLine)}</p><div class="row"><strong class="price">¥${p.price}</strong><span class="small-caption">${stockText}</span></div>${actions}</article>`;
}

function paginationHtml(data) {
  const totalPages = Math.max(1, Number(data.totalPages) || 1);
  const page = Number(data.page) || 1;
  if (totalPages <= 1) return '';
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, start + 4);
  const nums = [];
  for (let i = start; i <= end; i++) nums.push(`<button type="button" class="page-num ${i === page ? 'chosen' : ''}" data-shop-page="${i}" ${i === page ? 'aria-current="page"' : ''}>${i}</button>`);
  return `<nav class="catalog-pagination" aria-label="商品分页"><button type="button" class="page-arrow" data-shop-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>← 上一页</button>${nums.join('')}<button type="button" class="page-arrow" data-shop-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>下一页 →</button><span class="page-total">共 ${data.total} 件 · 第 ${page} / ${totalPages} 页</span></nav>`;
}

function skeletonHtml() {
  return `<div class="grid">${Array.from({ length: 6 }, () => '<article class="product skeleton-card"><div class="skeleton-art"></div><div class="skeleton-line"></div><div class="skeleton-line short"></div><div class="skeleton-line"></div></article>').join('')}</div>`;
}

/* ---------- render ---------- */

renderBrowse = function () {
  const data = shopView.data;
  const facets = facetsOf(data);
  const list = data ? data.items : [];
  const total = data ? Number(data.total) || 0 : 0;
  const heading = `<div class="shop-heading"><h1>好物集市<span class="small-caption">THE CAMPUS EDIT</span></h1><p class="muted">实物与虚拟闲置，支持面交、快递与线上交付。</p></div>`;
  const mobileSearch = `<form class="mobile-search" id="mobile-search" role="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" name="q" value="${escapeHTML(shopState.q)}" placeholder="搜索标题、描述或卖家" aria-label="搜索商品" autocomplete="off"><button type="submit">搜索</button></form>`;

  let result = '';
  if (shopView.loading) {
    result = skeletonHtml();
  } else if (shopView.error) {
    result = `<div class="panel empty catalog-empty"><h2>商品加载失败</h2><p>${escapeHTML(shopView.error)}</p><button class="secondary" id="shop-retry">重新加载</button></div>`;
  } else if (!list.length) {
    result = `<div class="panel empty catalog-empty"><h2>没有找到相关商品</h2><p>换个关键词，或放宽类型、价格与成色筛选。</p><button class="secondary" id="reset-shop-filters">清除筛选</button></div>`;
  } else {
    result = `<div class="grid">${list.map(cardHtml).join('')}</div>${paginationHtml(data)}`;
  }

  const summary = shopView.loading ? '正在加载…' : shopView.error ? '加载失败' : `共 ${total} 件商品${shopState.q ? ` · 搜索“${escapeHTML(shopState.q)}”` : ''}`;
  const sourceNote = data && data.source === 'demo' && location.protocol !== 'file:' && !/[?&]demo=1/.test(location.search)
    ? ' <span class="data-source-note">演示数据 · <button type="button" id="shop-retry-api">连接接口</button></span>'
    : '';
  app.innerHTML = `${heading}${mobileSearch}<div class="shop-layout">${filtersHtml(facets)}<section><div class="row catalog-toolbar"><span class="muted" aria-live="polite">${summary}${sourceNote}</span><label>排序 <select id="shop-sort"><option value="default" ${shopState.sort === 'default' ? 'selected' : ''}>默认排序</option><option value="newest" ${shopState.sort === 'newest' ? 'selected' : ''}>最新发布</option><option value="price_asc" ${shopState.sort === 'price_asc' ? 'selected' : ''}>价格从低到高</option><option value="price_desc" ${shopState.sort === 'price_desc' ? 'selected' : ''}>价格从高到低</option></select></label></div>${result}<p class="photo-note">照片仅作视觉示意，不代表实际在售商品。</p></section></div>`;
  syncSearchInputs();
};

/* ---------- loading ---------- */

async function loadCatalogue(options = {}) {
  const seq = ++shopView.seq;
  shopView.loading = true;
  shopView.error = null;
  renderBrowse();
  try {
    const data = await ShopData.list({ ...shopState });
    if (seq !== shopView.seq) return;
    if (data.totalPages && data.total > 0 && shopState.page > data.totalPages) {
      shopState.page = data.totalPages;
      writeUrlState();
      return loadCatalogue(options);
    }
    shopView.data = data;
    shopView.loading = false;
    if ((location.hash.slice(1) || 'browse') !== 'browse') return;
    renderBrowse();
    window.showQueryTiming(data.ms, '商品搜索耗时');
    if (options.scroll) {
      requestAnimationFrame(() => document.querySelector('.shop-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  } catch (err) {
    if (seq !== shopView.seq) return;
    shopView.loading = false;
    shopView.error = err && err.message ? err.message : '网络异常，请稍后再试。';
    renderBrowse();
  }
}

function resetShop() {
  Object.assign(shopState, { q: '', category: 'all', type: 'all', fulfill: 'all', condition: 'all', min: null, max: null, sort: 'default', page: 1 });
  writeUrlState();
  syncSearchInputs();
  loadCatalogue();
}

/* ---------- events ---------- */

document.addEventListener('submit', e => {
  if (e.target.id !== 'nav-search' && e.target.id !== 'mobile-search') return;
  e.preventDefault();
  shopState.q = (e.target.querySelector('input').value || '').trim();
  shopState.page = 1;
  writeUrlState();
  syncSearchInputs();
  if ((location.hash.slice(1) || 'browse') !== 'browse') location.hash = 'browse';
  loadCatalogue();
});

document.addEventListener('change', e => {
  if (e.target.id === 'condition-filter') {
    applyShopState({ condition: e.target.value });
    return;
  }
  if (e.target.id === 'fulfill-filter') {
    applyShopState({ fulfill: e.target.value });
    return;
  }
  if (e.target.id === 'shop-sort') {
    applyShopState({ sort: e.target.value });
    return;
  }
  if (e.target.id === 'price-min' || e.target.id === 'price-max') {
    const raw = e.target.value.trim();
    const n = raw === '' ? null : Number(raw);
    applyShopState({ [e.target.id === 'price-min' ? 'min' : 'max']: Number.isFinite(n) ? n : null });
  }
});

document.addEventListener('click', e => {
  const category = e.target.closest('[data-shop-category]');
  if (category) { applyShopState({ category: category.dataset.shopCategory }); return; }
  const type = e.target.closest('[data-shop-type]');
  if (type) {
    const next = type.dataset.shopType;
    const patch = { type: next };
    if (next === 'virtual') {
      patch.condition = 'all';
      if (!['all', 'digital'].includes(shopState.fulfill)) patch.fulfill = 'all';
    } else if (next === 'physical' && shopState.fulfill === 'digital') {
      patch.fulfill = 'all';
    }
    applyShopState(patch);
    return;
  }
  const page = e.target.closest('[data-shop-page]');
  if (page && !page.disabled) {
    const n = Number(page.dataset.shopPage);
    if (Number.isFinite(n) && n >= 1) applyShopState({ page: n }, { resetPage: false, scroll: true });
    return;
  }
  if (e.target.closest('#clear-shop-filters') || e.target.closest('#reset-shop-filters')) {
    resetShop();
    return;
  }
  if (e.target.closest('#shop-retry')) {
    ShopData.retryApi();
    loadCatalogue();
    return;
  }
  if (e.target.closest('#shop-retry-api')) {
    ShopData.retryApi();
    loadCatalogue();
  }
});

window.addEventListener('popstate', () => {
  readUrlState();
  normalizeState();
  syncSearchInputs();
  loadCatalogue();
});

/* ---------- boot ---------- */

readUrlState();
normalizeState();
syncSearchInputs();
if (!shopStarted) {
  shopStarted = true;
  loadCatalogue();
}
