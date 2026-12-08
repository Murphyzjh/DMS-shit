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
    label: "Report handling",
    name: "reports",
    copy: "Review report reasons and product details, then record the outcome.",
    search: "Search product, report ID, or reporter",
    filters: ["pending", "approved", "rejected", "all"],
  },
  users: {
    label: "User management",
    name: "users",
    copy: "See how many distinct products each user has confirmed violations on, and manage account status.",
    search: "Search nickname, user ID, or email",
    filters: ["all", "active", "banned"],
    columns: ["User", "Confirmed violations", "Account status", "Actions"],
  },
  products: {
    label: "Product management",
    name: "products",
    copy: "Review products and sellers, and delist items that break the rules or should no longer be shown.",
    search: "Search product, ID, or seller",
    filters: ["all", "available", "reserved", "sold", "removed"],
    columns: ["Product", "Seller", "Price", "Product status", "Actions"],
  },
  orders: {
    label: "Order information",
    name: "orders",
    copy: "Browse orders by status; open details to see the buyer, product, and handover information.",
    search: "Search order no., product, or buyer",
    filters: ["all", "completed", "unfinished", "cancelled"],
    columns: ["Order", "Buyer", "Amount", "Order status", "Actions"],
  },
};

const statuses = {
  all: "All", pending: "Pending", approved: "Verified", rejected: "Rejected",
  active: "Active", banned: "Banned", available: "For sale", reserved: "Reserved", sold: "Sold",
  removed: "Delisted", completed: "Completed", unfinished: "Unfinished", cancelled: "Cancelled",
};
const actions = {
  approve: { title: "Verify report", confirm: "Confirm verification", summary: "Verification counts violations by distinct product. Products eligible for delisting are delisted; items in progress and sold items keep their current status." },
  reject: { title: "Reject report", confirm: "Confirm rejection", summary: "The report will be marked rejected and will not count toward the violation total." },
  suspend: { title: "Ban account", confirm: "Ban account", summary: "Once banned, the account cannot log in; records are kept." },
  reinstate: { title: "Unban account", confirm: "Unban account", summary: "After unbanning, the account can log in again; past reports and violation counts are kept." },
  remove: { title: "Delist product", confirm: "Confirm delisting", summary: "Delisted products leave the public marketplace; existing orders and reports are kept." },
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
    const error = new Error(data?.error || "Admin request failed. Please try again later.");
    error.timing = data;
    throw error;
  }
  return data;
}

