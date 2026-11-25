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
    'cart.php': '购物车查询耗时',
    'checkout.php': '下单耗时',
    'payment.php': '支付耗时',
    'orders.php': '订单查询耗时'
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
      throw new Error((data && data.error) || ('请求失败（HTTP ' + response.status + '）'));
    }
    if (!options?.background) {
      const action = options?.body?.action;
      const label = file === 'cart.php'
        ? ({ add: '加入购物车耗时', remove: '移除商品耗时', clear_invalid: '清理购物车耗时' }[action] || timingLabels[file])
        : file === 'orders.php'
          ? ({ cancel: '取消订单耗时', complete: '确认收货耗时', delete: '删除记录耗时' }[action] || timingLabels[file])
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
        name: item.name || '商品',
        price: Number(item.price) || 0,
        seller: item.seller || '',
        place: item.place || '',
        condition: item.condition || '',
        description: item.description || '',
        categoryName: item.categoryName || '其他',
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
        heading.insertAdjacentHTML('beforeend', '<span class="badge-invalid">已失效</span>');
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
      console.warn('购物车同步失败：', error.message);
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
      toast('请先选择要结算的商品');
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
      toast('请填写联系人和联系电话');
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
          toast('已加入购物车，请在购物车中结算');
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
        toast('模拟支付失败，可重试');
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
        toast('订单已取消，购物车商品保留');
      })
      .catch(error => toast(error.message))
      .finally(() => {
        busy = false;
        if (location.hash === '#pay') renderPay();
      });
  }

  const STATUS_LABEL = {
    pending_payment: '待支付',
    paid: '已支付',
    awaiting_meetup: '待面交',
    completed: '已完成',
    cancelled: '已取消'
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
    if (item.status === 'pending_payment') {
      actions.push('<button type="button" data-order-pay="' + item.order_id + '">去支付</button>');
    }
    if (item.can_complete) {
      actions.push('<button type="button" data-order-complete="' + item.order_id + '">确认收货</button>');
    }
    if (item.can_cancel && item.status !== 'paid') {
      actions.push('<button type="button" data-order-cancel="' + item.order_id + '">取消订单</button>');
    }
    if (item.can_delete) {
      const label = item.status === 'paid' ? '删除订单' : '删除记录';
      const title = item.status === 'paid' ? ' title="取消并删除订单"' : '';
      actions.push('<button type="button" class="danger" data-order-delete="' + item.order_id + '"' + title + '>' + label + '</button>');
    }
    return '<article class="panel order-card">'
      + '<div class="order-head"><strong>订单号 ' + escapeHTML(item.order_no) + '</strong>'
      + '<span>' + escapeHTML(item.created_at || '') + '</span></div>'
      + '<div class="order-body"><div class="art"><img src="' + escapeHTML(image) + '" alt="' + escapeHTML(item.product_name) + '"></div>'
      + '<div><h3>' + escapeHTML(item.product_name) + '</h3>'
      + '<p class="order-meta">' + escapeHTML(item.seller) + ' · ' + escapeHTML(item.condition || '') + '<br>'
      + '金额 ¥' + Number(item.unit_price).toFixed(2)
      + (item.meetup_place ? ' · 面交 ' + escapeHTML(item.meetup_place) : '') + '</p></div>'
      + '<div style="margin-left:auto;text-align:right"><span class="order-status ' + statusClass(item.status) + '">'
      + escapeHTML(STATUS_LABEL[item.status] || item.status) + '</span>'
      + (actions.length ? '<div class="order-actions">' + actions.join('') + '</div>' : '')
      + '</div></div></article>';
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
    app.innerHTML = '<h1>我的订单 <sup>MY ORDERS</sup></h1><p class="subtitle">查看订单状态，取消或删除已结束的订单记录。</p>';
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
          name: item.product_name || '商品',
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
        app.insertAdjacentHTML('beforeend', '<div class="panel order-empty"><h2>还没有订单</h2><p>去集市挑一件喜欢的闲置吧。</p><a class="primary" href="#browse">发现闲置 →</a></div>');
      } else {
        app.insertAdjacentHTML('beforeend', '<div class="order-list">' + orders.map(orderCard).join('') + '</div>');
      }

    } catch (error) {
      if (request !== ordersRequest || location.hash !== '#orders') return;
      app.insertAdjacentHTML('beforeend', '<div class="panel order-empty"><h2>订单加载失败</h2><p>' + escapeHTML(error.message) + '</p><a class="primary" href="#browse">返回集市</a></div>');
    }
  }

  document.addEventListener('click', event => {
    const payButton = event.target.closest('[data-order-pay]');
    if (payButton) {
      event.preventDefault();
      const orderId = Number(payButton.dataset.orderPay);
      const item = lastOrders.find(entry => Number(entry.order_id) === orderId);
      if (!item) {
        toast('订单不存在，请刷新后重试');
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

  /* Route hooks: orders has its own page; cart/pay get a timing badge. */
  const baseRender = render;
  render = function () {
    const route = location.hash.slice(1) || 'browse';
    if (route === 'orders') {
      renderOrdersPage();
      return;
    }
    baseRender();
  };

  loadCart(false).then(() => {
    if (['cart', 'checkout', 'pay', 'orders'].includes(location.hash.slice(1))) render();
  });
})();
