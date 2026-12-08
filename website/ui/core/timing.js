// Display query duration beside the current view.
window.showQueryTiming = function (milliseconds, label, limit = 2000, container = document.querySelector('.timing-corner')) {
  if (!container) return;
  let line = container.querySelector('[data-current-query-time]');
  if (!Number.isFinite(milliseconds)) {
    if (line) line.remove();
    return;
  }
  if (!line) {
    line = document.createElement('span');
    line.dataset.currentQueryTime = '';
    container.appendChild(line);
  }
  line.className = 'query-time ' + (milliseconds <= limit ? 'ok' : 'slow');
  line.textContent = label + ' ' + milliseconds.toFixed(2) + ' ms';
};
