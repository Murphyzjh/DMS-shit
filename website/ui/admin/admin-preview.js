"use strict";
if (location.protocol !== "file:") {
  document.querySelectorAll('a[href="offline.html#browse"]').forEach(link => {
    link.href = "index.php#browse";
  });
}

const seed = {
  users: [
    { id: "U-240127", name: "Lin Zhiyuan", email: "u240127@example.test", status: "active" },
    { id: "U-240206", name: "Xu Qinghe", email: "u240206@example.test", status: "active" },
    { id: "U-240331", name: "Zhou Yining", email: "u240331@example.test", status: "active" },
    { id: "U-240408", name: "Chen Jingxing", email: "u240408@example.test", status: "banned" },
    { id: "U-240523", name: "Song Ran", email: "u240523@example.test", status: "active" },
  ],
  products: [
    { id: "P-021", title: "Sony wireless noise-cancelling headphones", sellerId: "U-240127", image: "headphones-cutout.png", price: 480, status: "available" },
    { id: "P-018", title: "Cream-white eye-care desk lamp", sellerId: "U-240206", image: "lamp-cutout.png", price: 68, status: "reserved" },
    { id: "P-016", title: "Principles of Economics · Vol. 1 & 2", sellerId: "U-240331", image: "books-cutout.png", price: 42, status: "available" },
    { id: "P-011", title: "Sony portable headphones", sellerId: "U-240127", image: "headphones-cutout.png", price: 120, status: "removed" },
    { id: "P-009", title: "Introductory economics textbook", sellerId: "U-240127", image: "books-cutout.png", price: 25, status: "removed" },
    { id: "P-008", title: "Desktop reading lamp", sellerId: "U-240523", image: "lamp-cutout.png", price: 54, status: "sold" },
  ],
  reports: [
    { id: "R-0028", productId: "P-021", reporterId: "U-240331", status: "pending", date: "2026-11-17 16:20", reason: "The listing says the headphones work, but the seller mentioned in chat that the right ear cuts out. This is not disclosed on the page. Please verify the description." },
    { id: "R-0027", productId: "P-018", reporterId: "U-240523", status: "pending", date: "2026-11-17 14:08", reason: "The photo does not match the stated model; I want to confirm whether it is the seller's own photo." },
    { id: "R-0026", productId: "P-016", reporterId: "U-240206", status: "pending", date: "2026-11-17 11:40", reason: "The listing says it includes both volumes, but the seller replied that only Volume 1 is available." },
    { id: "R-0025", productId: "P-021", reporterId: "U-240523", status: "pending", date: "2026-11-16 18:22", reason: "The seller said the right side of the headphones occasionally disconnects, but this was not noted when the listing was posted." },
    { id: "R-0024", productId: "P-008", reporterId: "U-240408", status: "rejected", date: "2026-11-15 15:12", reviewedAt: "2026-11-16 10:30", reason: "I suspected the lamp was missing its power cable. The seller added photos before handover and confirmed all accessories are included." },
    { id: "R-0022", productId: "P-011", reporterId: "U-240206", status: "approved", date: "2026-11-14 12:20", reviewedAt: "2026-11-15 09:05", reason: "The product photo and the described model do not match; the seller confirmed the wrong model was listed." },
    { id: "R-0020", productId: "P-009", reporterId: "U-240331", status: "approved", date: "2026-11-12 14:30", reviewedAt: "2026-11-13 12:40", reason: "The description did not mention missing pages; I verified that the textbook does have missing pages." },
  ],
  orders: [
    { id: "HS-1117-024", productId: "P-018", buyerId: "U-240523", amount: 68, status: "pending_payment", date: "2026-11-17 15:26", delivery: "Library, 1F" },
    { id: "HS-1117-021", productId: "P-016", buyerId: "U-240206", amount: 42, status: "cancelled", date: "2026-11-17 12:05", delivery: "Teaching Building lobby" },
    { id: "HS-1116-016", productId: "P-008", buyerId: "U-240331", amount: 54, status: "completed", date: "2026-11-16 09:14", completedAt: "2026-11-17 10:45", delivery: "Student Center" },
    { id: "HS-1115-011", productId: "P-011", buyerId: "U-240206", amount: 120, status: "cancelled", date: "2026-11-15 08:40", delivery: "Library, 1F" },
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
    label: "Report handling",
    copy: "Review report reasons and product details, then record the outcome.",
    search: "Search product, report ID, or reporter",
    defaultFilter: "pending",
    filters: ["pending", "approved", "rejected", "all"],
  },
  users: {
    label: "User management",
    copy: "See how many distinct products each user has confirmed violations on, and manage account status.",
    search: "Search nickname, user ID, or email",
    filters: ["all", "active", "banned"],
  },
  products: {
    label: "Product management",
    copy: "Review products and sellers, and delist items that break the rules or should no longer be shown.",
    search: "Search product, ID, or seller",
    filters: ["all", "available", "reserved", "sold", "removed"],
  },
  orders: {
    label: "Order information",
    copy: "Browse orders by status; open details to see the buyer, product, and handover information.",
    search: "Search order no., product, or buyer",
    filters: ["all", "completed", "unfinished", "cancelled"],
  },
};

