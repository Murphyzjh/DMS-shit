"use strict";

const seed = {
  users: [
    { id: "U-240127", name: "林知远", email: "u240127@example.test", status: "active" },
    { id: "U-240206", name: "许清禾", email: "u240206@example.test", status: "active" },
    { id: "U-240331", name: "周以宁", email: "u240331@example.test", status: "active" },
    { id: "U-240408", name: "陈景行", email: "u240408@example.test", status: "suspended" },
    { id: "U-240523", name: "宋苒", email: "u240523@example.test", status: "active" },
  ],
  products: [
    { id: "P-021", title: "索尼无线降噪耳机", sellerId: "U-240127", image: "headphones.jpg", price: 480, status: "available" },
    { id: "P-018", title: "奶油白护眼台灯", sellerId: "U-240206", image: "lamp.jpg", price: 68, status: "reserved" },
    { id: "P-016", title: "经济学原理 · 上下册", sellerId: "U-240331", image: "books.jpg", price: 42, status: "available" },
    { id: "P-011", title: "索尼便携耳机", sellerId: "U-240127", image: "headphones.jpg", price: 120, status: "removed" },
    { id: "P-009", title: "基础经济学教材", sellerId: "U-240127", image: "books.jpg", price: 25, status: "removed" },
    { id: "P-008", title: "桌面阅读台灯", sellerId: "U-240523", image: "lamp.jpg", price: 54, status: "sold" },
  ],
  reports: [
    { id: "R-0028", productId: "P-021", reporterId: "U-240331", status: "pending", date: "2026-11-17 16:20", reason: "商品描述注明功能正常，但卖家在私聊中提到右耳有断连问题，页面上没有说明。请核实商品描述。" },
    { id: "R-0027", productId: "P-018", reporterId: "U-240523", status: "pending", date: "2026-11-17 14:08", reason: "商品照片与标注的款式不一致，想确认照片是否为卖家自己的实拍。" },
    { id: "R-0026", productId: "P-016", reporterId: "U-240206", status: "pending", date: "2026-11-17 11:40", reason: "商品介绍写的是上下两册，卖家回复说目前只有上册。" },
    { id: "R-0025", productId: "P-021", reporterId: "U-240523", status: "pending", date: "2026-11-16 18:22", reason: "卖家说耳机右侧偶尔断开连接，商品发布时没有标注这个问题。" },
    { id: "R-0024", productId: "P-008", reporterId: "U-240408", status: "rejected", date: "2026-11-15 15:12", reviewedAt: "2026-11-16 10:30", reason: "怀疑台灯缺少电源线。交接前已由卖家补充照片，确认配件齐全。" },
    { id: "R-0022", productId: "P-011", reporterId: "U-240206", status: "approved", date: "2026-11-14 12:20", reviewedAt: "2026-11-15 09:05", reason: "商品图片和描述的型号不一致，卖家确认标错型号。" },
    { id: "R-0020", productId: "P-009", reporterId: "U-240331", status: "approved", date: "2026-11-12 14:30", reviewedAt: "2026-11-13 12:40", reason: "商品描述未注明缺页，已核实教材存在缺页。" },
  ],
  orders: [
    { id: "HS-1117-024", productId: "P-018", buyerId: "U-240523", amount: 68, status: "pending_payment", date: "2026-11-17 15:26", delivery: "图书馆一楼" },
    { id: "HS-1117-021", productId: "P-016", buyerId: "U-240206", amount: 42, status: "canceled", date: "2026-11-17 12:05", delivery: "教学楼大厅" },
    { id: "HS-1116-016", productId: "P-008", buyerId: "U-240331", amount: 54, status: "completed", date: "2026-11-16 09:14", completedAt: "2026-11-17 10:45", delivery: "学生中心" },
    { id: "HS-1115-011", productId: "P-011", buyerId: "U-240206", amount: 120, status: "canceled", date: "2026-11-15 08:40", delivery: "图书馆一楼" },
  ],
};

