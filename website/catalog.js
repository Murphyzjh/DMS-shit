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

const FULFILL_LABELS = { all: 'All', meetup: 'Meetup', shipping: 'Shipping', digital: 'Online delivery' };

function huishiVisible(p) {
  return window.ShopData ? ShopData.visible(p) : !!p;
}

function huishiPad(n) { return String(n).padStart(2, '0'); }

function huishiBadges(p) {
  const out = [];
  if (p.reportStatus === 'pending') out.push('<span class="status-badge is-reported">Reported · Under review</span>');
  if (p.status === 'reserved') out.push('<span class="status-badge is-reserved">Reserved</span>');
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
  const file = location.pathname.split('/').pop() || 'index.php';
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

function categoriesHtml(facets) {
  const cats = facets.categories || [];
  return `<h2>Category</h2><button class="category ${shopState.category === 'all' ? 'chosen' : ''}" data-shop-category="all">All products</button>${cats.map(c => `<button class="category ${String(shopState.category) === String(c.id) ? 'chosen' : ''}" data-shop-category="${c.id}">${escapeHTML(c.name)}<span>${huishiPad(c.count)}</span></button>`).join('')}`;
}

function fulfillHtml(facets) {
  const allowed = shopState.type === 'virtual' ? ['all', 'digital'] : shopState.type === 'physical' ? ['all', 'meetup', 'shipping'] : ['all', 'meetup', 'shipping', 'digital'];
  return `<div class="filter-group fulfill-group"><h2>Delivery</h2><select id="fulfill-filter" aria-label="Filter by delivery">${allowed.map(value => `<option value="${value}" ${shopState.fulfill === value ? 'selected' : ''}>${value === 'all' ? 'All delivery methods' : FULFILL_LABELS[value]}</option>`).join('')}</select></div>`;
}

function conditionHtml(facets) {
  if (shopState.type === 'virtual') return '';
  const options = facets.conditions || [];
  return `<div class="filter-group"><h2>Condition</h2><select id="condition-filter" aria-label="Filter by condition"><option value="all">All conditions</option>${options.map(c => `<option value="${escapeHTML(c.value)}" ${shopState.condition === c.value ? 'selected' : ''}>${escapeHTML(c.value)} (${c.count})</option>`).join('')}</select><p class="filter-inline-note">Physical items only</p></div>`;
}

function filtersHtml(facets) {
  return `<aside class="filters">${categoriesHtml(facets)}${fulfillHtml(facets)}<div class="filter-group"><h2>Price range</h2><div class="price-range"><input id="price-min" type="number" min="0" step="1" inputmode="numeric" placeholder="Min" aria-label="Minimum price" value="${shopState.min ?? ''}"><span>–</span><input id="price-max" type="number" min="0" step="1" inputmode="numeric" placeholder="Max" aria-label="Maximum price" value="${shopState.max ?? ''}"></div></div>${conditionHtml(facets)}<button class="clear-filters" id="clear-shop-filters" type="button">Clear filters</button></aside>`;
}

/* ---------- cards / pagination ---------- */

function cardHtml(p) {
  const soldOut = p.status !== 'available' || p.stock <= 0;
  const stockText = p.stock > 1 ? `${p.stock} left` : 'Only 1';
  const metaRight = p.itemType === 'virtual' ? 'Online delivery' : p.fulfillment === 'shipping' ? 'Shipping available' : 'Meetup';
  const sellerName = escapeHTML(p.seller);
  const seller = p.sellerId ? `<a class="seller-profile-link" href="profile.php?id=${p.sellerId}">${sellerName}</a>` : sellerName;
  const place = p.fulfillment === 'meetup' && p.place ? ' · ' + escapeHTML(p.place) : '';
  const actions = account === 'guest' ? '' : `<button class="primary wide ${cart.includes(p.id) ? 'added' : ''}" data-add="${p.id}" ${soldOut ? 'disabled' : ''}>${soldOut ? 'Unavailable' : cart.includes(p.id) ? 'Added to cart ✓' : 'Add to cart +'}</button><button class="text wide buy-now" data-buy="${p.id}" ${soldOut ? 'disabled' : ''}>Buy now ↗</button>`;
  return `<article class="product"><button class="product-image-button" data-detail="${p.id}" aria-label="View ${escapeHTML(p.name)}">${art(p)}${huishiBadges(p)}<span class="image-action">View product ↗</span></button><div class="product-meta"><span>${escapeHTML(p.categoryName)}</span><span>${metaRight}</span></div><h3>${escapeHTML(p.name)}</h3><p class="product-seller">${seller}${place}</p><div class="row"><strong class="price">¥${p.price}</strong><span class="small-caption">${stockText}</span></div>${actions}</article>`;
}

function paginationHtml(data) {
  const totalPages = Math.max(1, Number(data.totalPages) || 1);
  const page = Number(data.page) || 1;
  if (totalPages <= 1) return '';
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, start + 4);
  const nums = [];
  for (let i = start; i <= end; i++) nums.push(`<button type="button" class="page-num ${i === page ? 'chosen' : ''}" data-shop-page="${i}" ${i === page ? 'aria-current="page"' : ''}>${i}</button>`);
  return `<nav class="catalog-pagination" aria-label="Product pagination"><button type="button" class="page-arrow" data-shop-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>← Previous</button>${nums.join('')}<button type="button" class="page-arrow" data-shop-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>Next →</button><span class="page-total">Products: ${data.total} · Page ${page} of ${totalPages}</span></nav>`;
}

