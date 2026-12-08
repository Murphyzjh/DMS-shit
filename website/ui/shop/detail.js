/* Product detail: read-only fetch, gallery, status, report entry and buy-to-cart.
   Loaded after experience.js because it replaces renderProduct. */
const reportReasons = [
  ['prohibited', 'Prohibited or dangerous item'],
  ['fake', 'False description or photos'],
  ['fraud', 'Price fraud'],
  ['other', 'Other reason']
];
const FULFILL_TEXT = {
  meetup: 'Campus meetup',
  shipping: 'Shipping',
  digital: 'Online delivery'
};
let reportProduct = null;
let detailSeq = 0;
let galleryImages = [];
let galleryIndex = 0;

const reportDialog = document.createElement('dialog');
reportDialog.className = 'report-dialog';
reportDialog.setAttribute('aria-labelledby', 'report-title');
document.body.append(reportDialog);

/* Demo session: the header shows a placeholder avatar, so the static preview counts as logged in.
   PHP entry sets body[data-account]: "guest" must log in, other values are users.
   Set window.HUISHI_USER = null to force the logged-out hint in the static preview. */
function huishiUser() {
  if (window.HUISHI_USER === null) return null;
  if (window.HUISHI_USER) return window.HUISHI_USER;
  const account = document.body.dataset.account;
  if (account === 'guest') return null;
  if (account) {
    const name = document.querySelector('.account-name')?.textContent?.trim() || 'Me';
    return { name };
  }
  return { name: 'Student Lin' };
}

function huishiStatusBadges(p) {
  const out = [];
  out.push(p.status === 'reserved'
    ? '<span class="status-badge is-reserved">Reserved</span>'
    : '<span class="status-badge is-available">For sale</span>');
  if (p.reportStatus === 'pending') out.push('<span class="status-badge is-reported">Reported · Under review</span>');
  return out.join('');
}

function huishiReportButton(p) {
  if (!window.HUISHI_BOOT?.api) return "";
  if (document.body.dataset.accountRole !== 'normal user') {
    return '<span>Please report products with a regular user account.</span>';
  }
  if (p.sellerId === Number(document.body.dataset.account)) {
    return '<span>You cannot report your own product.</span>';
  }
  return `<button type="button" class="report-link" data-report="${p.id}">Report product</button>`;
}

function huishiReportForm(p) {
  const meta = [p.categoryName, p.condition || (p.itemType === 'virtual' ? 'Virtual item' : FULFILL_TEXT[p.fulfillment]), '¥' + p.price].filter(Boolean).join(' · ');
  return `<form id="report-form" class="report-form"><div class="report-head"><div><h2 id="report-title">Report product</h2><p>Choose a reason; an administrator will review it soon.</p></div><button class="report-close" type="button" data-close-report aria-label="Close report dialog">×</button></div><div class="report-product"><span class="seller-avatar">${escapeHTML((p.seller || '?')[0])}</span><div><strong>${escapeHTML(p.name)}</strong><p>${escapeHTML(meta)}</p></div></div><div class="report-reasons">${reportReasons.map(([v, t], i) => `<label class="report-reason"><input type="radio" name="reason" value="${v}" ${i === 0 ? 'checked' : ''}>${t}</label>`).join('')}</div><label class="report-note">Additional details (optional)<textarea name="detail" maxlength="200" placeholder="Describe the issue so the administrator can assess it."></textarea></label><div class="report-actions"><button class="secondary" type="button" data-close-report>Cancel</button><button class="primary" type="submit">Submit report</button></div></form>`;
}

function huishiOpenReport(p) {
  if (!huishiUser()) {
    toast('Please log in before reporting');
    return;
  }
  reportProduct = p;
  reportDialog.innerHTML = huishiReportForm(p);
  if (!reportDialog.open) reportDialog.showModal();
}

