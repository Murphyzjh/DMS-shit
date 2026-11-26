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
    if (item.status !== 'cancelled') {
      actions.push('<button type="button" data-inspect="' + item.order_id + '">验货卡</button>');
    }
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
    if (item.meetup_place && ['paid', 'awaiting_meetup'].includes(item.status)) {
      actions.push('<button type="button" data-calendar="' + item.order_id + '">加入日历</button>');
    }
    const handover = item.meetup_code
      ? '<div class="handover-code"><span>面交码</span><strong>' + escapeHTML(item.meetup_code) + '</strong>'
        + '<small>面交时出示给卖家；卖家输入后订单才会进入「待面交」。</small></div>'
      : '';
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
      + '</div></div>' + handover + '</article>';
  }

  /* ---------- 面交验货卡 ----------
   * 按商品分类生成检查清单，纯前端渲染；勾选状态只留在本地，不写库。
   */

  const INSPECT_UNIVERSAL = [
    '商品与订单描述一致（名称、成色、配件）',
    '当面确认没有未披露的瑕疵',
    '确认金额与订单一致，不走私下转账'
  ];

  const INSPECT_LISTS = {
    books: [
      '封面、书名、版本与订单一致',
      '内页无缺页、无水渍、无严重破损',
      '划线、笔记与卖家描述一致（介意就先问清）',
      '随书附件（光盘、卡片、答案册）齐全'
    ],
    digital: [
      '开机、屏幕显示、触摸正常',
      '电池健康与充电口正常',
      '接口、按键、摄像头逐个试一遍',
      '序列号 / 型号与描述一致',
      '配件（充电器、数据线、包装）齐全'
    ],
    dorm: [
      '尺寸与描述一致，放得下你的书桌',
      '无破损、异味、明显污渍',
      '可拆装件、螺丝、说明书齐全',
      '通电或实际使用一次，确认功能正常'
    ],
    sports: [
      '尺码 / 规格与描述一致',
      '磨损程度在可接受范围内',
      '已清洁、无异味',
      '配件（鞋盒、背带、气嘴）齐全'
    ],
    clothing: [
      '尺码标与实际尺码一致',
      '污渍、破损、起球情况当面确认',
      '拉链、纽扣、抽绳、内衬完好',
      '是否已清洗、有无异味'
    ],
    virtual: [
      '文件格式、数量与描述一致',
      '当场打开，确认可下载 / 可访问',
      '确认交付方式（网盘、邮箱或兑换码）',
      '确认不会再次转卖同一份资料'
    ]
  };

  const INSPECT_CATEGORY_LABEL = {
    'Books & Textbooks': '书籍教材',
    'Digital & Electronics': '数码电子',
    'Dorm Supplies': '宿舍生活',
    'Sports & Outing': '运动出行',
    'Clothing & Accessories': '服饰配件',
    'Digital Materials': '虚拟资料'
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
      ['订单号', item.order_no],
      ['商品', item.product_name],
      ['金额', '¥' + Number(item.unit_price || 0).toFixed(2)],
      ['卖家', item.seller],
      ['面交地点', item.meetup_place || '下单时再约'],
      ['联系人', [item.contact_name, item.contact_phone].filter(Boolean).join(' · ')]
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
      + '<h2>面交验货卡</h2></div>'
      + '<button type="button" class="inspect-close" data-inspect-close aria-label="关闭">×</button></div>'
      + '<p class="inspect-meta">' + meta + '</p>'
      + '<section class="inspect-section"><h3>通用核对</h3><ul class="inspect-list">'
      + list(INSPECT_UNIVERSAL, 'iu') + '</ul></section>'
      + '<section class="inspect-section"><h3>' + escapeHTML(INSPECT_CATEGORY_LABEL[item.category_name] || item.category_name || '商品') + ' · 重点检查</h3>'
      + '<ul class="inspect-list">' + list(checklist, 'ic') + '</ul></section>'
      + '<p class="compare-hint">勾选只存在本地，不会上传；当面确认无误再完成交易。</p>'
      + '<div class="inspect-foot">'
      + '<button type="button" class="secondary" data-inspect-copy="' + item.order_id + '">复制清单</button>'
      + '<button type="button" class="primary" data-inspect-print="' + item.order_id + '">打印 / 存 PDF</button>'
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
    const lines = ['会拾 · 面交验货卡', ''];
    inspectMeta(item).forEach(([key, value]) => lines.push(key + '：' + (value || '—')));
    lines.push('', '通用核对');
    INSPECT_UNIVERSAL.forEach(text => lines.push('□ ' + text));
    lines.push('', (INSPECT_CATEGORY_LABEL[item.category_name] || item.category_name || '商品') + ' · 重点检查');
    inspectChecklist(item.category_name).forEach(text => lines.push('□ ' + text));
    lines.push('', '确认无误后再完成交易。');
    return lines.join('\n');
  }

  function copyInspection(item) {
    const text = inspectionPlainText(item);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => toast('清单已复制，可以直接粘贴给卖家'))
        .catch(() => toast('复制失败，请手动选择文本'));
      return;
    }
    const area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); toast('清单已复制'); }
    catch (error) { toast('复制失败，请手动选择文本'); }
    area.remove();
  }

  function printInspection(item) {
    const row = text => '<li>□ ' + escapeHTML(text) + '</li>';
    const universalRows = INSPECT_UNIVERSAL.map(row).join('');
    const categoryRows = inspectChecklist(item.category_name).map(row).join('');
    const meta = inspectMeta(item)
      .map(([key, value]) => '<p>' + escapeHTML(key) + '：' + escapeHTML(String(value || '—')) + '</p>')
      .join('');
    const win = window.open('', '_blank', 'width=720,height=900');
    if (!win) {
      toast('浏览器拦截了新窗口，允许弹窗后重试');
      return;
    }
    win.document.write('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'
      + '<title>面交验货卡 · ' + escapeHTML(item.product_name) + '</title><style>'
      + 'body{font-family:"Microsoft YaHei",Arial,sans-serif;color:#222;max-width:620px;margin:36px auto;padding:0 20px;line-height:1.8}'
      + 'h1{font-size:22px;margin:0 0 6px}h2{font-size:13px;margin:22px 0 8px;letter-spacing:1px}'
      + '.kicker{font-size:9px;letter-spacing:2px;color:#999}'
      + 'p{font-size:12px;margin:4px 0}.brand{font-size:10px;color:#999;letter-spacing:1px}'
      + 'ul{padding:0;margin:0;list-style:none}li{font-size:12px;padding:7px 0;border-bottom:1px dashed #ddd}'
      + '.foot{margin-top:26px;font-size:10px;color:#999}'
      + '</style></head><body>'
      + '<div class="kicker">HUI SHI · CAMPUS MARKET</div><h1>面交验货卡</h1>'
      + '<p class="brand">会拾 · 校园二手交易平台</p>'
      + meta
      + '<h2>通用核对</h2><ul>' + universalRows + '</ul>'
      + '<h2>' + escapeHTML(INSPECT_CATEGORY_LABEL[item.category_name] || item.category_name || '商品') + ' · 重点检查</h2><ul>' + categoryRows + '</ul>'
      + '<p class="foot">确认无误后再完成交易 · 会拾不收取任何费用</p>'
      + '</body></html>');
    win.document.close();
    win.focus();
    win.print();
  }

  /* ---------- 面交日历 ----------
   * 只在本机生成 .ics：面交时间不落库，地点和商品来自订单。
   */

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function defaultHandoverTime() {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    date.setHours(12, 0, 0, 0);
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
      + 'T' + pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  function ensureCalendarDialog() {
    let dialog = document.getElementById('calendar-dialog');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'calendar-dialog';
    dialog.className = 'inspect-dialog';
    document.body.appendChild(dialog);
    return dialog;
  }

  function openCalendar(item) {
    const dialog = ensureCalendarDialog();
    dialog.innerHTML = '<div class="inspect-card calendar-card" data-calendar-card="' + item.order_id + '">'
      + '<div class="inspect-head"><div><span class="inspect-kicker">MEETUP REMINDER</span><h2>加入手机日历</h2></div>'
      + '<button type="button" class="inspect-close" data-calendar-close aria-label="关闭">×</button></div>'
      + '<p class="inspect-meta">' + escapeHTML(item.product_name) + '<br>'
      + '面交地点 ' + escapeHTML(item.meetup_place || '待约定') + ' · 金额 ¥' + Number(item.unit_price || 0).toFixed(2)
      + '<br>订单号 ' + escapeHTML(item.order_no) + '</p>'
      + '<label class="field">面交时间<input type="datetime-local" id="handover-when" value="' + defaultHandoverTime() + '"></label>'
      + '<p class="compare-hint">只在你本机生成 .ics 文件，不上传时间，也不写入数据库。</p>'
      + '<div class="inspect-foot"><button type="button" class="primary" data-calendar-download="' + item.order_id + '">下载日历文件</button></div>'
      + '</div>';
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function closeCalendar() {
    const dialog = document.getElementById('calendar-dialog');
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function icsDate(date) {
    return date.getFullYear() + pad2(date.getMonth() + 1) + pad2(date.getDate())
      + 'T' + pad2(date.getHours()) + pad2(date.getMinutes()) + '00';
  }

  function icsText(value) {
    return String(value || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  }

  function downloadCalendar(item) {
    const input = document.getElementById('handover-when');
    const raw = input && input.value ? input.value : defaultHandoverTime();
    const start = new Date(raw);
    if (Number.isNaN(start.getTime())) {
      toast('请选择一个面交时间');
      return;
    }
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Huishi//Campus Market//CN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:huishi-' + icsText(item.order_no) + '@huishi.local',
      'DTSTAMP:' + stamp,
      'DTSTART:' + icsDate(start),
      'DTEND:' + icsDate(end),
      'SUMMARY:会拾面交 · ' + icsText(item.product_name),
      'LOCATION:' + icsText(item.meetup_place || '校园内约定地点'),
      'DESCRIPTION:' + icsText('订单号 ' + item.order_no + ' · 金额 ¥' + Number(item.unit_price || 0).toFixed(2)
        + ' · 卖家 ' + (item.seller || '') + '\n面交时请核对商品并出示面交码。'),
      'END:VEVENT',
      'END:VCALENDAR'
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'huishi-' + String(item.order_no || item.order_id) + '.ics';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('日历文件已下载，双击即可加入手机日历');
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
    app.innerHTML = '<h1>我的订单 <sup>MY ORDERS</sup></h1><p class="subtitle">查看订单状态，取消或删除已结束的订单记录 · '
      + '<a href="#reports" class="order-reports-link">我的举报 →</a></p>';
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
    const calendarButton = event.target.closest('[data-calendar]');
    if (calendarButton) {
      event.preventDefault();
      const item = lastOrders.find(entry => Number(entry.order_id) === Number(calendarButton.dataset.calendar));
      if (item) openCalendar(item);
      return;
    }
    if (event.target.id === 'calendar-dialog' || event.target.closest('[data-calendar-close]')) {
      closeCalendar();
      return;
    }
    const calendarDownload = event.target.closest('[data-calendar-download]');
    if (calendarDownload) {
      const item = lastOrders.find(entry => Number(entry.order_id) === Number(calendarDownload.dataset.calendarDownload));
      if (item) downloadCalendar(item);
      return;
    }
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

  /* ---------- 我的举报 ----------
   * 举报人能看到自己提交的举报被处理成什么结果，把管理员的动作闭环回买家。
   */

  const REPORT_LABELS = { pending: '待处理', approved: '已核实', rejected: '已驳回' };

  function reportResultText(item) {
    if (item.status === 'pending') {
      return '管理员正在处理，处理完成后这里会显示结果。';
    }
    if (item.status === 'approved') {
      const product = item.product_status === 'removed'
        ? '商品已下架'
        : '商品保留为「' + (item.product_status || '原状态') + '」';
      return '举报属实：' + product + (item.reviewed_at ? ' · 处理时间 ' + item.reviewed_at : '');
    }
    return '管理员未认定违规，商品继续在售' + (item.reviewed_at ? ' · 处理时间 ' + item.reviewed_at : '');
  }

  function reportCardHtml(item) {
    const status = String(item.status || 'pending');
    return '<article class="panel report-card">'
      + '<div class="report-head"><strong>' + escapeHTML(item.product_name || '商品') + '</strong>'
      + '<span class="report-status is-' + escapeHTML(status) + '">' + escapeHTML(REPORT_LABELS[status] || status) + '</span></div>'
      + '<p class="muted">' + escapeHTML(item.created_at || '') + ' · 理由：' + escapeHTML(item.reason || '') + '</p>'
      + '<p class="report-result">' + escapeHTML(reportResultText(item)) + '</p>'
      + '</article>';
  }

  async function renderReportsPage() {
    if (location.hash !== '#reports') return;
    document.body.dataset.page = 'reports';
    document.querySelectorAll('nav a').forEach(link => link.classList.toggle('nav-active', link.hash === '#reports'));
    const heading = '<h1>我的举报 <sup>MY REPORTS</sup></h1><p class="subtitle">你提交的举报与处理结果。</p>';
    app.innerHTML = heading;
    try {
      const data = await purchaseApi('reports.php', { background: true });
      if (location.hash !== '#reports') return;
      if (data.ms) window.showQueryTiming(data.ms, '举报查询耗时');
      const reports = data.reports || [];
      const counts = data.counts || {};
      app.innerHTML = heading
        + '<div class="report-summary">'
        + '<span>待处理 <strong>' + (counts.pending || 0) + '</strong></span>'
        + '<span>已核实 <strong>' + (counts.approved || 0) + '</strong></span>'
        + '<span>已驳回 <strong>' + (counts.rejected || 0) + '</strong></span>'
        + '</div>';
      if (!reports.length) {
        app.insertAdjacentHTML('beforeend', '<div class="panel order-empty"><h2>还没有提交过举报</h2>'
          + '<p>如果发现违规商品，可以在商品详情页提交举报。</p><a class="primary" href="#browse">去集市看看 →</a></div>');
        return;
      }
      app.insertAdjacentHTML('beforeend', '<div class="report-list">' + reports.map(reportCardHtml).join('') + '</div>');
    } catch (error) {
      if (location.hash !== '#reports') return;
      app.insertAdjacentHTML('beforeend', '<div class="panel order-empty"><h2>举报记录加载失败</h2>'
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