function skeletonHtml() {
  return `<div class="grid">${Array.from({ length: 6 }, () => '<article class="product skeleton-card"><div class="skeleton-art"></div><div class="skeleton-line"></div><div class="skeleton-line short"></div><div class="skeleton-line"></div></article>').join('')}</div>`;
}

/* ---------- render ---------- */

renderBrowse = function () {
  document.querySelectorAll('nav a').forEach(link => link.classList.toggle('nav-active', link.hash === '#browse'));
  const data = shopView.data;
  const facets = facetsOf(data);
  const list = data ? data.items : [];
  const total = data ? Number(data.total) || 0 : 0;
  const heading = `<div class="shop-heading"><span class="section-numeral" aria-hidden="true">01</span><h1>Marketplace<span class="small-caption">THE CAMPUS EDIT</span></h1><p class="muted">Physical and virtual second-hand items, with meetup, shipping, or online delivery.</p></div>`;
  const mobileSearch = `<form class="mobile-search" id="mobile-search" role="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" name="q" value="${escapeHTML(shopState.q)}" placeholder="Search title, description, or seller" aria-label="Search products" autocomplete="off"><button type="submit">Search</button></form>`;

  let result = '';
  if (shopView.loading) {
    result = skeletonHtml();
    if (shopView.slow) {
      result += '<div class="panel empty catalog-empty" style="margin-top:18px"><h2>Still loading…</h2><p>The product request is taking longer than usual.</p><button class="secondary" id="shop-retry">Reload</button></div>';
    }
  } else if (shopView.error) {
    result = `<div class="panel empty catalog-empty"><h2>Couldn't load products</h2><p>${escapeHTML(shopView.error)}</p><button class="secondary" id="shop-retry">Reload</button></div>`;
  } else if (!list.length) {
    result = `<div class="panel empty catalog-empty"><h2>No products found</h2><p>Try another keyword, or loosen the type, price, and condition filters.</p><button class="secondary" id="reset-shop-filters">Clear filters</button></div>`;
  } else {
    result = `<div class="grid">${list.map(cardHtml).join('')}</div>${paginationHtml(data)}`;
  }

  const summary = shopView.loading ? 'Loading…' : shopView.error ? 'Load failed' : `Products: ${total}${shopState.q ? ` · Search “${escapeHTML(shopState.q)}”` : ''}`;
  const sourceNote = data && data.source === 'demo' && location.protocol !== 'file:' && !/[?&]demo=1/.test(location.search)
    ? ' <span class="data-source-note">Demo data · <button type="button" id="shop-retry-api">Connect API</button></span>'
    : '';
  app.innerHTML = `${heading}${mobileSearch}<div class="shop-layout">${filtersHtml(facets)}<section><div class="row catalog-toolbar"><span class="muted" aria-live="polite">${summary}${sourceNote}</span><label>Sort <select id="shop-sort"><option value="default" ${shopState.sort === 'default' ? 'selected' : ''}>Default</option><option value="newest" ${shopState.sort === 'newest' ? 'selected' : ''}>Newest</option><option value="price_asc" ${shopState.sort === 'price_asc' ? 'selected' : ''}>Price: low to high</option><option value="price_desc" ${shopState.sort === 'price_desc' ? 'selected' : ''}>Price: high to low</option></select></label></div>${result}<p class="photo-note">Photos are for illustration only and may not show the actual item on sale.</p></section></div>`;
  syncSearchInputs();
};