const icons = {
  reports: '<path d="M5 21V4m0 1c4-3 7 2 11-1v10c-4 3-7-2-11 1"/>',
  users: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/>',
  products: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M4 10h16m-11 4h6M8 6V4h8v2"/>',
  orders: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};

const sections = {
  reports: {
    label: "举报处理",
    copy: "查看举报原因和商品信息，核实后记录处理结果。",
    search: "搜索商品、举报编号或举报人",
    defaultFilter: "pending",
    filters: ["pending", "approved", "rejected", "all"],
  },
  users: {
    label: "用户管理",
    copy: "查看用户有多少件不同商品被确认违规，并管理账号状态。",
    search: "搜索昵称、用户编号或邮箱",
    filters: ["all", "active", "suspended"],
  },
  products: {
    label: "商品管理",
    copy: "查看商品和发布者，下架违规或不宜继续展示的商品。",
    search: "搜索商品、编号或发布者",
    filters: ["all", "available", "reserved", "sold", "removed"],
  },
  orders: {
    label: "订单信息",
    copy: "按状态查看订单，打开详情可查询买家、商品和交接信息。",
    search: "搜索订单号、商品或买家",
    filters: ["all", "completed", "unfinished", "canceled"],
  },
};

const statuses = {
  all: "全部",
  pending: "待处理",
  approved: "已核实",
  rejected: "已驳回",
  active: "正常",
  suspended: "已封禁",
  available: "在售",
  reserved: "已预订",
  sold: "已售出",
  removed: "已下架",
  completed: "已完成",
  unfinished: "未完成",
  canceled: "已取消",
};

const storageKey = "huishi-admin-demo-v1";
const savedStatuses = {
  users: ["active", "suspended"],
  products: ["available", "reserved", "sold", "removed"],
  reports: ["pending", "approved", "rejected"],
};
const suspensionThreshold = 3;
const money = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY", maximumFractionDigits: 2 });
const clock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "short",
});
const state = restoreDemo();
const nav = document.querySelector("#admin-nav");
const heading = document.querySelector("#workspace-title");
const copy = document.querySelector("#workspace-copy");
const filters = document.querySelector("#status-filters");
const search = document.querySelector("#admin-search");
const searchLabel = document.querySelector("#search-label");
const results = document.querySelector("#workspace-results");
const dialog = document.querySelector("#admin-dialog");
const dialogContent = document.querySelector("#dialog-content");
const toast = document.querySelector("#admin-toast");
let section;
let filter;
let selectedReport;
let returnFocus;
let toastTimer;
let confirmAction;

function restoreDemo() {
  const demo = structuredClone(seed);
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    for (const [type, accepted] of Object.entries(savedStatuses)) {
      for (const entry of demo[type]) {
        const update = saved?.[type]?.find(record => record?.id === entry.id);
        if (!accepted.includes(update?.status)) continue;
        entry.status = update.status;
        if (type === "reports" && typeof update.reviewedAt === "string") entry.reviewedAt = update.reviewedAt;
      }
    }
  } catch {
    // A fresh demo also works when local storage is unavailable.
  }
  return demo;
}

function commit(message) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    message += "（仅保留在当前页面）";
  }
  render();
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.textContent = ""; }, 4200);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24">' + icons[name] + "</svg>";
}

function badge(status) {
  return '<span class="status-pill ' + status + '">' + statuses[status] + "</span>";
}

function find(type, id) {
  return state[type].find(entry => entry.id === id);
}

function countConfirmedProducts(sellerId) {
  const approvedIds = state.reports
    .filter(report => report.status === "approved" && find("products", report.productId).sellerId === sellerId)
    .map(report => report.productId);
  return new Set(approvedIds).size;
}

function displayStatus(entry) {
  if (section !== "orders" || ["completed", "canceled"].includes(entry.status)) return entry.status;
  return "unfinished";
}

function searchable(entry) {
  switch (section) {
    case "users": return [entry.id, entry.name, entry.email];
    case "products": return [entry.id, entry.title, find("users", entry.sellerId).name];
    case "orders": return [entry.id, find("products", entry.productId).title, find("users", entry.buyerId).name];
    case "reports": return [entry.id, find("products", entry.productId).title, find("users", entry.reporterId).name];
  }
}

