window.showQueryTiming = function (milliseconds, label, limit = 2000) {
  let line = document.querySelector('#current-query-time');
  if (!Number.isFinite(milliseconds)) {
    if (line) line.remove();
    return;
  }
  if (!line) {
    line = document.createElement('span');
    line.id = 'current-query-time';
    document.querySelector('.timing-corner').appendChild(line);
  }
  line.className = 'query-time ' + (milliseconds <= limit ? 'ok' : 'slow');
  line.textContent = label + ' ' + milliseconds.toFixed(2) + ' ms';
};
