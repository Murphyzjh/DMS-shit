/* Product detail: read-only fetch, gallery, status, report entry and buy-to-cart.
   Loaded after experience.js because it replaces renderProduct. */
const reportReasons = [
  ['prohibited', '违禁或危险物品'],
  ['fake', '虚假描述或图片'],
  ['fraud', '价格欺诈'],
  ['other', '其他原因']
];
const FULFILL_TEXT = {
  meetup: '校园面交',
  shipping: '快递配送',
  digital: '线上交付'
};
let reportProduct = null;
let detailSeq = 0;
let galleryImages = [];
let galleryIndex = 0;

const reportDialog = document.createElement('dialog');
reportDialog.className = 'report-dialog';
reportDialog.setAttribute('aria-labelledby', 'report-title');
document.body.append(reportDialog);

/* Demo session: the header shows 林, so treat the static preview as logged in.
   PHP entry sets body[data-account]: "guest" must log in, other values are users.
   Set window.HUISHI_USER = null to force the logged-out hint in the static preview. */
function huishiUser() {
  if (window.HUISHI_USER === null) return null;
  if (window.HUISHI_USER) return window.HUISHI_USER;
  const account = document.body.dataset.account;
  if (account === 'guest') return null;
  if (account) {
    const name = document.querySelector('.account-name')?.textContent?.trim() || '我';
    return { name };
  }
  return { name: '林同学' };
}

function huishiStatusBadges(p) {
  const out = [];
  out.push(p.status === 'reserved'
    ? '<span class="status-badge is-reserved">已预订</span>'
    : '<span class="status-badge is-available">在售</span>');
  if (p.reportStatus === 'pending') out.push('<span class="status-badge is-reported">被举报 · 待审核</span>');
  return out.join('');
}

function huishiReportButton(p) {
  if (!window.HUISHI_BOOT?.api) return "";
  if (document.body.dataset.accountRole !== 'normal user') {
    return '<span>请用普通用户账号举报商品。</span>';
  }
  if (p.sellerId === Number(document.body.dataset.account)) {
    return '<span>不能举报自己发布的商品。</span>';
  }
  return `<button type="button" class="report-link" data-report="${p.id}">举报该商品</button>`;
}

function huishiReportForm(p) {
  const meta = [p.categoryName, p.condition || (p.itemType === 'virtual' ? '虚拟物品' : FULFILL_TEXT[p.fulfillment]), '¥' + p.price].filter(Boolean).join(' · ');
  return `<form id="report-form" class="report-form"><div class="report-head"><div><h2 id="report-title">举报商品</h2><p>请选择举报原因，管理员会尽快审核。</p></div><button class="report-close" type="button" data-close-report aria-label="关闭举报窗口">×</button></div><div class="report-product"><span class="seller-avatar">${escapeHTML((p.seller || '?')[0])}</span><div><strong>${escapeHTML(p.name)}</strong><p>${escapeHTML(meta)}</p></div></div><div class="report-reasons">${reportReasons.map(([v, t], i) => `<label class="report-reason"><input type="radio" name="reason" value="${v}" ${i === 0 ? 'checked' : ''}>${t}</label>`).join('')}</div><label class="report-note">补充说明（选填）<textarea name="detail" maxlength="200" placeholder="请描述具体问题，便于管理员判断。"></textarea></label><div class="report-actions"><button class="secondary" type="button" data-close-report>取消</button><button class="primary" type="submit">提交举报</button></div></form>`;
}

function huishiOpenReport(p) {
  if (!huishiUser()) {
    toast('请先登录后再举报');
    return;
  }
  reportProduct = p;
  reportDialog.innerHTML = huishiReportForm(p);
  if (!reportDialog.open) reportDialog.showModal();
}