function renderNavigation() {
  const pending = state.reports.filter(report => report.status === "pending").length;
  for (const link of nav.querySelectorAll("a")) {
    const key = link.hash.slice(1);
    if (key === section) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
    if (key === "reports") {
      const count = link.querySelector(".nav-count");
      count.textContent = pending;
      count.setAttribute("aria-label", pending + " 条待处理");
    }
  }
}

function renderFilters() {
  filters.innerHTML = sections[section].filters.map(status => {
    const count = state[section].filter(entry => status === "all" || displayStatus(entry) === status).length;
    return `<button type="button" class="status-filter" data-filter="${status}" aria-pressed="${status === filter}">
      ${statuses[status]} <span class="filter-count">${count}</span>
    </button>`;
  }).join("");
}

function thumb(product) {
  return `<img class="thumb" src="assets/${product.image}" alt="" width="40" height="43">`;
}

function record(mark, title, subtitle) {
  return `<span class="record">${mark}<span class="record-text">
    <span class="record-name">${escapeHtml(title)}</span>
    <span class="record-meta">${escapeHtml(subtitle)}</span>
  </span></span>`;
}

function facts(entries) {
  return '<dl class="facts">' + entries.map(([term, value]) =>
    `<div><dt>${term}</dt><dd>${escapeHtml(value)}</dd></div>`
  ).join("") + "</dl>";
}

function button(action, id, label, modifier = "") {
  return `<button type="button" class="admin-button ${modifier}" data-action="${action}" data-id="${id}">${label}</button>`;
}

function reportDetail(report) {
  const product = find("products", report.productId);
  const seller = find("users", product.sellerId);
  const reporter = find("users", report.reporterId);
  const reviewed = report.reviewedAt ? [["审核时间", report.reviewedAt]] : [];
  const actions = report.status === "pending"
    ? `<div class="review-actions">
        ${button("reject", report.id, "驳回举报")}
        ${button("approve", report.id, product.status === "removed" ? "核实属实" : "核实并下架", "strong")}
      </div>` : "";

  return `<article class="review-detail" aria-label="举报详情">
    <div class="detail-top"><span class="reference">举报 ${report.id}</span>${badge(report.status)}</div>
    <div class="subject">${thumb(product)}<div>
      <h3>${escapeHtml(product.title)}</h3>
      <p>${product.id} · ${statuses[product.status]}</p>
    </div></div>
    <div class="review-reason"><strong>举报原因</strong><p>${escapeHtml(report.reason)}</p></div>
    ${facts([
      ["举报人", reporter.name], ["卖家", seller.name],
      ["提交时间", report.date], ["卖家已确认违规商品", countConfirmedProducts(seller.id) + " 件"],
      ...reviewed,
    ])}
    ${actions}
  </article>`;
}

function reportBoard(entries) {
  const active = entries.find(entry => entry.id === selectedReport) ?? entries[0];
  selectedReport = active.id;
  const list = entries.map(entry => {
    const product = find("products", entry.productId);
    return `<button type="button" class="queue-item" data-report="${entry.id}" aria-pressed="${entry.id === active.id}">
      ${record(thumb(product), product.title, entry.id + " · " + entry.date)}
      ${badge(entry.status)}
    </button>`;
  }).join("");

  return `<div class="review-board">
    <div class="review-queue">
      <div class="queue-caption"><strong>举报列表</strong><span>${entries.length} 条</span></div>
      <div class="queue-list">${list}</div>
    </div>
    ${reportDetail(active)}
  </div>`;
}