// Submit the report for the listing currently being viewed.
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
    if (!response.ok || !data.ok) throw new Error(data.error || "Report failed to submit. Please try again.");
    p.reportStatus = "pending";
    if (form.isConnected && reportDialog.open) reportDialog.close();
    toast("Report submitted; awaiting administrator review");
    ShopData.remember(p);
    if (location.hash.slice(1) === "product-" + p.id) {
      showUnavailable(true);
    }
    window.showQueryTiming(data.ms, "Report submit time", 1000);
  } catch (error) {
    const message = document.createElement("p");
    message.className = "report-error";
    message.setAttribute("role", "alert");
    message.textContent = error.message || "Report failed to submit. Please try again.";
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
    ? `<div class="gallery-thumbs" aria-label="Product images">${galleryImages.map((src, i) => `<button type="button" class="gallery-thumb ${i === 0 ? 'chosen' : ''}" data-gallery-index="${i}" aria-label="View image ${i + 1}"><img src="${escapeHTML(src)}" alt=""></button>`).join('')}</div>`
    : '';
  return `<div class="detail-gallery"><button class="detail-photo" data-gallery-zoom aria-label="Zoom in on ${escapeHTML(p.name)}"><img id="gallery-main" src="${escapeHTML(galleryImages[0])}" alt="${escapeHTML(p.name)} image"><span class="zoom-label">＋ Zoom in</span></button><div class="gallery-meta"><span id="gallery-count">01 / ${String(galleryImages.length).padStart(2, '0')}</span><span>${p.itemType === 'virtual' ? 'Virtual product illustration' : 'Product image · Refer to the actual item'}</span></div>${thumbs}</div>`;
}

function deliveryMarkup(p) {
  if (p.fulfillment === 'digital') {
    return `<div class="detail-delivery"><span class="delivery-symbol">⌁</span><div><strong>Online delivery · No meetup needed</strong><p>After payment, the seller sends the download link or redemption method via site messages.</p></div></div>`;
  }
  if (p.fulfillment === 'shipping') {
    return `<div class="detail-delivery"><span class="delivery-symbol">↗</span><div><strong>Shipping</strong><p>Confirm shipping cost and packaging with the seller before placing the order.</p></div></div>`;
  }
  return `<div class="detail-delivery"><span class="delivery-symbol">↔</span><div><strong>Campus meetup · Free</strong><p>${p.place ? 'Meetup place: ' + escapeHTML(p.place) : 'Add contact details and agree on a place when ordering.'}</p></div></div>`;
}