async function huishiSubmitReport(p, reason, detail, form) {
  const boot = window.HUISHI_BOOT;
  if (!boot?.api) return;
  const submit = form.querySelector('[type="submit"]');
  if (submit.disabled) return;
  submit.disabled = true;
  form.querySelector(".report-error")?.remove();
  try {
    const response = await fetch("api/report.php", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRF": boot.csrf },
      body: JSON.stringify({ product_id: p.id, reason, detail }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || "举报提交失败，请重试。");
    p.reportStatus = "pending";
    if (form.isConnected && reportDialog.open) reportDialog.close();
    toast("举报已提交，等待管理员审核");
    ShopData.remember(p);
    if (location.hash.slice(1) === "product-" + p.id) {
      showUnavailable(true);
    }
    window.showQueryTiming(data.ms, "提交举报 SQL 耗时", 1000);
  } catch (error) {
    const message = document.createElement("p");
    message.className = "report-error";
    message.setAttribute("role", "alert");
    message.textContent = error.message || "举报提交失败，请重试。";
    form.querySelector(".report-actions").before(message);
  } finally {
    submit.disabled = false;
  }
}

function galleryMarkup(p) {
  const images = (p.images && p.images.length ? [...p.images] : [{ path: p.image, isCover: true, sortOrder: 0 }])
    .sort((a, b) => Number(b.isCover) - Number(a.isCover) || a.sortOrder - b.sortOrder);
  galleryImages = images.map(img => img.path || p.image);
  galleryIndex = 0;
  const thumbs = galleryImages.length > 1
    ? `<div class="gallery-thumbs" aria-label="商品图片">${galleryImages.map((src, i) => `<button type="button" class="gallery-thumb ${i === 0 ? 'chosen' : ''}" data-gallery-index="${i}" aria-label="查看第 ${i + 1} 张图片"><img src="${escapeHTML(src)}" alt=""></button>`).join('')}</div>`
    : '';
  return `<div class="detail-gallery"><button class="detail-photo" data-gallery-zoom aria-label="放大查看${escapeHTML(p.name)}"><img id="gallery-main" src="${escapeHTML(galleryImages[0])}" alt="${escapeHTML(p.name)}图片"><span class="zoom-label">＋ 放大查看</span></button><div class="gallery-meta"><span id="gallery-count">01 / ${String(galleryImages.length).padStart(2, '0')}</span><span>${p.itemType === 'virtual' ? '虚拟商品示意图' : '商品图片 · 以实际交付为准'}</span></div>${thumbs}</div>`;
}

function deliveryMarkup(p) {
  if (p.fulfillment === 'digital') {
    return `<div class="detail-delivery"><span class="delivery-symbol">⌁</span><div><strong>线上交付 · 无需面交</strong><p>付款后由卖家通过站内消息发送下载链接或兑换方式。</p></div></div>`;
  }
  if (p.fulfillment === 'shipping') {
    return `<div class="detail-delivery"><span class="delivery-symbol">↗</span><div><strong>快递配送</strong><p>运费与包装方式请在提交订单前与卖家确认。</p></div></div>`;
  }
  return `<div class="detail-delivery"><span class="delivery-symbol">↔</span><div><strong>校园面交 · 免运费</strong><p>${p.place ? '面交地点：' + escapeHTML(p.place) : '下单时填写联系信息和约定地点。'}</p></div></div>`;
}

function detailFacts(p) {
  const rows = [['分类', p.categoryName || '其他'], ['交付方式', FULFILL_TEXT[p.fulfillment] || '面交']];
  if (p.itemType !== 'virtual' && p.condition) rows.push(['成色', p.condition]);
  rows.push(['数量', p.stock > 1 ? `剩余 ${p.stock} 件` : '仅 1 件']);
  return rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHTML(v)}</dd></div>`).join('');
}

function renderDetail(p) {
  const title = escapeHTML(p.name);
  const sellerName = escapeHTML(p.seller);
  const seller = p.sellerId ? `<a class="seller-profile-link" href="profile.php?id=${p.sellerId}">${sellerName}</a>` : sellerName;
  const conditionLine = p.itemType === 'virtual' ? '虚拟物品 · 线上交付' : `${p.condition || '成色未标注'} · ${FULFILL_TEXT[p.fulfillment] || '面交'}`;
  const stockLine = p.stock > 1 ? `剩余 ${p.stock} 件` : '仅 1 件';
  const unavailable = p.status !== 'available' || p.stock <= 0;
  const buyLabel = p.status === 'reserved' ? '已预订' : unavailable ? '暂不可购买' : '立即购买';
  const hint = p.itemType === 'virtual'
    ? '虚拟商品不预留；付款后按卖家说明交付，请先确认兑换或下载方式。'
    : '加入购物车不预留商品，付款前请确认可售状态。';
  const signedIn = huishiUser();
  const report = signedIn ? huishiReportButton(p) : '';
  const actions = signedIn ? `<div class="detail-buy"><button class="primary" data-buy-to-cart="${p.id}" ${unavailable ? 'disabled' : ''}>${buyLabel} <span>↗</span></button><button class="secondary" data-add="${p.id}" ${unavailable ? 'disabled' : ''}>${cart.includes(p.id) ? '查看购物袋' : '加入购物车 +'}</button></div><p class="detail-hint">${hint}</p>${report ? `<div class="detail-support">${report}<span>举报信息仅用于平台审核。</span></div>` : ""}` : '<div class="detail-buy"><a class="secondary" href="login.php">登录后购买或举报</a></div>';
  document.body.dataset.page = 'product';
  app.innerHTML = `<div class="product-breadcrumb"><a href="#browse">好物集市</a><span>/</span><span>${escapeHTML(p.categoryName || '其他')}</span><span>/</span><span>${title}</span></div><div class="product-detail">${galleryMarkup(p)}<section class="detail-content"><div class="detail-kicker">${escapeHTML(p.categoryName || 'CAMPUS EDIT')}<span>${p.itemType === 'virtual' ? '无需面交' : '校园交易'}</span></div><h1>${title}</h1><div class="detail-price"><strong>¥${p.price}</strong><span>${escapeHTML(conditionLine)}</span></div><div class="detail-tags">${huishiStatusBadges(p)}</div><div class="detail-seller"><span class="seller-avatar">${escapeHTML((p.seller || '?')[0])}</span><div><strong>${seller}</strong><p>${p.fulfillment === 'meetup' && p.place ? escapeHTML(p.place) : '校园卖家'}</p></div><span>卖家</span></div><p class="detail-description">${escapeHTML(p.description || '')}</p><dl class="detail-facts">${detailFacts(p)}</dl>${actions}<div class="detail-section"><h2>交付与验货</h2><p>${escapeHTML(p.note || (p.itemType === 'virtual' ? '请与卖家确认交付方式后再下单。' : '检查商品状态后，再确认交付。'))}</p>${deliveryMarkup(p)}</div><details class="detail-disclosure"><summary>关于这个商品</summary><p>商品信息由卖家发布，图片仅作展示；交易前请与卖家核实具体状态。</p></details></section></div><div class="detail-end"><span>HUISHI / SECONDHAND CAMPUS</span><a href="#browse">继续浏览其他闲置 ↗</a></div>`;
  app.querySelector('[data-report]')?.addEventListener('click', () => huishiOpenReport(p));
  updateGallery();
}

function updateGallery() {
  const main = document.querySelector('#gallery-main');
  if (main && galleryImages[galleryIndex]) main.src = galleryImages[galleryIndex];
  const count = document.querySelector('#gallery-count');
  if (count) count.textContent = `${String(galleryIndex + 1).padStart(2, '0')} / ${String(galleryImages.length).padStart(2, '0')}`;
  document.querySelectorAll('[data-gallery-index]').forEach(btn => btn.classList.toggle('chosen', Number(btn.dataset.galleryIndex) === galleryIndex));
}

function showDetailSkeleton() {
  document.body.dataset.page = 'product';
  app.innerHTML = `<div class="product-breadcrumb"><a href="#browse">好物集市</a><span>/</span><span>商品详情</span></div><div class="product-detail"><div class="detail-gallery"><div class="skeleton-art detail-skeleton"></div></div><section class="detail-content"><div class="skeleton-line short"></div><div class="skeleton-line title-skeleton"></div><div class="skeleton-line price-skeleton"></div><div class="skeleton-line"></div><div class="skeleton-line"></div></section></div>`;
}

function showUnavailable(reported = false) {
  const title = reported ? '举报已提交' : '商品不存在或已下架';
  const message = reported ? '商品已暂时隐藏，审核进度可在「我的举报」查看。' : '该商品当前无法公开查看。';
  const reports = reported ? '<a class="secondary" href="#reports">我的举报</a>' : '';
  app.innerHTML = `<div class="panel empty catalog-empty"><h1>${title}</h1><p>${message}</p><div class="detail-result-actions">${reports}<a class="primary" href="#browse">返回集市</a></div></div>`;
}

renderProduct = function (id) {
  const seq = ++detailSeq;
  showDetailSkeleton();
  ShopData.detail(id).then(p => {
    if (seq !== detailSeq) return;
    if ((location.hash.slice(1) || '') !== 'product-' + id) return;
    if (!p || !ShopData.visible(p)) { showUnavailable(); return; }
    renderDetail(p);
    window.showQueryTiming(p.queryMs, '商品查询耗时');
  }).catch(err => {
    if (seq !== detailSeq) return;
    if ((location.hash.slice(1) || '') !== 'product-' + id) return;
    console.warn('Product detail failed:', err);
    const p = window.HUISHI_BOOT ? null : products.find(item => item.id === Number(id));
    if (p && ShopData.visible(p)) renderDetail(p); else showUnavailable();
  });
};

/* Gallery thumbnails and image zoom. */
document.addEventListener('click', e => {
  const thumb = e.target.closest('[data-gallery-index]');
  if (thumb) {
    galleryIndex = Number(thumb.dataset.galleryIndex) || 0;
    updateGallery();
    return;
  }
  const zoomButton = e.target.closest('[data-gallery-zoom]');
  if (zoomButton && typeof zoom !== 'undefined') {
    const src = galleryImages[galleryIndex] || '';
    zoom.innerHTML = `<button class="close-icon" data-close-zoom aria-label="关闭图片预览">×</button><img src="${escapeHTML(src)}" alt="商品图片放大预览"><p>图片预览</p>`;
    if (!zoom.open) zoom.showModal();
  }
});

/* Report form submit + report dialog close. */
reportDialog.addEventListener('submit', e => {
  if (e.target.id !== 'report-form') return;
  e.preventDefault();
  if (!reportProduct) return;
  const data = new FormData(e.target);
  void huishiSubmitReport(reportProduct, String(data.get('reason') || 'other'), String(data.get('detail') || '').trim(), e.target);
});
reportDialog.addEventListener('click', e => {
  if (e.target === reportDialog) reportDialog.close();
});

document.addEventListener('click', e => {
  const buy = e.target.closest('[data-buy-to-cart]');
  if (buy) {
    const target = products.find(p => p.id === Number(buy.dataset.buyToCart));
    if (!target || !ShopData.visible(target)) { toast('该商品已不可购买'); return; }
    if (target.status !== 'available' || target.stock <= 0) { toast('该商品暂不可购买'); return; }
    const existed = cart.includes(target.id);
    if (!existed) { cart.push(target.id); selected.add(target.id); save(); }
    location.hash = 'cart';
    toast(existed ? '该商品已在购物车中' : '已加入购物车，请在购物车中结算');
    return;
  }
  if (e.target.closest('[data-close-report]')) {
    if (reportDialog.open) reportDialog.close();
  }
});

/* Descriptions live in experience.js; expose them to keyword search once it loads. */
products.forEach(p => {
  const d = detailsByType[p.type];
  if (d && !p.description) p.description = d.description;
});

/* Initial render already happened in experience.js; refresh it with this layer. */
const initialRoute = location.hash.slice(1) || 'browse';
if (initialRoute.startsWith('product-')) renderProduct(Number(initialRoute.split('-')[1]));