function measure(data, label, scope, container) {
  const queries = data?.queries ?? [];
  window.showQueryTiming(queries.length ? data.ms : null, label + " SQL time", 2000, container);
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
      ${record(thumb(row), row.title, "Report " + row.id + " · " + row.date)}${badge(row.status)}
    </button>`
  ).join("");
  return `<div class="review-board">
    <div class="review-queue">
      <div class="queue-caption"><strong>Report list</strong><span>${total} total</span></div>
      <div class="queue-list">${list}</div>
    </div>
    <article class="review-detail" id="report-detail" aria-label="Report details"></article>
  </div>`;
}

function reportDetail(row) {
  const reportActions = row.status === "pending"
    ? `<div class="review-actions">${button("reject", row.id, "Reject report")}${button("approve", row.id, "Verify report", "strong")}</div>`
    : "";
  return `<div class="detail-top"><span class="reference">Report ${row.id}</span>${badge(row.status)}</div>
    <div class="subject">${thumb(row)}<div>
      <h3>${escapeHtml(row.title)}</h3><p>${row.productId} · ${statuses[row.productStatus]}</p>
    </div></div>
    <div class="review-reason"><strong>Report reason</strong><p>${escapeHtml(row.reason)}</p></div>
    ${facts([
      ["Reporter", row.reporter], ["Seller", row.seller],
      ["Submitted", row.date], ["Confirmed violations", row.confirmedCount],
      ...(row.reviewedAt ? [["Reviewed", row.reviewedAt], ["Reviewer", row.reviewer]] : []),
    ])}
    <div class="timing-corner admin-inline-timing" role="status"></div>
    ${reportActions}`;
}

function tableRow(row) {
  if (section === "users") {
    const avatar = '<span class="person-mark" aria-hidden="true">' + escapeHtml(row.name[0] || "?") + "</span>";
    const action = row.status === "banned"
      ? button("reinstate", row.id, "Unban")
      : button("suspend", row.id, "Ban", "danger");
    const countClass = Number(row.confirmedCount) >= 3 ? "numeric warning-number" : "numeric";
    return [
      record(avatar, row.name, row.id + " · " + row.email),
      `<span class="${countClass}">${row.confirmedCount}</span>`, badge(row.status), action,
    ];
  }
  if (section === "products") {
    const action = row.status === "available" ? button("remove", row.id, "Delist", "danger") : "—";
    return [record(thumb(row), row.title, row.id), escapeHtml(row.seller), money.format(row.price), badge(row.status), action];
  }
  return [record(thumb(row), row.orderNo, row.title), escapeHtml(row.buyer), money.format(row.amount),
    badge(row.status), button("order", row.id, "View details")];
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
  return `<div class="admin-pagination"><span>Records: ${data.total}</span>
    ${data.pages > 1 ? `<div>
      <button class="admin-button" type="button" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>Previous</button>
      <span>${page} / ${data.pages}</span>
      <button class="admin-button" type="button" data-page="${page + 1}" ${page >= data.pages ? "disabled" : ""}>Next</button>
    </div>` : ""}
  </div>`;
}

// Fetch the active admin section using its current filters and page.
async function loadList() {
  listController?.abort();
  detailController?.abort();
  const controller = new AbortController();
  listController = controller;
  const config = sections[section];
  results.innerHTML = note("Loading " + config.name + "…");
  recentTimings.delete("details");
  try {
    const data = await adminApi({ section, status: filter, q: search.value.trim(), page }, { signal: controller.signal });
    if (controller.signal.aborted) return;
    measure(data, config.name + " list", "list", listTiming);
    nav.querySelector(".nav-count").textContent = data.pending;
    const focusedFilter = filters.contains(document.activeElement) ? document.activeElement.dataset.filter : "";
    renderFilters(data.counts);
    if (focusedFilter) filters.querySelector(`[data-filter="${focusedFilter}"]`)?.focus({ preventScroll: true });
    page = data.page;
    if (!data.rows.length) {
      results.innerHTML = note("No matching records", "Try a different keyword or another status filter.", button("clear", 0, "Clear filters"));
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
    measure(error.timing, config.name + " list", "list", listTiming);
    results.innerHTML = note("Load failed", error.message, button("retry", 0, "Retry"));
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
  panel.innerHTML = note("Loading report details…");
  try {
    const data = await adminApi({ section: "reports", id }, { signal: controller.signal });
    if (controller.signal.aborted) return;
    panel.innerHTML = reportDetail(data.row);
    measure(data, "Report details", "details", panel.querySelector(".timing-corner"));
  } catch (error) {
    if (controller.signal.aborted) return;
    panel.innerHTML = note("Failed to load report details", error.message, button("retry-report", id, "Retry")) +
      '<div class="timing-corner admin-inline-timing" role="status"></div>';
    measure(error.timing, "Report details", "details", panel.querySelector(".timing-corner"));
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
    <button type="button" class="admin-button close-dialog" data-close aria-label="Close">${icon("close")}</button>
  </div>${content}`;
  dialog.showModal();
}

async function inspectOrder(id, source) {
  openDialog("Order details", note("Loading order details…"), source);
  const displayed = dialog.querySelector(".admin-empty");
  try {
    const data = await adminApi({ section: "orders", id });
    if (!displayed.isConnected || !dialog.open) return;
    const row = data.row;
    displayed.outerHTML = `<div class="order-product">${record(thumb(row), row.title, "Product " + row.productId)}</div>
      ${facts([
        ["Order no.", row.orderNo], ["Order status", statuses[row.status]], ["Buyer", row.buyer], ["Seller", row.seller],
        ["Order amount", money.format(row.amount)], ["Placed", row.date],
        ["Handover place", row.delivery || "—"], ["Completed", row.completedAt],
      ])}<div class="timing-corner admin-inline-timing" role="status"></div>`;
    measure(data, "Order details", "details", dialog.querySelector(".timing-corner"));
  } catch (error) {
    if (!displayed.isConnected || !dialog.open) return;
    displayed.outerHTML = note("Failed to load order details", error.message) +
      '<div class="timing-corner admin-inline-timing" role="status"></div>';
    measure(error.timing, "Order details", "details", dialog.querySelector(".timing-corner"));
  }
}

function showToast(message) {
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.textContent = ""; }, 5200);
}

// Send the moderation action and refresh the affected view.
async function writeAction(target) {
  if (writing) return;
  writing = true;
  target.disabled = true;
  const { confirm: action, id } = target.dataset;
  const config = actions[action];
  try {
    const data = await adminApi({}, { body: { action, id: Number(id) } });
    measure(data, config.title, "action", actionTiming);
    if (dialog.open) dialog.close();
    showToast(data.message);
    await loadList();
  } catch (error) {
    const container = dialog.open ? dialog.querySelector(".timing-corner") : actionTiming;
    measure(error.timing, config.title, "action", container);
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
      <button type="button" class="admin-button" data-close autofocus>Cancel</button>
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