const statuses = {
  all: "All",
  pending: "Pending",
  approved: "Verified",
  rejected: "Rejected",
  active: "Active",
  banned: "Banned",
  available: "For sale",
  reserved: "Reserved",
  sold: "Sold",
  removed: "Delisted",
  completed: "Completed",
  unfinished: "Unfinished",
  cancelled: "Cancelled",
};

const storageKey = "huishi-admin-static-preview-v1";
const savedStatuses = {
  users: ["active", "banned"],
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

// Restore saved moderation decisions onto a fresh copy of the preview data.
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
    message += " (kept on this page only)";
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
  if (section !== "orders" || ["completed", "cancelled"].includes(entry.status)) return entry.status;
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
      count.setAttribute("aria-label", pending + " pending");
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
  const reviewed = report.reviewedAt ? [["Reviewed", report.reviewedAt]] : [];
  const actions = report.status === "pending"
    ? `<div class="review-actions">
        ${button("reject", report.id, "Reject report")}
        ${button("approve", report.id, product.status === "removed" ? "Confirm violation" : "Confirm and delist", "strong")}
      </div>` : "";

  return `<article class="review-detail" aria-label="Report details">
    <div class="detail-top"><span class="reference">Report ${report.id}</span>${badge(report.status)}</div>
    <div class="subject">${thumb(product)}<div>
      <h3>${escapeHtml(product.title)}</h3>
      <p>${product.id} · ${statuses[product.status]}</p>
    </div></div>
    <div class="review-reason"><strong>Report reason</strong><p>${escapeHtml(report.reason)}</p></div>
    ${facts([
      ["Reporter", reporter.name], ["Seller", seller.name],
      ["Submitted", report.date], ["Confirmed violations", countConfirmedProducts(seller.id)],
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
      <div class="queue-caption"><strong>Report list</strong><span>${entries.length} total</span></div>
      <div class="queue-list">${list}</div>
    </div>
    ${reportDetail(active)}
  </div>`;
}

function tableRow(entry) {
  if (section === "users") {
    const count = countConfirmedProducts(entry.id);
    const person = '<span class="person-mark" aria-hidden="true">' + escapeHtml(entry.name[0]) + "</span>";
    const action = entry.status === "banned"
      ? button("reinstate", entry.id, "Unban")
      : button("suspend", entry.id, "Ban", "danger");
    return [
      record(person, entry.name, entry.id + " · " + entry.email),
      '<span class="numeric ' + (count >= suspensionThreshold ? "warning-number" : "") + '">' + count + "</span>",
      badge(entry.status), action,
    ];
  }
  if (section === "products") {
    const seller = find("users", entry.sellerId);
    const action = entry.status === "removed" ? "—" : button("remove", entry.id, "Delist", "danger");
    return [record(thumb(entry), entry.title, entry.id), escapeHtml(seller.name), money.format(entry.price), badge(entry.status), action];
  }
  const product = find("products", entry.productId);
  const buyer = find("users", entry.buyerId);
  return [record(thumb(product), entry.id, product.title), escapeHtml(buyer.name), money.format(entry.amount),
    badge(displayStatus(entry)), button("order", entry.id, "View details")];
}

