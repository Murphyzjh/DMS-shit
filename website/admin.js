"use strict";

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
    name: "举报",
    copy: "查看举报原因和商品信息，核实后记录处理结果。",
    search: "搜索商品、举报编号或举报人",
    filters: ["pending", "approved", "rejected", "all"],
  },
  users: {
    label: "用户管理",
    name: "用户",
    copy: "查看用户有多少件不同商品被确认违规，并管理账号状态。",
    search: "搜索昵称、用户编号或邮箱",
    filters: ["all", "active", "banned"],
    columns: ["用户", "已确认违规商品", "账号状态", "操作"],
  },
  products: {
    label: "商品管理",
    name: "商品",
    copy: "查看商品和发布者，下架违规或不宜继续展示的商品。",
    search: "搜索商品、编号或发布者",
    filters: ["all", "available", "reserved", "sold", "removed"],
    columns: ["商品", "卖家", "价格", "商品状态", "操作"],
  },
  orders: {
    label: "订单信息",
    name: "订单",
    copy: "按状态查看订单，打开详情可查询买家、商品和交接信息。",
    search: "搜索订单号、商品或买家",
    filters: ["all", "completed", "unfinished", "cancelled"],
    columns: ["订单", "买家", "金额", "订单状态", "操作"],
  },
};

const statuses = {
  all: "全部", pending: "待处理", approved: "已核实", rejected: "已驳回",
  active: "正常", banned: "已封禁", available: "在售", reserved: "已预订", sold: "已售出",
  removed: "已下架", completed: "已完成", unfinished: "未完成", cancelled: "已取消",
};
const actions = {
  approve: { title: "核实举报", confirm: "确认核实", summary: "核实后按不同商品累计违规次数。符合下架条件的商品会下架，交易中和已售商品保留当前状态。" },
  reject: { title: "驳回举报", confirm: "确认驳回", summary: "举报将标记为已驳回，此次举报不计入违规次数。" },
  suspend: { title: "封禁账号", confirm: "封禁账号", summary: "封禁后该账号无法登录，历史记录继续保留。" },
  reinstate: { title: "解封账号", confirm: "解封账号", summary: "解封后该账号可以重新登录，历史举报和违规计数继续保留。" },
  remove: { title: "下架商品", confirm: "确认下架", summary: "下架后商品将退出公开集市，现有订单和举报记录继续保留。" },
};
const money = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });
const csrf = document.querySelector('meta[name="csrf-token"]').content;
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
const listTiming = document.querySelector("#admin-list-time");
const actionTiming = document.querySelector("#admin-action-time");
const queryDetails = document.querySelector("#admin-query-details");
const recentTimings = new Map();
let section;
let filter;
let selectedReport;
let page = 1;
let listController;
let detailController;
let searchTimer;
let returnFocus;
let toastTimer;
let writing = false;

async function adminApi(params, options = {}) {
  const url = new URL("api/admin.php", location.href);
  url.search = new URLSearchParams(params);
  const request = { cache: "no-store", signal: options.signal };
  if (options.body) {
    request.method = "POST";
    request.headers = { "Content-Type": "application/json", "X-CSRF": csrf };
    request.body = JSON.stringify(options.body);
  }
  const response = await fetch(url, request);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) {
    const error = new Error(data?.error || "后台请求失败，请稍后重试。");
    error.timing = data;
    throw error;
  }
  return data;
}

function measure(data, label, scope, container) {
  const queries = data?.queries ?? [];
  window.showQueryTiming(queries.length ? data.ms : null, label + " SQL 耗时", 2000, container);
  if (queries.length) recentTimings.set(scope, queries);
  else recentTimings.delete(scope);
  renderTimingDetails();
}

