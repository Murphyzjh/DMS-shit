/* Server-backed purchase layer.
 *
 * Only activates when index.php injects window.HUISHI_BOOT.api === true.
 * Without PHP (file:// or the static offline.html) the original demo flow keeps
 * working from localStorage.
 */
(function () {
  const boot = window.HUISHI_BOOT;
  if (!boot || !boot.api) return;

  const csrf = boot.csrf || '';
  let cartItems = [];
  let placingOrder = false;
  const timingLabels = {
    'cart.php': 'Cart query time',
    'checkout.php': 'Checkout time',
    'payment.php': 'Payment time',
    'orders.php': 'Order query time'
  };

  async function purchaseApi(file, options) {
    const settings = {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-CSRF': csrf
      },
      cache: 'no-store'
    };
    if (options && options.method) settings.method = options.method;
    if (options && options.body !== undefined) {
      settings.headers['Content-Type'] = 'application/json';
      settings.body = JSON.stringify(options.body);
    }
    const response = await fetch('api/' + file, settings);
    let data = null;
    try {
      data = await response.json();
    } catch (error) {
      data = null;
    }
    if (!response.ok || !data || data.ok === false) {
      throw new Error((data && data.error) || ('Request failed (HTTP ' + response.status + ')'));
    }
    if (!options?.background) {
      const action = options?.body?.action;
      const label = file === 'cart.php'
        ? ({ add: 'Add to cart time', remove: 'Remove item time', clear_invalid: 'Clean cart time' }[action] || timingLabels[file])
        : file === 'orders.php'
          ? ({ cancel: 'Cancel order time', complete: 'Confirm receipt time', delete: 'Delete record time' }[action] || timingLabels[file])
          : timingLabels[file];
      window.showQueryTiming(data.ms, label, file === 'checkout.php' || action === 'add' ? 1000 : 2000);
    }
    return data;
  }

  function mergeCartProducts(items) {
    (items || []).forEach(item => {
      const id = Number(item.id);
      if (!id) return;
      const product = {
        id: id,
        name: item.name || 'Product',
        price: Number(item.price) || 0,
        seller: item.seller || '',
        place: item.place || '',
        condition: item.condition || '',
        description: item.description || '',
        categoryName: item.categoryName || 'Other',
        status: item.status || 'available',
        requiresShipping: !!item.requiresShipping,
        image: item.image || 'assets/demo-placeholder.svg',
        type: 'books'
      };
      const index = products.findIndex(existing => Number(existing.id) === id);
      if (index >= 0) {
        products[index] = Object.assign(products[index], product);
      } else {
        products.push(product);
      }
    });
  }

  let cartLoaded = false;

  function syncFromItems(items) {
    cartItems = items || [];
    mergeCartProducts(cartItems);
    cart = cartItems.map(item => Number(item.id));
    const available = cartItems
      .filter(item => item.available !== false)
      .map(item => Number(item.id));
    const previous = cartLoaded && selected instanceof Set ? new Set(selected) : new Set(available);
    selected = new Set(available.filter(id => previous.has(id)));
    cartLoaded = true;
    save();
  }

  function itemById(id) {
    return cartItems.find(item => Number(item.id) === Number(id)) || null;
  }

  function markInvalidRows() {
    document.querySelectorAll('.cart-item').forEach(row => {
      const checkbox = row.querySelector('[data-select]');
      if (!checkbox) return;
      const item = itemById(checkbox.dataset.select);
      if (!item || item.available !== false) return;
      row.classList.add('cart-invalid');
      checkbox.disabled = true;
      checkbox.checked = false;
      checkbox.setAttribute('aria-disabled', 'true');
      const heading = row.querySelector('.details h3');
      if (heading && !heading.querySelector('.badge-invalid')) {
        heading.insertAdjacentHTML('beforeend', '<span class="badge-invalid">Unavailable</span>');
      }
      const price = row.querySelector('.item-amount .price');
      if (price) price.style.textDecoration = 'line-through';
    });
  }

  async function loadCart(renderAfter, background = !renderAfter && location.hash !== '#cart') {
    try {
      const data = await purchaseApi('cart.php', { background });

      syncFromItems(data.items || []);
      if (renderAfter) render();
    } catch (error) {
      console.warn('Cart sync failed:', error.message);
    }
  }

  /* Cart rendering: re-apply invalid styles after the original renderer. */
  const baseRenderCart = renderCart;
  renderCart = function () {
    mergeCartProducts(cartItems);
    baseRenderCart();
    if (cartItems.length) {
      const available = new Set(
        cartItems.filter(item => item.available !== false).map(item => Number(item.id))
      );
      if ([...selected].some(id => !available.has(Number(id)))) {
        selected = new Set([...selected].filter(id => available.has(Number(id))));
        baseRenderCart();
      }
    }
    markInvalidRows();

  };

  /* Add / remove / undo go through the server; the original UI still runs. */
  const baseAddToBag = addToBag;
  addToBag = function (id, button) {
    const numericId = Number(id);
    if (cart.includes(numericId)) {
      baseAddToBag(numericId, button);
      return;
    }
    purchaseApi('cart.php', { method: 'POST', body: { action: 'add', product_id: numericId } })
      .then(data => {

        syncFromItems(data.items || []);
        selected.add(numericId);
        baseAddToBag(numericId, button);
        if (location.hash === '#cart') renderCart();
      })
      .catch(error => toast(error.message));
  };

  const baseRemoveFromCart = removeFromCart;
  removeFromCart = function (id) {
    const numericId = Number(id);
    purchaseApi('cart.php', { method: 'POST', body: { action: 'remove', product_id: numericId } })
      .then(data => {

        baseRemoveFromCart(numericId);
        syncFromItems(data.items || []);
        if (location.hash === '#cart') renderCart();
      })
      .catch(error => toast(error.message));
  };

  const baseUndoRemoval = undoCartRemoval;
  undoCartRemoval = function () {
    if (!removed) return;
    const numericId = Number(removed.id);
    purchaseApi('cart.php', { method: 'POST', body: { action: 'add', product_id: numericId } })
      .then(data => {

        syncFromItems(data.items || []);
        baseUndoRemoval();
      })
      .catch(error => toast(error.message));
  };

  /* Checkout: the order form is submitted to PHP instead of only memory. */
  document.addEventListener('submit', event => {
    if (event.target.id !== 'order-form') return;
    event.preventDefault();
    event.stopImmediatePropagation();

    const form = new FormData(event.target);
    const requestedIds = order && Array.isArray(order.ids) && order.ids.length
      ? order.ids
      : [...selected];
    const ids = requestedIds
      .map(id => Number(id))
      .filter((id, index, list) => list.indexOf(id) === index)
      .filter(id => {
        const item = itemById(id);
        // Direct purchase ("立即购买") may not have a cart row yet; it is still
        // a valid checkout target. Cart rows that exist must be available.
        return !item || item.available !== false;
      });
    if (!ids.length) {
      toast('Select the items you want to check out');
      return;
    }

    const payload = {
      ids: ids,
      contact_name: String(form.get('name') || '').trim(),
      contact_phone: String(form.get('phone') || '').trim(),
      meetup_place: String(form.get('place') || '').trim(),
      message: String(form.get('message') || '').trim()
    };
    if (!payload.contact_name || !payload.contact_phone) {
      toast('Enter a contact name and phone number');
      return;
    }

    if (placingOrder) return;
    const submit = event.submitter || event.target.querySelector('[type="submit"]');
    placingOrder = true;
    if (submit) submit.disabled = true;
    purchaseApi('checkout.php', { method: 'POST', body: payload })
      .then(data => {

        const orders = data.orders || [];
        order = {
          ids: orders.map(item => item.product_id),
          orders: orders,
          number: orders.map(item => item.order_no).join(' / '),
          contact: payload.contact_name,
          phone: payload.contact_phone,
          place: payload.meetup_place,
          message: payload.message,
          paid: false,
          result: ''
        };
        result = '';
        location.hash = 'pay';
      })
      .catch(error => toast(error.message))
      .finally(() => {
        placingOrder = false;
        if (submit) submit.disabled = false;
      });
  }, true);

  document.addEventListener('click', event => {
    const buyButton = event.target.closest('[data-buy-to-cart]');
    if (buyButton) {
      // detail.js still owns the static/demo fallback. Under PHP we intercept
      // it so "立即购买" writes to the server cart before opening the cart.
      event.preventDefault();
      event.stopImmediatePropagation();
      const numericId = Number(buyButton.dataset.buyToCart);
      if (cart.includes(numericId)) {
        selected.add(numericId);
        location.hash = 'cart';
        return;
      }
      purchaseApi('cart.php', { method: 'POST', body: { action: 'add', product_id: numericId } })
        .then(data => {

          syncFromItems(data.items || []);
          selected.add(numericId);
          location.hash = 'cart';
          toast('Added to cart. Check out from your cart.');
        })
        .catch(error => toast(error.message));
      return;
    }
  }, true);

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.id === 'pay') {
      event.preventDefault();
      event.stopImmediatePropagation();
      payAll();
    } else if (button.id === 'fail') {
      event.preventDefault();
      event.stopImmediatePropagation();
      failOne();
    } else if (button.id === 'cancel') {
      event.preventDefault();
      event.stopImmediatePropagation();
      cancelAll();
    }
  }, true);

  async function payAll() {
    if (!order || !order.orders || busy) return;
    busy = true;
    renderPay();
    try {
      for (const item of order.orders) {
        await purchaseApi('payment.php', {
          method: 'POST',
          body: { order_id: item.order_id, method: method || 'wallet', outcome: 'success' }
        });
      }

      order.paid = true;
      busy = false;
      await loadCart(false, true);
      location.hash = 'success';
    } catch (error) {
      busy = false;
      toast(error.message);
      renderPay();
    }
  }

  function failOne() {
    if (!order || !order.orders || busy) return;
    busy = true;
    renderPay();
    purchaseApi('payment.php', {
      method: 'POST',
      body: { order_id: order.orders[0].order_id, method: method || 'wallet', outcome: 'failed' }
    })
      .then(() => {
        result = 'failed';
        toast('Demo payment failed; you can try again');
      })
      .catch(error => toast(error.message))
      .finally(() => {
        busy = false;
        if (location.hash === '#pay') renderPay();
      });
  }

  function cancelAll() {
    if (!order || !order.orders || busy) return;
    busy = true;
    renderPay();
    Promise.all(order.orders.map(item => purchaseApi('orders.php', {
      method: 'POST',
      body: { action: 'cancel', order_id: item.order_id }
    })))
      .then(() => {
        order = null;
        result = '';
        location.hash = 'cart';
        loadCart(true, true);
        toast('Order cancelled. Items stay in your cart.');
      })
      .catch(error => toast(error.message))
      .finally(() => {
        busy = false;
        if (location.hash === '#pay') renderPay();
      });
  }

  const STATUS_LABEL = {
    pending_payment: 'Awaiting payment',
    paid: 'Paid',
    awaiting_meetup: 'Awaiting meetup',
    completed: 'Completed',
    cancelled: 'Cancelled'
  };

  function statusClass(status) {
    if (status === 'completed') return 'is-done';
    if (status === 'cancelled') return 'is-cancelled';
    if (status === 'pending_payment') return 'is-pending';
    return '';
  }

  function orderCard(item) {
    const image = item.image || 'assets/demo-placeholder.svg';
    const actions = [];
    if (item.status !== 'cancelled') {
      actions.push('<button type="button" data-inspect="' + item.order_id + '">Checklist</button>');
    }
    if (item.status === 'pending_payment') {
      actions.push('<button type="button" data-order-pay="' + item.order_id + '">Pay now</button>');
    }
    if (item.can_complete) {
      actions.push('<button type="button" data-order-complete="' + item.order_id + '">Confirm receipt</button>');
    }
    if (item.can_cancel && item.status !== 'paid') {
      actions.push('<button type="button" data-order-cancel="' + item.order_id + '">Cancel order</button>');
    }
    if (item.can_delete) {
      const label = item.status === 'paid' ? 'Delete order' : 'Delete record';
      const title = item.status === 'paid' ? ' title="Cancel and delete order"' : '';
      actions.push('<button type="button" class="danger" data-order-delete="' + item.order_id + '"' + title + '>' + label + '</button>');
    }

    const handover = item.meetup_code
      ? '<div class="handover-code"><span>Meetup code</span><strong>' + escapeHTML(item.meetup_code) + '</strong>'
        + '<small>Show this to the seller at meetup; the order moves to Awaiting meetup only after the seller enters it.</small></div>'
      : '';
    return '<article class="panel order-card">'
      + '<div class="order-head"><strong>Order no. ' + escapeHTML(item.order_no) + '</strong>'
      + '<span>' + escapeHTML(item.created_at || '') + '</span></div>'
      + '<div class="order-body"><div class="art"><img src="' + escapeHTML(image) + '" alt="' + escapeHTML(item.product_name) + '"></div>'
      + '<div><h3>' + escapeHTML(item.product_name) + '</h3>'
      + '<p class="order-meta">' + escapeHTML(item.seller) + ' · ' + escapeHTML(item.condition || '') + '<br>'
      + 'Amount ¥' + Number(item.unit_price).toFixed(2)
      + (item.meetup_place ? ' · Meetup ' + escapeHTML(item.meetup_place) : '') + '</p></div>'
      + '<div style="margin-left:auto;text-align:right"><span class="order-status ' + statusClass(item.status) + '">'
      + escapeHTML(STATUS_LABEL[item.status] || item.status) + '</span>'
      + (actions.length ? '<div class="order-actions">' + actions.join('') + '</div>' : '')
      + '</div></div>' + handover + '</article>';
  }

  /* ---------- 面交验货卡 ----------
   * 按商品分类生成检查清单，纯前端渲染；勾选状态只留在本地，不写库。
   */

  const INSPECT_UNIVERSAL = [
    'Item matches the order (name, condition, accessories)',
    'Confirm in person that there are no undisclosed flaws',
    'Confirm the amount matches the order; never pay privately'
  ];

  const INSPECT_LISTS = {
    books: [
      'Cover, title, and edition match the order',
      'No missing pages, water stains, or serious damage inside',
      'Highlights and notes match the description (ask first if it matters)',
      'Included extras (disc, cards, answer book) are present'
    ],
    digital: [
      'Powers on; display and touch work',
      'Battery health and charging port are fine',
      'Test every port, button, and camera',
      'Serial number and model match the description',
      'Accessories (charger, cable, box) are included'
    ],
    dorm: [
      'Size matches the description and fits your desk',
      'No damage, odor, or obvious stains',
      'Removable parts, screws, and manual are included',
      'Power it on or use it once to confirm it works'
    ],
    sports: [
      'Size and specs match the description',
      'Wear is within an acceptable range',
      'Clean and free of odor',
      'Accessories (box, strap, valve) are included'
    ],
    clothing: [
      'Size label matches the actual size',
      'Check stains, tears, and pilling in person',
      'Zippers, buttons, drawstrings, and lining are intact',
      'Confirm it is washed and odor-free'
    ],
    virtual: [
      'File format and count match the description',
      'Open it on the spot to confirm it downloads or is accessible',
      'Confirm delivery (cloud drive, email, or redemption code)',
      'Confirm the same material will not be resold'
    ]
  };

  const INSPECT_CATEGORY_LABEL = {
    'Books & Textbooks': 'Books',
    'Digital & Electronics': 'Electronics',
    'Dorm Supplies': 'Dorm',
    'Sports & Outing': 'Sports',
    'Clothing & Accessories': 'Clothing',
    'Digital Materials': 'Digital'
  };

  function inspectChecklist(categoryName) {
    const name = String(categoryName || '').toLowerCase();
    if (name.includes('materials') || name.includes('虚拟') || name.includes('资料')) return INSPECT_LISTS.virtual;
    if (name.includes('cloth') || name.includes('服') || name.includes('饰')) return INSPECT_LISTS.clothing;
    if (name.includes('sport') || name.includes('运动')) return INSPECT_LISTS.sports;
    if (name.includes('dorm') || name.includes('生活') || name.includes('宿舍')) return INSPECT_LISTS.dorm;
    if (name.includes('digital') || name.includes('electronic') || name.includes('数码') || name.includes('电子')) return INSPECT_LISTS.digital;
    return INSPECT_LISTS.books;
  }

  function inspectMeta(item) {
    return [
      ['Order no.', item.order_no],
      ['Product', item.product_name],
      ['Amount', '¥' + Number(item.unit_price || 0).toFixed(2)],
      ['Seller', item.seller],
      ['Meetup place', item.meetup_place || 'Arrange when ordering'],
      ['Contact', [item.contact_name, item.contact_phone].filter(Boolean).join(' · ')]
    ];
  }

  function ensureInspectDialog() {
    let dialog = document.getElementById('inspect-dialog');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'inspect-dialog';
    dialog.className = 'inspect-dialog';
    document.body.appendChild(dialog);
    return dialog;
  }

  function inspectionCardHtml(item) {
    const checklist = inspectChecklist(item.category_name);
    const meta = inspectMeta(item)
      .map(([key, value]) => escapeHTML(key) + ' <strong>' + escapeHTML(String(value || '—')) + '</strong>')
      .join('<br>');
    const list = (entries, prefix) => entries.map((text, index) =>
      '<li><input type="checkbox" id="' + prefix + index + '"><label for="' + prefix + index + '">'
      + escapeHTML(text) + '</label></li>').join('');
    return '<div class="inspect-card" data-inspect-card="' + item.order_id + '">'
      + '<div class="inspect-head"><div><span class="inspect-kicker">HANDOVER CHECKLIST</span>'
      + '<h2>Meetup checklist</h2></div>'
      + '<button type="button" class="inspect-close" data-inspect-close aria-label="Close">×</button></div>'
      + '<p class="inspect-meta">' + meta + '</p>'
      + '<section class="inspect-section"><h3>General checks</h3><ul class="inspect-list">'
      + list(INSPECT_UNIVERSAL, 'iu') + '</ul></section>'
      + '<section class="inspect-section"><h3>' + escapeHTML(INSPECT_CATEGORY_LABEL[item.category_name] || item.category_name || 'Product') + ' · Key checks</h3>'
      + '<ul class="inspect-list">' + list(checklist, 'ic') + '</ul></section>'
      + '<p class="compare-hint">Checked boxes stay on this device and are never uploaded. Confirm everything in person before completing the trade.</p>'
      + '<div class="inspect-foot">'
      + '<button type="button" class="secondary" data-inspect-copy="' + item.order_id + '">Copy list</button>'
      + '<button type="button" class="primary" data-inspect-print="' + item.order_id + '">Print / Save PDF</button>'
      + '</div></div>';
  }

  function openInspection(item) {
    const dialog = ensureInspectDialog();
    dialog.innerHTML = inspectionCardHtml(item);
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    dialog.querySelector('[data-inspect-close]')?.focus({ preventScroll: true });
  }

  function closeInspection() {
    const dialog = document.getElementById('inspect-dialog');
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function inspectionPlainText(item) {
    const lines = ['HUI SHI · Meetup checklist', ''];
    inspectMeta(item).forEach(([key, value]) => lines.push(key + ': ' + (value || '—')));
    lines.push('', 'General checks');
    INSPECT_UNIVERSAL.forEach(text => lines.push('□ ' + text));
    lines.push('', (INSPECT_CATEGORY_LABEL[item.category_name] || item.category_name || 'Product') + ' · Key checks');
    inspectChecklist(item.category_name).forEach(text => lines.push('□ ' + text));
    lines.push('', 'Confirm everything before completing the trade.');
    return lines.join('\n');
  }

  function copyInspection(item) {
    const text = inspectionPlainText(item);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => toast('List copied. Paste it to the seller.'))
        .catch(() => toast('Copy failed. Please select the text manually.'));
      return;
    }
    const area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); toast('List copied'); }
    catch (error) { toast('Copy failed. Please select the text manually.'); }
    area.remove();
  }

  function printInspection(item) {
    const row = text => '<li>□ ' + escapeHTML(text) + '</li>';
    const universalRows = INSPECT_UNIVERSAL.map(row).join('');
    const categoryRows = inspectChecklist(item.category_name).map(row).join('');
    const meta = inspectMeta(item)
      .map(([key, value]) => '<p>' + escapeHTML(key) + ': ' + escapeHTML(String(value || '—')) + '</p>')
      .join('');
    const win = window.open('', '_blank', 'width=720,height=900');
    if (!win) {
      toast('The browser blocked the new window. Allow pop-ups and try again.');
      return;
    }
    win.document.write('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'
      + '<title>Meetup checklist · ' + escapeHTML(item.product_name) + '</title><style>'
      + 'body{font-family:"Microsoft YaHei",Arial,sans-serif;color:#222;max-width:620px;margin:36px auto;padding:0 20px;line-height:1.8}'
      + 'h1{font-size:22px;margin:0 0 6px}h2{font-size:13px;margin:22px 0 8px;letter-spacing:1px}'
      + '.kicker{font-size:9px;letter-spacing:2px;color:#999}'
      + 'p{font-size:12px;margin:4px 0}.brand{font-size:10px;color:#999;letter-spacing:1px}'
      + 'ul{padding:0;margin:0;list-style:none}li{font-size:12px;padding:7px 0;border-bottom:1px dashed #ddd}'
      + '.foot{margin-top:26px;font-size:10px;color:#999}'
      + '</style></head><body>'
      + '<div class="kicker">HUI SHI · CAMPUS MARKET</div><h1>Meetup checklist</h1>'
      + '<p class="brand">HUI SHI · Campus second-hand marketplace</p>'
      + meta
      + '<h2>General checks</h2><ul>' + universalRows + '</ul>'
      + '<h2>' + escapeHTML(INSPECT_CATEGORY_LABEL[item.category_name] || item.category_name || 'Product') + ' · Key checks</h2><ul>' + categoryRows + '</ul>'
      + '<p class="foot">Confirm everything before completing the trade · HUI SHI charges no fees</p>'
      + '</body></html>');
    win.document.close();
    win.focus();
    win.print();
  }

  let lastOrders = [];

  document.addEventListener('change', event => {
    if (event.target.id !== 'all') return;
    event.stopImmediatePropagation();
    const available = cartItems
      .filter(item => item.available !== false)
      .map(item => Number(item.id));
    selected = event.target.checked ? new Set(available) : new Set();
    renderCart();
  }, true);

  let ordersRequest = 0;
  async function renderOrdersPage(existingOrders) {
    if (location.hash !== '#orders') return;
    const request = ++ordersRequest;
    document.body.dataset.page = 'orders';
    document.querySelectorAll('nav a').forEach(link => link.classList.toggle('nav-active', link.hash === '#orders'));
    app.innerHTML = '<h1>My orders <sup>MY ORDERS</sup></h1><p class="subtitle">View order status, or cancel or delete finished order records · '
      + '<a href="#reports" class="order-reports-link">My reports →</a></p>';
    try {
      const data = existingOrders ? null : await purchaseApi('orders.php', { background: true });
      if (request !== ordersRequest || location.hash !== '#orders') return;
      if (data) window.showQueryTiming(data.ms, timingLabels['orders.php']);
      const orders = existingOrders || data.orders || [];
      lastOrders = orders;
      orders.forEach(item => {
        const id = Number(item.product_id);
        if (!id) return;
        const product = {
          id: id,
          name: item.product_name || 'Product',
          price: Number(item.unit_price) || 0,
          seller: item.seller || '',
          place: item.meetup_place || '',
          condition: item.condition || '',
          image: item.image || 'assets/demo-placeholder.svg',
          type: 'books',
          status: 'available'
        };
        const index = products.findIndex(existing => Number(existing.id) === id);
        if (index >= 0) products[index] = Object.assign(products[index], product);
        else products.push(product);
      });
      if (!orders.length) {
        app.insertAdjacentHTML('beforeend', '<div class="panel order-empty"><h2>No orders yet</h2><p>Find a second-hand item you like in the marketplace.</p><a class="primary" href="#browse">Explore second-hand items →</a></div>');
      } else {
        app.insertAdjacentHTML('beforeend', '<div class="order-list">' + orders.map(orderCard).join('') + '</div>');
      }

    } catch (error) {
      if (request !== ordersRequest || location.hash !== '#orders') return;
      app.insertAdjacentHTML('beforeend', '<div class="panel order-empty"><h2>Orders failed to load</h2><p>' + escapeHTML(error.message) + '</p><a class="primary" href="#browse">Back to marketplace</a></div>');
    }
  }

  document.addEventListener('click', event => {
    const inspectButton = event.target.closest('[data-inspect]');
    if (inspectButton) {
      event.preventDefault();
      const item = lastOrders.find(entry => Number(entry.order_id) === Number(inspectButton.dataset.inspect));
      if (item) openInspection(item);
      return;
    }
    if (event.target.id === 'inspect-dialog' || event.target.closest('[data-inspect-close]')) {
      closeInspection();
      return;
    }
    const printButton = event.target.closest('[data-inspect-print]');
    if (printButton) {
      const item = lastOrders.find(entry => Number(entry.order_id) === Number(printButton.dataset.inspectPrint));
      if (item) printInspection(item);
      return;
    }
    const copyButton = event.target.closest('[data-inspect-copy]');
    if (copyButton) {
      const item = lastOrders.find(entry => Number(entry.order_id) === Number(copyButton.dataset.inspectCopy));
      if (item) copyInspection(item);
      return;
    }
    const payButton = event.target.closest('[data-order-pay]');
    if (payButton) {
      event.preventDefault();
      const orderId = Number(payButton.dataset.orderPay);
      const item = lastOrders.find(entry => Number(entry.order_id) === orderId);
      if (!item) {
        toast('Order not found. Refresh and try again.');
        return;
      }
      order = {
        ids: [Number(item.product_id)],
        orders: [{ order_id: item.order_id, order_no: item.order_no }],
        number: item.order_no,
        contact: item.contact_name || '',
        phone: item.contact_phone || '',
        place: item.meetup_place || '',
        paid: false,
        result: ''
      };
      location.hash = 'pay';
      return;
    }
    const cancelButton = event.target.closest('[data-order-cancel]');
    if (cancelButton) {
      event.preventDefault();
      purchaseApi('orders.php', { method: 'POST', body: { action: 'cancel', order_id: Number(cancelButton.dataset.orderCancel) } })
        .then(data => renderOrdersPage(data.orders))
        .catch(error => toast(error.message));
      return;
    }
    const completeButton = event.target.closest('[data-order-complete]');
    if (completeButton) {
      event.preventDefault();
      purchaseApi('orders.php', { method: 'POST', body: { action: 'complete', order_id: Number(completeButton.dataset.orderComplete) } })
        .then(data => renderOrdersPage(data.orders))
        .catch(error => toast(error.message));
      return;
    }
    const deleteButton = event.target.closest('[data-order-delete]');
    if (deleteButton) {
      event.preventDefault();
      purchaseApi('orders.php', { method: 'POST', body: { action: 'delete', order_id: Number(deleteButton.dataset.orderDelete) } })
        .then(data => renderOrdersPage(data.orders))
        .catch(error => toast(error.message));
    }
  }, true);

  /* ---------- 我的举报 ----------
   * 举报人能看到自己提交的举报被处理成什么结果，把管理员的动作闭环回买家。
   */

  const REPORT_LABELS = { pending: 'Pending', approved: 'Verified', rejected: 'Rejected' };

  function reportResultText(item) {
    if (item.status === 'pending') {
      return 'An administrator is reviewing this. The result will appear here.';
    }
    if (item.status === 'approved') {
      const product = item.product_status === 'removed'
        ? 'Product delisted'
        : 'Product kept as “' + (item.product_status || 'original status') + '”';
      return 'Report upheld: ' + product + (item.reviewed_at ? ' · Reviewed ' + item.reviewed_at : '');
    }
    return 'No violation found; the product remains listed' + (item.reviewed_at ? ' · Reviewed ' + item.reviewed_at : '');
  }

  function reportCardHtml(item) {
    const status = String(item.status || 'pending');
    return '<article class="panel report-card">'
      + '<div class="report-head"><strong>' + escapeHTML(item.product_name || 'Product') + '</strong>'
      + '<span class="report-status is-' + escapeHTML(status) + '">' + escapeHTML(REPORT_LABELS[status] || status) + '</span></div>'
      + '<p class="muted">' + escapeHTML(item.created_at || '') + ' · Reason: ' + escapeHTML(item.reason || '') + '</p>'
      + '<p class="report-result">' + escapeHTML(reportResultText(item)) + '</p>'
      + '</article>';
  }

  async function renderReportsPage() {
    if (location.hash !== '#reports') return;
    document.body.dataset.page = 'reports';
    document.querySelectorAll('nav a').forEach(link => link.classList.toggle('nav-active', link.hash === '#reports'));
    const heading = '<h1>My reports <sup>MY REPORTS</sup></h1><p class="subtitle">Reports you submitted and their outcomes.</p>';
    app.innerHTML = heading;
    try {
      const data = await purchaseApi('reports.php', { background: true });
      if (location.hash !== '#reports') return;
      if (data.ms) window.showQueryTiming(data.ms, 'Reports query time');
      const reports = data.reports || [];
      const counts = data.counts || {};
      app.innerHTML = heading
        + '<div class="report-summary">'
        + '<span>Pending <strong>' + (counts.pending || 0) + '</strong></span>'
        + '<span>Verified <strong>' + (counts.approved || 0) + '</strong></span>'
        + '<span>Rejected <strong>' + (counts.rejected || 0) + '</strong></span>'
        + '</div>';
      if (!reports.length) {
        app.insertAdjacentHTML('beforeend', '<div class="panel order-empty"><h2>No reports submitted yet</h2>'
          + '<p>If you find a listing that breaks the rules, report it from the product page.</p><a class="primary" href="#browse">Visit the marketplace →</a></div>');
        return;
      }
      app.insertAdjacentHTML('beforeend', '<div class="report-list">' + reports.map(reportCardHtml).join('') + '</div>');
    } catch (error) {
      if (location.hash !== '#reports') return;
      app.insertAdjacentHTML('beforeend', '<div class="panel order-empty"><h2>Reports failed to load</h2>'
        + '<p>' + escapeHTML(error.message) + '</p></div>');
    }
  }

  /* Route hooks: orders has its own page; cart/pay get a timing badge. */
  const baseRender = render;
  render = function () {
    const route = location.hash.slice(1) || 'browse';
    if (route === 'orders') {
      renderOrdersPage();
      return;
    }
    if (route === 'reports') {
      renderReportsPage();
      return;
    }
    baseRender();
  };

  loadCart(false).then(() => {
    if (['cart', 'checkout', 'pay', 'orders', 'reports'].includes(location.hash.slice(1))) render();
  });
})();