function table(entries) {
  const columns = {
    users: ["User", "Confirmed violations", "Account status", "Actions"],
    products: ["Product", "Seller", "Price", "Product status", "Actions"],
    orders: ["Order", "Buyer", "Amount", "Order status", "Actions"],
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
  </table></div><p class="results-caption">Records: ${entries.length}</p>`;
}

function renderResults() {
  const keyword = search.value.trim().toLowerCase();
  const entries = state[section].filter(entry =>
    (filter === "all" || displayStatus(entry) === filter) &&
    searchable(entry).some(value => value.toLowerCase().includes(keyword))
  );

  if (!entries.length) {
    results.innerHTML = `<div class="table-wrap admin-empty">${icon("search")}<strong>No matching records</strong>
      <p>Try a different keyword or another status filter.</p>${button("clear", "", "Clear filters")}</div>`;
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
    <button type="button" class="admin-button close-dialog" data-close aria-label="Close">${icon("close")}</button>
  </div>${body}`;
  dialog.showModal();
}

function ask(title, summary, actionLabel, source, action) {
  confirmAction = action;
  openDialog(title, `<p>${summary}</p><div class="review-actions">
    <button type="button" class="admin-button" data-close autofocus>Cancel</button>
    <button type="button" class="admin-button strong" data-confirm>${actionLabel}</button>
  </div>`, source);
  dialog.querySelector("[autofocus]").focus();
}

function inspectOrder(order, source) {
  const product = find("products", order.productId);
  const buyer = find("users", order.buyerId);
  const seller = find("users", product.sellerId);
  openDialog("Order details", `
    <div class="order-product">${record(thumb(product), product.title, "Product " + product.id)}</div>
    ${facts([
      ["Order no.", order.id], ["Order status", statuses[displayStatus(order)]],
      ["Buyer", buyer.name], ["Seller", seller.name],
      ["Order amount", money.format(order.amount)], ["Placed", order.date],
      ["Handover place", order.delivery], ["Completed", order.completedAt ?? "—"],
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
    ? "The report will be marked verified and the product will be delisted." + (willSuspend ? "This is the seller's third confirmed violation, so the account will also be banned." : "")
    : "The report will be marked rejected; the seller's violation count stays the same.";
  ask(approve ? "Verify report" : "Reject report", summary, approve ? "Confirm verification" : "Confirm rejection", source, () => {
    report.status = approve ? "approved" : "rejected";
    report.reviewedAt = clock.format(new Date());
    if (approve) product.status = "removed";
    if (willSuspend) seller.status = "banned";
    commit(willSuspend ? "Report verified, product delisted, and seller account banned." : approve ? "Report verified and product delisted." : "Report rejected.");
  });
}

function changeUser(user, action, source) {
  const suspend = action === "suspend";
  const title = suspend ? "Ban account" : "Unban account";
  const consequence = suspend ? "Once banned, the account cannot list new products or check out." : "After unbanning, the account can list products and check out again. Past violation records are kept.";
  ask(title, `Confirm ${suspend ? "ban" : "unban"} of ${escapeHtml(user.name)}? ${consequence}`, title, source, () => {
    user.status = suspend ? "banned" : "active";
    commit(suspend ? "Account banned." : "Account unbanned.");
  });
}

function removeProduct(product, source) {
  ask("Delist product", `Delist “${escapeHtml(product.title)}”? Existing orders and reports are kept.`, "Confirm delisting", source, () => {
    product.status = "removed";
    commit("Product delisted.");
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