function renderTimingDetails() {
  queryDetails.hidden = !recentTimings.size;
  const list = document.createDocumentFragment();
  for (const [scope, queries] of recentTimings) {
    for (const query of queries) {
      const item = document.createElement("li");
      item.textContent = `${scope} · ${query.label} ${query.ms.toFixed(2)} ms`;
      list.append(item);
    }
  }
  queryDetails.querySelector("ul").replaceChildren(list);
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

function thumb(product) {
  if (!product.imageId) return '<span class="thumb" aria-hidden="true"></span>';
  return `<img class="thumb" src="api/image.php?id=${Number(product.imageId)}" alt="" width="40" height="43">`;
}

function record(mark, title, subtitle) {
  return `<span class="record">${mark}<span class="record-text">
    <span class="record-name">${escapeHtml(title)}</span>
    <span class="record-meta">${escapeHtml(subtitle)}</span>
  </span></span>`;
}

function facts(entries) {
  return '<dl class="facts">' + entries.map(([term, value]) =>
    `<div><dt>${term}</dt><dd>${escapeHtml(value ?? "—")}</dd></div>`
  ).join("") + "</dl>";
}

function button(action, id, label, modifier = "") {
  return `<button type="button" class="admin-button ${modifier}" data-action="${action}" data-id="${Number(id)}">${label}</button>`;
}

function note(title, text = "", action = "") {
  return `<div class="admin-empty" role="status"><strong>${title}</strong>
    ${text ? "<p>" + escapeHtml(text) + "</p>" : ""}${action}</div>`;
}

function renderFilters(counts = {}) {
  filters.innerHTML = sections[section].filters.map(status =>
    `<button type="button" class="status-filter" data-filter="${status}" aria-pressed="${status === filter}">
      ${statuses[status]}${counts[status] === undefined ? "" : ` <span class="filter-count">${counts[status]}</span>`}
    </button>`
  ).join("");
}

function reportBoard(rows, total) {
  const list = rows.map(row =>
    `<button type="button" class="queue-item" data-report="${row.id}" aria-pressed="${String(row.id) === selectedReport}">
      ${record(thumb(row), row.title, "举报 " + row.id + " · " + row.date)}${badge(row.status)}
    </button>`
  ).join("");
  return `<div class="review-board">
    <div class="review-queue">
      <div class="queue-caption"><strong>举报列表</strong><span>${total} 条</span></div>
      <div class="queue-list">${list}</div>
    </div>
    <article class="review-detail" id="report-detail" aria-label="举报详情"></article>
  </div>`;
}

function reportDetail(row) {
  const reportActions = row.status === "pending"
    ? `<div class="review-actions">${button("reject", row.id, "驳回举报")}${button("approve", row.id, "核实举报", "strong")}</div>`
    : "";
  return `<div class="detail-top"><span class="reference">举报 ${row.id}</span>${badge(row.status)}</div>
    <div class="subject">${thumb(row)}<div>
      <h3>${escapeHtml(row.title)}</h3><p>${row.productId} · ${statuses[row.productStatus]}</p>
    </div></div>
    <div class="review-reason"><strong>举报原因</strong><p>${escapeHtml(row.reason)}</p></div>
    ${facts([
      ["举报人", row.reporter], ["卖家", row.seller],
      ["提交时间", row.date], ["卖家已确认违规商品", row.confirmedCount + " 件"],
      ...(row.reviewedAt ? [["审核时间", row.reviewedAt], ["审核人", row.reviewer]] : []),
    ])}
    <div class="timing-corner admin-inline-timing" role="status"></div>
    ${reportActions}`;
}

function tableRow(row) {
  if (section === "users") {
    const avatar = '<span class="person-mark" aria-hidden="true">' + escapeHtml(row.name[0] || "?") + "</span>";
    const action = row.status === "banned"
      ? button("reinstate", row.id, "解封")
      : button("suspend", row.id, "封禁", "danger");
    const countClass = Number(row.confirmedCount) >= 3 ? "numeric warning-number" : "numeric";
    return [
      record(avatar, row.name, row.id + " · " + row.email),
      `<span class="${countClass}">${row.confirmedCount} 件</span>`, badge(row.status), action,
    ];
  }
  if (section === "products") {
    const action = row.status === "available" ? button("remove", row.id, "下架", "danger") : "—";
    return [record(thumb(row), row.title, row.id), escapeHtml(row.seller), money.format(row.price), badge(row.status), action];
  }
  return [record(thumb(row), row.orderNo, row.title), escapeHtml(row.buyer), money.format(row.amount),
    badge(row.status), button("order", row.id, "查看详情")];
}

function table(rows) {
  const columns = sections[section].columns;
  const head = columns.map(label => `<th scope="col">${label}</th>`).join("");
  const body = rows.map(row =>
    "<tr>" + tableRow(row).map((value, i) => {
      const label = i > 0 && i < columns.length - 1 ? ` data-label="${columns[i]}"` : "";
      return `<td${label}>${value}</td>`;
    }).join("") + "</tr>"
  ).join("");
  return `<div class="table-wrap"><table class="admin-table">
    <thead><tr>${head}</tr></thead><tbody>${body}</tbody>
  </table></div>`;
}

function pagination(data) {
  return `<div class="admin-pagination"><span>共 ${data.total} 条记录</span>
    ${data.pages > 1 ? `<div>
      <button class="admin-button" type="button" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>上一页</button>
      <span>${page} / ${data.pages}</span>
      <button class="admin-button" type="button" data-page="${page + 1}" ${page >= data.pages ? "disabled" : ""}>下一页</button>
    </div>` : ""}
  </div>`;
}

async function loadList() {
  listController?.abort();
  detailController?.abort();
  const controller = new AbortController();
  listController = controller;
  const config = sections[section];
  results.innerHTML = note("正在查询" + config.name + "…");
  recentTimings.delete("详情");
  try {
    const data = await adminApi({ section, status: filter, q: search.value.trim(), page }, { signal: controller.signal });
    if (controller.signal.aborted) return;
    measure(data, config.name + "列表", "列表", listTiming);
    nav.querySelector(".nav-count").textContent = data.pending;
    const focusedFilter = filters.contains(document.activeElement) ? document.activeElement.dataset.filter : "";
    renderFilters(data.counts);
    if (focusedFilter) filters.querySelector(`[data-filter="${focusedFilter}"]`)?.focus({ preventScroll: true });
    page = data.page;
    if (!data.rows.length) {
      results.innerHTML = note("没有符合条件的记录", "可以更换关键词或切换状态筛选。", button("clear", 0, "清除筛选"));
      return;
    }
    if (section === "reports") {
      if (!data.rows.some(row => String(row.id) === selectedReport)) selectedReport = String(data.rows[0].id);
      results.innerHTML = reportBoard(data.rows, data.total) + pagination(data);
      void loadReport(selectedReport, false);
    } else {
      results.innerHTML = table(data.rows) + pagination(data);
    }
  } catch (error) {
    if (controller.signal.aborted) return;
    measure(error.timing, config.name + "列表", "列表", listTiming);
    results.innerHTML = note("查询失败", error.message, button("retry", 0, "重新查询"));
  }
}

async function loadReport(id, keepFocus = true) {
  const panel = results.querySelector("#report-detail");
  if (!panel) return;
  detailController?.abort();
  const controller = new AbortController();
  detailController = controller;
  selectedReport = id;
  for (const entry of results.querySelectorAll("[data-report]")) {
    entry.setAttribute("aria-pressed", String(entry.dataset.report === id));
  }
  if (keepFocus) results.querySelector('[data-report][aria-pressed="true"]')?.focus({ preventScroll: true });
  panel.innerHTML = note("正在查询举报详情…");
  try {
    const data = await adminApi({ section: "reports", id }, { signal: controller.signal });
    if (controller.signal.aborted) return;
    panel.innerHTML = reportDetail(data.row);
    measure(data, "举报详情", "详情", panel.querySelector(".timing-corner"));
  } catch (error) {
    if (controller.signal.aborted) return;
    panel.innerHTML = note("举报详情查询失败", error.message, button("retry-report", id, "重试")) +
      '<div class="timing-corner admin-inline-timing" role="status"></div>';
    measure(error.timing, "举报详情", "详情", panel.querySelector(".timing-corner"));
  }
}

function changeSection() {
  const key = location.hash.slice(1);
  const next = Object.hasOwn(sections, key) ? key : "reports";
  if (next === section) return;
  clearTimeout(searchTimer);
  section = next;
  const config = sections[section];
  filter = config.filters[0];
  page = 1;
  selectedReport = "";
  search.value = "";
  search.placeholder = config.search;
  searchLabel.textContent = config.search;
  heading.textContent = config.label;
  copy.textContent = config.copy;
  for (const link of nav.querySelectorAll("a")) {
    if (link.hash === "#" + section) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  recentTimings.clear();
  window.showQueryTiming(null, "", 2000, listTiming);
  window.showQueryTiming(null, "", 2000, actionTiming);
  renderTimingDetails();
  renderFilters();
  void loadList();
}

function openDialog(title, content, source) {
  returnFocus = source;
  dialogContent.innerHTML = `<div class="dialog-heading">
    <h2 id="dialog-title">${title}</h2>
    <button type="button" class="admin-button close-dialog" data-close aria-label="关闭">${icon("close")}</button>
  </div>${content}`;
  dialog.showModal();
}

async function inspectOrder(id, source) {
  openDialog("订单详情", note("正在查询订单详情…"), source);
  const displayed = dialog.querySelector(".admin-empty");
  try {
    const data = await adminApi({ section: "orders", id });
    if (!displayed.isConnected || !dialog.open) return;
    const row = data.row;
    displayed.outerHTML = `<div class="order-product">${record(thumb(row), row.title, "商品 " + row.productId)}</div>
      ${facts([
        ["订单编号", row.orderNo], ["订单状态", statuses[row.status]], ["买家", row.buyer], ["卖家", row.seller],
        ["订单金额", money.format(row.amount)], ["下单时间", row.date],
        ["交接地点", row.delivery || "—"], ["完成时间", row.completedAt],
      ])}<div class="timing-corner admin-inline-timing" role="status"></div>`;
    measure(data, "订单详情", "详情", dialog.querySelector(".timing-corner"));
  } catch (error) {
    if (!displayed.isConnected || !dialog.open) return;
    displayed.outerHTML = note("订单详情查询失败", error.message) +
      '<div class="timing-corner admin-inline-timing" role="status"></div>';
    measure(error.timing, "订单详情", "详情", dialog.querySelector(".timing-corner"));
  }
}

function showToast(message) {
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.textContent = ""; }, 5200);
}