function tableRow(entry) {
  if (section === "users") {
    const count = countConfirmedProducts(entry.id);
    const person = '<span class="person-mark" aria-hidden="true">' + escapeHtml(entry.name[0]) + "</span>";
    const action = entry.status === "suspended"
      ? button("reinstate", entry.id, "解封")
      : button("suspend", entry.id, "封禁", "danger");
    return [
      record(person, entry.name, entry.id + " · " + entry.email),
      '<span class="numeric ' + (count >= suspensionThreshold ? "warning-number" : "") + '">' + count + " 件</span>",
      badge(entry.status), action,
    ];
  }
  if (section === "products") {
    const seller = find("users", entry.sellerId);
    const action = entry.status === "removed" ? "—" : button("remove", entry.id, "下架", "danger");
    return [record(thumb(entry), entry.title, entry.id), escapeHtml(seller.name), money.format(entry.price), badge(entry.status), action];
  }
  const product = find("products", entry.productId);
  const buyer = find("users", entry.buyerId);
  return [record(thumb(product), entry.id, product.title), escapeHtml(buyer.name), money.format(entry.amount),
    badge(displayStatus(entry)), button("order", entry.id, "查看详情")];
}

function table(entries) {
  const columns = {
    users: ["用户", "已确认违规商品", "账号状态", "操作"],
    products: ["商品", "卖家", "价格", "商品状态", "操作"],
    orders: ["订单", "买家", "金额", "订单状态", "操作"],
  }[section];

  const head = columns.map(label => `<th scope="col">${label}</th>`).join("");
  const rows = entries.map(entry =>
    "<tr>" + tableRow(entry).map((value, i) => {
      const label = i > 0 && i < columns.length - 1 ? ` data-label="${columns[i]}"` : "";
      return `<td${label}>${value}</td>`;
    }).join("") + "</tr>"
  ).join("");

  return `<div class="table-wrap"><table class="admin-table">
    <thead><tr>${head}</tr></thead><tbody>${rows}</tbody>
  </table></div><p class="results-caption">共 ${entries.length} 条记录</p>`;
}

function renderResults() {
  const keyword = search.value.trim().toLowerCase();
  const entries = state[section].filter(entry =>
    (filter === "all" || displayStatus(entry) === filter) &&
    searchable(entry).some(value => value.toLowerCase().includes(keyword))
  );

  if (!entries.length) {
    results.innerHTML = `<div class="table-wrap admin-empty">${icon("search")}<strong>没有符合条件的记录</strong>
      <p>可以更换关键词或切换状态筛选。</p>${button("clear", "", "清除筛选")}</div>`;
  } else {
    results.innerHTML = section === "reports" ? reportBoard(entries) : table(entries);
  }
}

function render() {
  renderNavigation();
  renderFilters();
  renderResults();
}

function changeSection() {
  const key = location.hash.slice(1);
  const next = Object.hasOwn(sections, key) ? key : "reports";
  if (next === section) return;
  section = next;
  const config = sections[section];
  filter = config.defaultFilter ?? "all";
  selectedReport = undefined;
  search.value = "";
  search.placeholder = config.search;
  searchLabel.textContent = config.search;
  heading.textContent = config.label;
  copy.textContent = config.copy;
  render();
}

function openDialog(title, body, source) {
  returnFocus = source;
  dialogContent.innerHTML = `<div class="dialog-heading">
    <h2 id="dialog-title">${title}</h2>
    <button type="button" class="admin-button close-dialog" data-close aria-label="关闭">${icon("close")}</button>
  </div>${body}`;
  dialog.showModal();
}

function ask(title, summary, actionLabel, source, action) {
  confirmAction = action;
  openDialog(title, `<p>${summary}</p><div class="review-actions">
    <button type="button" class="admin-button" data-close autofocus>取消</button>
    <button type="button" class="admin-button strong" data-confirm>${actionLabel}</button>
  </div>`, source);
  dialog.querySelector("[autofocus]").focus();
}

function inspectOrder(order, source) {
  const product = find("products", order.productId);
  const buyer = find("users", order.buyerId);
  const seller = find("users", product.sellerId);
  openDialog("订单详情", `
    <div class="order-product">${record(thumb(product), product.title, "商品 " + product.id)}</div>
    ${facts([
      ["订单编号", order.id], ["订单状态", statuses[displayStatus(order)]],
      ["买家", buyer.name], ["卖家", seller.name],
      ["订单金额", money.format(order.amount)], ["下单时间", order.date],
      ["交接地点", order.delivery], ["完成时间", order.completedAt ?? "—"],
    ])}
  `, source);
}