/* ---------- loading ---------- */

let catalogueRequest = null;
let catalogueRequestKey = '';

async function loadCatalogue(options = {}) {
  if ((location.hash.slice(1) || 'browse') !== 'browse') return;
  const key = JSON.stringify(shopState);
  if (catalogueRequest && catalogueRequestKey === key) return catalogueRequest;
  const request = runCatalogueLoad(options);
  catalogueRequest = request;
  catalogueRequestKey = key;
  try {
    return await request;
  } finally {
    if (catalogueRequest === request) {
      catalogueRequest = null;
      catalogueRequestKey = '';
    }
  }
}

async function runCatalogueLoad(options = {}) {
  const seq = ++shopView.seq;
  shopView.loading = true;
  shopView.error = null;
  shopView.slow = false;
  renderBrowse();
  const slowTimer = setTimeout(() => {
    if (seq !== shopView.seq || !shopView.loading) return;
    shopView.slow = true;
    if ((location.hash.slice(1) || 'browse') === 'browse') renderBrowse();
  }, 4000);
  try {
    const data = await Promise.race([
      ShopData.list({ ...shopState }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Product request timed out. Please reload.')), 12000))
    ]);
    clearTimeout(slowTimer);
    if (seq !== shopView.seq) return;
    if (data.totalPages && data.total > 0 && shopState.page > data.totalPages) {
      shopState.page = data.totalPages;
      writeUrlState();
      return runCatalogueLoad(options);
    }
    shopView.data = data;
    shopView.loading = false;
    shopView.slow = false;
    if ((location.hash.slice(1) || 'browse') !== 'browse') return;
    renderBrowse();
    window.showQueryTiming(data.ms, 'Product search time');
    if (options.scroll) {
      requestAnimationFrame(() => document.querySelector('.shop-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  } catch (err) {
    clearTimeout(slowTimer);
    if (seq !== shopView.seq) return;
    shopView.loading = false;
    shopView.slow = false;
    shopView.error = err && err.message ? err.message : 'Network error. Please try again later.';
    // If the user already moved to cart/orders, do not paint the catalogue back.
    if ((location.hash.slice(1) || 'browse') === 'browse') renderBrowse();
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
  const hoverCategory = e.target.closest('[data-hover-category]');
  if (hoverCategory) {
    e.preventDefault();
    if ((location.hash.slice(1) || 'browse') !== 'browse') location.hash = 'browse';
    applyShopState({ category: hoverCategory.dataset.hoverCategory });
    const group = hoverCategory.closest('.nav-hover');
    group?.classList.remove('is-open');
    group?.querySelector('.nav-hover-trigger')?.setAttribute('aria-expanded', 'false');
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

/* Discover menu: click to open, click outside / Esc / choosing a category to close.
   (The old version opened on hover, which closed again when the pointer crossed the gap.) */
document.querySelectorAll('.nav-hover').forEach(group => {
  const trigger = group.querySelector('.nav-hover-trigger');
  if (!trigger) return;
  const setOpen = open => {
    group.classList.toggle('is-open', open);
    trigger.setAttribute('aria-expanded', String(open));
  };
  trigger.addEventListener('click', event => {
    event.preventDefault();
    setOpen(!group.classList.contains('is-open'));
  });
  group.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      setOpen(false);
      trigger.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!group.contains(event.target)) setOpen(false);
  });
});

window.addEventListener('popstate', () => {
  readUrlState();
  normalizeState();
  syncSearchInputs();
  loadCatalogue();
});

window.addEventListener('hashchange', () => {
  if ((location.hash.slice(1) || 'browse') === 'browse') loadCatalogue();
});

/* Browsers may restore the home page from the back/forward cache after
   returning from My orders. Reload the catalogue in that case so the
   loading skeleton cannot become a permanent state. */
window.addEventListener('pageshow', event => {
  if (event.persisted && (!shopView.data || shopView.loading || shopView.error)
      && (location.hash.slice(1) || 'browse') === 'browse') loadCatalogue();
});

/* ---------- boot ---------- */

readUrlState();
normalizeState();
syncSearchInputs();
if (!shopStarted) {
  shopStarted = true;
  loadCatalogue();
}