async function writeAction(target) {
  if (writing) return;
  writing = true;
  target.disabled = true;
  const { confirm: action, id } = target.dataset;
  const config = actions[action];
  try {
    const data = await adminApi({}, { body: { action, id: Number(id) } });
    measure(data, config.title, "操作", actionTiming);
    if (dialog.open) dialog.close();
    showToast(data.message);
    await loadList();
  } catch (error) {
    const container = dialog.open ? dialog.querySelector(".timing-corner") : actionTiming;
    measure(error.timing, config.title, "操作", container);
    if (dialog.open) dialog.querySelector(".dialog-error").textContent = error.message;
    else showToast(error.message);
  } finally {
    writing = false;
    target.disabled = false;
  }
}

nav.innerHTML = Object.entries(sections).map(([key, config]) =>
  `<a href="#${key}" class="admin-nav-link">${icon(key)}<span>${config.label}</span>
    ${key === "reports" ? '<span class="nav-count"></span>' : ""}
  </a>`
).join("");

filters.addEventListener("click", event => {
  const target = event.target.closest("[data-filter]");
  if (!target) return;
  clearTimeout(searchTimer);
  filter = target.dataset.filter;
  page = 1;
  for (const item of filters.querySelectorAll("[data-filter]")) {
    item.setAttribute("aria-pressed", String(item === target));
  }
  void loadList();
});
search.addEventListener("input", () => {
  page = 1;
  clearTimeout(searchTimer);
  listController?.abort();
  detailController?.abort();
  searchTimer = setTimeout(loadList, 240);
});
results.addEventListener("click", event => {
  const target = event.target.closest("button");
  if (!target) return;
  const { action, id, report } = target.dataset;
  if (report) {
    void loadReport(report);
  } else if (target.dataset.page) {
    page = Number(target.dataset.page);
    void loadList();
  } else if (action === "clear") {
    search.value = "";
    filter = "all";
    page = 1;
    search.focus();
    void loadList();
  } else if (action === "retry") {
    void loadList();
  } else if (action === "retry-report") {
    void loadReport(id);
  } else if (action === "order") {
    void inspectOrder(id, target);
  } else if (actions[action] && !writing) {
    const config = actions[action];
    openDialog(config.title, `<p>${config.summary}</p><p class="dialog-error" role="alert"></p>
      <div class="timing-corner admin-inline-timing" role="status"></div><div class="review-actions">
      <button type="button" class="admin-button" data-close autofocus>取消</button>
      <button type="button" class="admin-button strong" data-confirm="${action}" data-id="${id}">${config.confirm}</button>
    </div>`, target);
  }
});

dialog.addEventListener("click", event => {
  const confirm = event.target.closest("[data-confirm]");
  if (confirm) void writeAction(confirm);
  else if (!writing && (event.target.closest("[data-close]") || event.target === dialog)) dialog.close();
});
dialog.addEventListener("cancel", event => { if (writing) event.preventDefault(); });
dialog.addEventListener("close", () => {
  if (returnFocus?.isConnected) returnFocus.focus();
  else heading.focus();
});
window.addEventListener("hashchange", changeSection);
changeSection();
