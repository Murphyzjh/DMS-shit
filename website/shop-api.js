/* Read-only catalogue adapter.
   Tries api/products.php + api/product.php when the page is served over HTTP.
   Falls back to the local demo rows on file:// or when the API is unavailable,
   so the static prototype keeps working before the database is connected. */
(function () {
  const CFG = window.HUISHI_CONFIG = Object.assign({
    apiBase: 'api',
    pageSize: 12,
    allowFallback: !window.HUISHI_BOOT
  }, window.HUISHI_CONFIG || {});

  const apiState = { live: false, unavailable: false, warned: false };
  const detailCache = new Map();

  function imageUrl(path) {
    if (!path) return 'assets/demo-placeholder.svg';
    if (/^(https?:|data:|blob:|\/)/.test(path)) return path;
    const clean = String(path).replace(/\\/g, '/').replace(/^\.?\//, '');
    if (clean.indexOf('assets/') === 0) return clean;
    return clean.includes('/') ? clean : 'assets/' + clean;
  }

  function inferType(raw, categoryName, itemType) {
    if (raw.type) return raw.type;
    if (itemType === 'virtual' || itemType === 'digital') return 'digital';
    const name = String(categoryName || '').toLowerCase();
    if (/book|textbook/i.test(name)) return 'books';
    if (/dorm|home|living/i.test(name)) return 'lamp';
    if (/digital|electronic|audio/i.test(name)) return 'headphones';
    if (/cloth|apparel|fashion|wear|shoe/i.test(name)) return 'fashion';
    if (/sport|outdoor|fitness|yoga/i.test(name)) return 'sports';
    return 'books';
  }

  function normalizeProduct(raw) {
    const images = Array.isArray(raw.images)
      ? raw.images.map((img, i) => ({
          path: imageUrl(img.path || img.image_path || img),
          isCover: !!(img.isCover ?? img.is_cover),
          sortOrder: Number(img.sortOrder ?? img.sort_order ?? i)
        }))
      : [];
    const id = Number(raw.id ?? raw.product_id);
    const categoryName = raw.categoryName ?? raw.category_name ?? 'Other';
    const itemType = raw.itemType ?? raw.item_type ?? 'physical';
    return {
      id,
      name: raw.name ?? raw.title ?? 'Untitled product',
      price: Number(raw.price) || 0,
      description: raw.description || '',
      seller: raw.seller ?? raw.seller_name ?? raw.nickname ?? 'Seller',
      sellerId: Number(raw.sellerId) || null,
      place: raw.place ?? raw.meetup_area ?? '',
      condition: raw.condition ?? '',
      type: inferType(raw, categoryName, itemType),
      categoryId: raw.categoryId ?? raw.category_id ?? 0,
      categoryName,
      itemType,
      fulfillment: raw.fulfillment ?? (raw.requires_shipping ? 'shipping' : 'meetup'),
      stock: Number(raw.stock ?? raw.quantity ?? 1),
      status: raw.status || 'available',
      reportStatus: raw.reportStatus ?? (Number(raw.pending_reports) > 0 ? 'pending' : 'none'),
      createdAt: raw.createdAt ?? raw.created_at ?? null,
      image: imageUrl(raw.image || raw.cover_path || images.find(i => i.isCover)?.path || images[0]?.path),
      images,
      note: raw.note || ''
    };
  }

  /* Demo rows are the three storefront items plus two virtual examples. */
  const demoMeta = {
    1: { categoryId: 1, categoryName: 'Digital', itemType: 'physical', fulfillment: 'meetup', stock: 1, image: 'assets/headphones-cutout.png', note: 'Check the ear pads, buttons, and connection before confirming the handover.' },
    2: { categoryId: 2, categoryName: 'Books', itemType: 'physical', fulfillment: 'shipping', stock: 1, image: 'assets/books-cutout.png', note: 'Shipping supported; confirm the cost and packaging with the seller before trading.' },
    3: { categoryId: 3, categoryName: 'Lifestyle', itemType: 'physical', fulfillment: 'meetup', stock: 1, image: 'assets/lamp-cutout.png', note: 'Plug it in at meetup to confirm the lamp works.' }
  };
  products.forEach(p => Object.assign(p, normalizeProduct(Object.assign({}, p, demoMeta[p.id] || {}))));

  const demoVirtual = [
    {
      id: 4, name: 'IELTS speaking question bank PDF', seller: 'A Cheng', place: '', price: 15,
      condition: '', type: 'digital', categoryId: 4, categoryName: 'Virtual items',
      itemType: 'virtual', fulfillment: 'digital', stock: 12, status: 'available',
      reportStatus: 'none', image: 'assets/demo-digital-notes.svg',
      description: 'A compiled 2026 autumn speaking question bank with high-frequency Part 1–3 questions and sample answers. A download link is sent after payment; downloads can be repeated.',
      note: 'After payment, the seller sends the download link via site messages; no meetup needed.'
    },
    {
      id: 5, name: 'Video membership monthly card', seller: 'Xiao Lin Bookshelf', place: '', price: 25,
      condition: '', type: 'digital', categoryId: 4, categoryName: 'Virtual items',
      itemType: 'virtual', fulfillment: 'digital', stock: 1, status: 'available',
      reportStatus: 'none', image: 'assets/demo-digital-card.svg',
      description: 'A 30-day membership redemption code, valid only for new users or accounts that have never subscribed. The redemption method is sent after ordering.',
      note: 'The code is a one-time virtual item and cannot be returned once sent. Check your account status before buying.'
    }
  ];
  demoVirtual.forEach(row => {
    const item = normalizeProduct(row);
    if (!products.some(p => p.id === item.id)) products.push(item);
  });

  function visible(p) {
    if (!p) return false;
    return p.status === 'available' && !['pending', 'approved', 'removed'].includes(p.reportStatus);
  }

  function matches(p, f, ignore) {
    const q = String(f.q || '').trim().toLowerCase();
    if (q) {
      const hay = [p.name, p.description, p.seller, p.place, p.condition, p.categoryName].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (ignore !== 'category' && f.category && String(f.category) !== 'all' && String(p.categoryId) !== String(f.category)) return false;
    if (ignore !== 'type' && f.type && f.type !== 'all' && p.itemType !== f.type) return false;
    if (ignore !== 'fulfill' && f.fulfill && f.fulfill !== 'all' && p.fulfillment !== f.fulfill) return false;
    if (ignore !== 'condition' && f.condition && f.condition !== 'all' && p.condition !== f.condition) return false;
    if (f.min != null && f.min !== '' && p.price < Number(f.min)) return false;
    if (f.max != null && f.max !== '' && p.price > Number(f.max)) return false;
    return true;
  }

  function sortDemo(list, sort) {
    const out = [...list];
    if (sort === 'price_asc') out.sort((a, b) => a.price - b.price);
    else if (sort === 'price_desc') out.sort((a, b) => b.price - a.price);
    else out.sort((a, b) => b.id - a.id);
    return out;
  }

  function facets(list, f) {
    const categories = new Map();
    const types = new Map();
    const fulfills = new Map();
    const conditions = new Map();
    list.filter(p => visible(p)).forEach(p => {
      if (matches(p, f, 'category')) categories.set(p.categoryId, { id: p.categoryId, name: p.categoryName, count: (categories.get(p.categoryId)?.count || 0) + 1 });
      if (matches(p, f, 'type')) types.set(p.itemType, (types.get(p.itemType) || 0) + 1);
      if (matches(p, f, 'fulfill')) fulfills.set(p.fulfillment, (fulfills.get(p.fulfillment) || 0) + 1);
      if (matches(p, f, 'condition') && p.condition) conditions.set(p.condition, (conditions.get(p.condition) || 0) + 1);
    });
    return {
      categories: [...categories.values()].sort((a, b) => String(a.id).localeCompare(String(b.id))),
      types: [...types.entries()].map(([value, count]) => ({ value, count })),
      fulfillments: [...fulfills.entries()].map(([value, count]) => ({ value, count })),
      conditions: [...conditions.entries()].map(([value, count]) => ({ value, count })),
      price: {
        min: list.filter(visible).reduce((n, p) => Math.min(n, p.price), Infinity),
        max: list.filter(visible).reduce((n, p) => Math.max(n, p.price), 0)
      }
    };
  }

  function demoList(f) {
    const page = Math.max(1, Number(f.page) || 1);
    const pageSize = Math.max(1, Number(f.pageSize) || CFG.pageSize);
    const all = products.filter(visible);
    const matched = sortDemo(all.filter(p => matches(p, f)), f.sort || 'default');
    return {
      ok: true,
      items: matched.slice((page - 1) * pageSize, page * pageSize),
      total: matched.length,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(matched.length / pageSize)),
      facets: facets(all, f),
      source: 'demo'
    };
  }

  function canUseApi() {
    const demo = /[?&]demo=1/.test(location.search) && !window.HUISHI_BOOT;
    return !!CFG.apiBase && location.protocol !== 'file:' && !demo && !apiState.unavailable;
  }

  async function apiGet(file, params) {
    const base = String(CFG.apiBase).replace(/\/$/, '') + '/' + file;
    const url = new URL(base, location.href);
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v != null && v !== '') url.searchParams.set(k, v);
    });
    const res = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (data && data.ok === false) throw new Error(data.error || 'API error');
    return data;
  }

  function mergeProduct(item) {
    const i = products.findIndex(p => p.id === item.id);
    if (i >= 0) products[i] = item; else products.push(item);
  }

  function adoptLive(items) {
    const firstLive = !apiState.live;
    if (firstLive) {
      apiState.live = true;
      detailCache.clear();
      products.length = 0;
      // The static offline.html (no PHP account) starts with the three demo cart
      // rows; drop them once real catalogue data is in use.
      if (typeof account === 'undefined') {
        try { cart = []; selected = new Set(); save(); } catch (err) { /* cart module not ready */ }
      }
    }
    items.forEach(mergeProduct);
    if (firstLive) document.dispatchEvent(new CustomEvent('huishi:catalogue-live'));
  }

  async function list(params) {
    if (canUseApi()) {
      try {
        const data = await apiGet('products.php', params);
        const items = (data.items || []).map(normalizeProduct);
        adoptLive(items);
        return {
          ok: true,
          items,
          ms: data.ms,
          total: Number(data.total) || items.length,
          page: Number(data.page) || 1,
          pageSize: Number(data.pageSize) || CFG.pageSize,
          totalPages: Number(data.totalPages) || Math.max(1, Math.ceil((Number(data.total) || 0) / CFG.pageSize)),
          facets: data.facets || { categories: [], types: [], fulfillments: [], conditions: [], price: { min: 0, max: 0 } },
          source: 'api'
        };
      } catch (err) {
        if (!CFG.allowFallback) throw err;
        apiState.unavailable = true;
        if (!apiState.warned) console.warn('Catalogue API unavailable, using demo data:', err);
        apiState.warned = true;
      }
    }
    return demoList(params);
  }

  async function detail(id) {
    const numeric = Number(id);
    if (canUseApi()) {
      try {
        const data = await apiGet('product.php', { id: numeric });
        const item = normalizeProduct(data.item || data);
        item.queryMs = data.ms;
        mergeProduct(item);
        detailCache.set(numeric, item);
        return item;
      } catch (err) {
        if (!CFG.allowFallback) throw err;
        apiState.unavailable = true;
        if (!apiState.warned) console.warn('Product API unavailable, using demo data:', err);
        apiState.warned = true;
      }
    }
    if (detailCache.has(numeric)) return detailCache.get(numeric);
    const item = products.find(p => p.id === numeric) || null;
    if (item) detailCache.set(numeric, item);
    return item;
  }

  function remember(item) {
    const normalized = normalizeProduct(item);
    mergeProduct(normalized);
    detailCache.set(normalized.id, normalized);
    return normalized;
  }

  window.ShopData = {
    list,
    detail,
    remember,
    normalizeProduct,
    imageUrl,
    visible,
    isLive: () => apiState.live,
    isFallback: () => !apiState.live,
    retryApi: () => { apiState.unavailable = false; }
  };
})();

/* Broken image paths from the database fall back to the neutral placeholder. */
document.addEventListener('error', event => {
  const img = event.target;
  if (!img || img.tagName !== 'IMG' || img.dataset.fallback === '1') return;
  img.dataset.fallback = '1';
  img.src = 'assets/demo-placeholder.svg';
}, true);