function confirmReport(report, action, source) {
  if (report.status !== "pending") return;
  const product = find("products", report.productId);
  const seller = find("users", product.sellerId);
  const approve = action === "approve";
  const before = countConfirmedProducts(seller.id);
  const alreadyCounted = state.reports.some(entry => entry.productId === product.id && entry.status === "approved");
  const willSuspend = approve && !alreadyCounted && before === suspensionThreshold - 1 && seller.status === "active";

  const summary = approve
    ? "举报将标记为已核实，商品将设为已下架。" + (willSuspend ? "这是该卖家第 3 件被确认违规的商品，账号会同时封禁。" : "")
    : "举报将标记为已驳回，卖家的违规商品数保持不变。";
  ask(approve ? "核实举报" : "驳回举报", summary, approve ? "确认核实" : "确认驳回", source, () => {
    report.status = approve ? "approved" : "rejected";
    report.reviewedAt = clock.format(new Date());
    if (approve) product.status = "removed";
    if (willSuspend) seller.status = "suspended";
    commit(willSuspend ? "举报已核实，商品已下架，卖家账号已封禁。" : approve ? "举报已核实，商品已下架。" : "举报已驳回。");
  });
}

function changeUser(user, action, source) {
  const suspend = action === "suspend";
  const title = suspend ? "封禁账号" : "解封账号";
  const consequence = suspend ? "封禁后该账号无法发布新商品或结算。" : "解封后该账号可以恢复发布和结算。历史违规记录继续保留。";
  ask(title, `确认${suspend ? "封禁" : "解封"} ${escapeHtml(user.name)}？${consequence}`, title, source, () => {
    user.status = suspend ? "suspended" : "active";
    commit(suspend ? "账号已封禁。" : "账号已解封。");
  });
}

function removeProduct(product, source) {
  ask("下架商品", `确认下架「${escapeHtml(product.title)}」？现有订单和举报记录继续保留。`, "确认下架", source, () => {
    product.status = "removed";
    commit("商品已下架。");
  });
}

nav.innerHTML = Object.entries(sections).map(([key, config]) =>
  `<a href="#${key}" class="admin-nav-link">${icon(key)}<span>${config.label}</span>
    ${key === "reports" ? '<span class="nav-count"></span>' : ""}
  </a>`
).join("");

filters.addEventListener("click", event => {
  const target = event.target.closest("[data-filter]");
  if (!target) return;
  filter = target.dataset.filter;
  renderFilters();
  filters.querySelector('[aria-pressed="true"]').focus();
  renderResults();
});
search.addEventListener("input", renderResults);
results.addEventListener("click", event => {
  const target = event.target.closest("button");
  if (!target) return;
  if (target.dataset.report) {
    selectedReport = target.dataset.report;
    const scrollTop = results.querySelector(".queue-list").scrollTop;
    renderResults();
    results.querySelector(".queue-list").scrollTop = scrollTop;
    results.querySelector('[data-report][aria-pressed="true"]').focus({ preventScroll: true });
    return;
  }

  const { action, id } = target.dataset;
  switch (action) {
    case "clear":
      search.value = "";
      filter = "all";
      render();
      search.focus();
      break;
    case "order": inspectOrder(find("orders", id), target); break;
    case "approve":
    case "reject": confirmReport(find("reports", id), action, target); break;
    case "suspend":
    case "reinstate": changeUser(find("users", id), action, target); break;
    case "remove": removeProduct(find("products", id), target); break;
  }
});

dialog.addEventListener("click", event => {
  if (event.target.closest("[data-confirm]")) {
    const action = confirmAction;
    dialog.close();
    action?.();
  } else if (event.target.closest("[data-close]") || event.target === dialog) {
    dialog.close();
  }
});
dialog.addEventListener("close", () => {
  confirmAction = undefined;
  if (returnFocus?.isConnected) returnFocus.focus();
  else (results.querySelector('[aria-pressed="true"]') ?? results.querySelector("button") ?? heading).focus();
});
window.addEventListener("hashchange", changeSection);
changeSection();