function detailFacts(p) {
  const rows = [['Category', p.categoryName || 'Other'], ['Delivery', FULFILL_TEXT[p.fulfillment] || 'Meetup']];
  if (p.itemType !== 'virtual' && p.condition) rows.push(['Condition', p.condition]);
  rows.push(['Quantity', p.stock > 1 ? `${p.stock} left` : 'Only 1']);
  return rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHTML(v)}</dd></div>`).join('');
}

function renderDetail(p) {
  const title = escapeHTML(p.name);
  const sellerName = escapeHTML(p.seller);
  const seller = p.sellerId ? `<a class="seller-profile-link" href="profile.php?id=${p.sellerId}">${sellerName}</a>` : sellerName;
  const conditionLine = p.itemType === 'virtual' ? 'Virtual item · Online delivery' : `${p.condition || 'Condition not listed'} · ${FULFILL_TEXT[p.fulfillment] || 'Meetup'}`;
  const stockLine = p.stock > 1 ? `${p.stock} left` : 'Only 1';
  const unavailable = p.status !== 'available' || p.stock <= 0;
  const buyLabel = p.status === 'reserved' ? 'Reserved' : unavailable ? 'Unavailable' : 'Buy now';
  const hint = p.itemType === 'virtual'
    ? 'Virtual items are not reserved. Confirm the redemption or download method before paying.'
    : 'Adding to the cart does not reserve the item; confirm availability before paying.';
  const signedIn = huishiUser();
  const report = signedIn ? huishiReportButton(p) : '';
  const actions = signedIn ? `<div class="detail-buy"><button class="primary" data-buy-to-cart="${p.id}" ${unavailable ? 'disabled' : ''}>${buyLabel} <span>↗</span></button><button class="secondary" data-add="${p.id}" ${unavailable ? 'disabled' : ''}>${cart.includes(p.id) ? 'View bag' : 'Add to cart +'}</button></div><p class="detail-hint">${hint}</p>${report ? `<div class="detail-support">${report}<span>Reports are used only for platform review.</span></div>` : ""}` : '<div class="detail-buy"><a class="secondary" href="login.php">Log in to buy or report</a></div>';
  document.body.dataset.page = 'product';
  app.innerHTML = `<div class="product-breadcrumb"><a href="#browse">Marketplace</a><span>/</span><span>${escapeHTML(p.categoryName || 'Other')}</span><span>/</span><span>${title}</span></div><div class="product-detail">${galleryMarkup(p)}<section class="detail-content"><div class="detail-kicker">${escapeHTML(p.categoryName || 'CAMPUS EDIT')}<span>${p.itemType === 'virtual' ? 'No meetup needed' : 'Campus deal'}</span></div><h1>${title}</h1><div class="detail-price"><strong>¥${p.price}</strong><span>${escapeHTML(conditionLine)}</span></div><div class="detail-tags">${huishiStatusBadges(p)}</div><div class="detail-seller"><span class="seller-avatar">${escapeHTML((p.seller || '?')[0])}</span><div><strong>${seller}</strong><p>${p.fulfillment === 'meetup' && p.place ? escapeHTML(p.place) : 'Campus seller'}</p></div><span>Seller</span></div><p class="detail-description">${escapeHTML(p.description || '')}</p><dl class="detail-facts">${detailFacts(p)}</dl>${actions}<div class="detail-section"><h2>Delivery and inspection</h2><p>${escapeHTML(p.note || (p.itemType === 'virtual' ? 'Confirm delivery with the seller before ordering.' : 'Check the item, then confirm the handover.'))}</p>${deliveryMarkup(p)}</div><details class="detail-disclosure"><summary>About this product</summary><p>Listings are posted by sellers; images are for display only. Verify the details with the seller before trading.</p></details></section></div><div class="detail-end"><span>HUISHI / SECONDHAND CAMPUS</span><a href="#browse">Browse more second-hand items ↗</a></div>`;
  app.querySelector('[data-report]')?.addEventListener('click', () => huishiOpenReport(p));
  updateGallery();
}

// Keep the main product photo in sync with the selected thumbnail.
function updateGallery() {
  const main = document.querySelector('#gallery-main');
  if (main && galleryImages[galleryIndex]) main.src = galleryImages[galleryIndex];
  const count = document.querySelector('#gallery-count');
  if (count) count.textContent = `${String(galleryIndex + 1).padStart(2, '0')} / ${String(galleryImages.length).padStart(2, '0')}`;
  document.querySelectorAll('[data-gallery-index]').forEach(btn => btn.classList.toggle('chosen', Number(btn.dataset.galleryIndex) === galleryIndex));
}

function showDetailSkeleton() {
  document.body.dataset.page = 'product';
  app.innerHTML = `<div class="product-breadcrumb"><a href="#browse">Marketplace</a><span>/</span><span>Product details</span></div><div class="product-detail"><div class="detail-gallery"><div class="skeleton-art detail-skeleton"></div></div><section class="detail-content"><div class="skeleton-line short"></div><div class="skeleton-line title-skeleton"></div><div class="skeleton-line price-skeleton"></div><div class="skeleton-line"></div><div class="skeleton-line"></div></section></div>`;
}

function showUnavailable(reported = false) {
  const title = reported ? 'Report submitted' : 'Product not found or delisted';
  const message = reported ? 'The product is hidden for now; check review progress in My reports.' : 'This product is not publicly available.';
  const reports = reported ? '<a class="secondary" href="#reports">My reports</a>' : '';
  app.innerHTML = `<div class="panel empty catalog-empty"><h1>${title}</h1><p>${message}</p><div class="detail-result-actions">${reports}<a class="primary" href="#browse">Back to marketplace</a></div></div>`;
}

renderProduct = function (id) {
  const seq = ++detailSeq;
  showDetailSkeleton();
  ShopData.detail(id).then(p => {
    if (seq !== detailSeq) return;
    if ((location.hash.slice(1) || '') !== 'product-' + id) return;
    if (!p || !ShopData.visible(p)) { showUnavailable(); return; }
    renderDetail(p);
    window.showQueryTiming(p.queryMs, 'Product query time');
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
    zoom.innerHTML = `<button class="close-icon" data-close-zoom aria-label="Close image preview">×</button><img src="${escapeHTML(src)}" alt="Product image preview"><p>Image preview</p>`;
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
    if (!target || !ShopData.visible(target)) { toast('This product is no longer available'); return; }
    if (target.status !== 'available' || target.stock <= 0) { toast('This product cannot be purchased right now'); return; }
    const existed = cart.includes(target.id);
    if (!existed) { cart.push(target.id); selected.add(target.id); save(); }
    location.hash = 'cart';
    toast(existed ? 'This product is already in your cart' : 'Added to cart. Check out from your cart.');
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
