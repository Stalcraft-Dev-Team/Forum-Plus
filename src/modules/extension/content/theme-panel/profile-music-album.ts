// @ts-nocheck
// Одна очередь на плеер. Отдельная панель нужна только на странице профиля.
function removeProfileAlbum(player) {
  player.albumResize?.disconnect();
  player.albumStyle?.disconnect();
  player.albumStyle = null;
  if (player.albumLayout) window.removeEventListener('resize', player.albumLayout);
  player.albumLayout = null;
  player.albumPanel?.remove();
  player.albumResize = player.albumPanel = player.albumRow = player.albumCard = null;
}

function updateProfileAlbum(player) {
  if (!player.albumPanel) return;
  var list = player.albumPanel.querySelector('.fp-album-list');
  player.albumPanel.querySelector('nav button').disabled = !!player.queue && !player.queuePos;
  var row = list.children[player.trackIndex];
  if (!row) return;
  if (row !== player.albumRow) {
    player.albumRow?.removeAttribute('aria-current');
    player.albumRow?.classList.remove('is-playing');
    player.albumRow = row;
    row.setAttribute('aria-current', 'true');
    var top = row.offsetTop, bottom = top + row.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }
  row.classList.toggle('is-playing', !!player.playing);
}

function mountProfileAlbum(player, card) {
  if (!player.album || player !== profileMusic || player.popover || !card) return;
  if (player.albumPanel && card.nextElementSibling === player.albumPanel && player.albumCard === card) return;
  removeProfileAlbum(player);
  var album = player.album;
  var panel = player.albumPanel = document.createElement('section');
  player.albumCard = card;
  panel.className = 'fp-music-album';
  panel.setAttribute('aria-label', album.title);
  function add(parent, tag, text) {
    var el = document.createElement(tag);
    if (text) el.textContent = text;
    parent.appendChild(el);
    return el;
  }
  var header = add(panel, 'header');
  var cover = add(header, 'span', '♫');
  if (album.artwork) {
    var img = add(cover, 'img');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.onerror = function () { img.remove(); };
    img.src = album.artwork;
  }
  var meta = add(header, 'div');
  add(meta, 'strong', album.title).title = album.title;
  add(meta, 'small', album.artist).title = album.artist;
  var list = add(panel, 'div');
  list.className = 'fp-album-list';
  var controls = add(panel, 'nav');
  controls.setAttribute('aria-label', 'Управление альбомом');
  function control(label, text, action) {
    var button = add(controls, 'button', text);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.addEventListener('click', function () {
      if (player === profileMusic) action();
    });
    return button;
  }
  control('Предыдущая песня', '⏮', function () {
    if (player.queue) {
      if (player.queuePos > 0) selectProfileTrack(player, player.queue[--player.queuePos]);
      return;
    }
    var index = player.trackIndex;
    for (var i = 0; i < album.tracks.length; i++) {
      index = (index + album.tracks.length - 1) % album.tracks.length;
      if (album.tracks[index].url) return selectProfileTrack(player, index);
    }
  });
  var shuffle = control('Перемешать', 'Перемешать', function () {
    player.queue = player.queue ? null : shuffledAlbumOrder(player);
    player.queuePos = 0;
    shuffle.setAttribute('aria-pressed', String(!!player.queue));
    updateProfileAlbum(player);
  });
  shuffle.setAttribute('aria-pressed', String(!!player.queue));
  control('Следующая песня', '⏭', function () { nextProfileTrack(player, true); });
  album.tracks.forEach(function (track, index) {
    var row = add(list, 'button');
    row.type = 'button';
    row.disabled = !track.url;
    row.title = track.url ? track.title : track.title + ' · недоступен';
    add(row, 'span', String(index + 1));
    add(row, 'span', track.title);
    add(row, 'time', track.duration ? musicTimeText(track.duration) : '–:––');
  });
  list.addEventListener('click', function (event) {
    var row = event.target.closest('button');
    if (!row || row.disabled || player !== profileMusic) return;
    event.stopPropagation();
    var index = Array.prototype.indexOf.call(list.children, row);
    if (index === player.trackIndex && !player.failed) {
      if (!player.button.disabled) toggleProfileAudio(player);
    } else selectProfileTrack(player, index);
  });
  card.after(panel);
  // Панель расположена за пределами UserCard и не наследует её локальные переменные.
  function syncVisuals() {
    var style = getComputedStyle(card);
    ['accent', 'surface-rgba', 'text', 'blur', 'radius'].forEach(function (name) {
      var key = '--fp-prof-' + name;
      var value = style.getPropertyValue(key);
      if (panel.style.getPropertyValue(key) !== value) panel.style.setProperty(key, value);
    });
    var radius = style.borderRadius;
    if (radius && radius !== panel.style.borderRadius) panel.style.borderRadius = radius;
  }
  player.albumStyle = new MutationObserver(syncVisuals);
  player.albumStyle.observe(card, { attributes: true, attributeFilter: ['class', 'style'] });
  function syncSize() {
    // Координаты берём у штатной карточки. Список не меняет её ширину и поля.
    var rect = card.getBoundingClientRect();
    var viewport = document.documentElement.clientWidth;
    var space = viewport - rect.right - 32;
    var beside = viewport >= 1100 && space >= 268;
    panel.classList.toggle('is-beside', beside);
    panel.style.width = (beside ? Math.min(360, space) : rect.width) + 'px';
    if (beside) {
      var parent = panel.offsetParent;
      var root = !parent || (parent === document.body && getComputedStyle(parent).position === 'static');
      var box = root ? null : parent.getBoundingClientRect();
      panel.style.left = rect.right + 16 + (root ? window.scrollX : parent.scrollLeft - box.left - parent.clientLeft) + 'px';
      panel.style.top = rect.top + (root ? window.scrollY : parent.scrollTop - box.top - parent.clientTop) + 'px';
    }
    var height = card.offsetHeight + 'px';
    if (panel.style.getPropertyValue('--fp-album-height') !== height) {
      panel.style.setProperty('--fp-album-height', height);
    }
    syncVisuals();
    player.albumRow = null;
    updateProfileAlbum(player);
  }
  player.albumResize = new ResizeObserver(syncSize);
  player.albumResize.observe(card);
  player.albumLayout = syncSize;
  window.addEventListener('resize', syncSize);
  syncSize();
}

function shuffledAlbumOrder(player, newCycle) {
  var order = [];
  player.album.tracks.forEach(function (track, index) {
    if (track.url && index !== player.trackIndex && !player.playedAlbumTracks?.has(index)) order.push(index);
  });
  for (var i = order.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var temp = order[i];
    order[i] = order[j];
    order[j] = temp;
  }
  // В новом круге последняя песня тоже участвует, но не идёт дважды подряд.
  var position = newCycle && order.length ? 1 + Math.floor(Math.random() * order.length) : 0;
  order.splice(position, 0, player.trackIndex);
  return order;
}

function nextProfileTrack(player, wrap, findingAlbumStart, unavailable) {
  if (player.queue) {
    var pos = player.queuePos + 1;
    while (pos < player.queue.length && unavailable?.has(player.queue[pos])) pos++;
    if (pos >= player.queue.length) {
      if (!wrap) return false;
      player.playedAlbumTracks?.clear();
      var queue = shuffledAlbumOrder(player, true);
      if (unavailable) queue = queue.filter(function (index) { return !unavailable.has(index); });
      if (!queue.length) return false;
      player.queue = queue;
      pos = 0;
    }
    // Недоступный хвост мог сменить trackIndex. После перехода через конец
    // очереди пробуем остальные записи до повтора последней звучавшей.
    if (unavailable && player.queue[pos] === player.lastPlayedAlbumTrack && pos + 1 < player.queue.length) {
      player.queue.push(player.queue.splice(pos, 1)[0]);
    }
    player.queuePos = pos;
    selectProfileTrack(player, player.queue[pos], findingAlbumStart, unavailable);
    return true;
  }
  var tracks = player.album.tracks;
  // Если выбранная песня недоступна, ищем с начала ровно один раз.
  // После запуска и при ручном выборе действует обычный порядок очереди.
  var index = findingAlbumStart && player.trackIndex === player.albumStartIndex ? 0 : player.trackIndex + 1;
  while (index < tracks.length && (!tracks[index].url || unavailable?.has(index) ||
      (findingAlbumStart && index === player.albumStartIndex))) index++;
  if (index >= tracks.length && wrap) {
    player.playedAlbumTracks?.clear();
    index = tracks.findIndex(function (track, i) { return track.url && !unavailable?.has(i); });
  }
  if (index < 0 || index >= tracks.length) return false;
  selectProfileTrack(player, index, findingAlbumStart, unavailable);
  return true;
}

function selectProfileTrack(player, index, findingAlbumStart, unavailable) {
  if (!isCurrentMusicPlayer(player)) return;
  var track = player.album.tracks[index];
  if (!track?.url) return;
  // Повторить запуск можно как кнопкой плеера, так и строкой в альбоме.
  if (player.failed && player.trackIndex === index) findingAlbumStart = player.findingAlbumStart;
  // Ручной выбор может вернуть песню, которой уже нет в перемешанной очереди.
  if (player.queue && player.queue[player.queuePos] !== index) {
    var old = player.queue.indexOf(index);
    if (old >= 0) {
      player.queue.splice(old, 1);
      if (old <= player.queuePos) player.queuePos--;
    }
    player.queue.splice(++player.queuePos, 0, index);
  }
  if (player.started) player.lastPlayedAlbumTrack = player.trackIndex;
  // При первом предпрослушивании сохраняем контекст, активированный кликом.
  if (player.trackIndex >= 0) releaseProfileTrack(player);
  else player.attempt++;
  // Границы относятся только к стартовой композиции, а не ко всей очереди.
  var useClip = index === player.albumStartIndex && (!player.trackId || track.id === player.trackId);
  player.start = useClip ? player.configStart : 0;
  player.end = useClip ? player.configEnd : 0;
  player.trackIndex = index;
  player.findingAlbumStart = !!findingAlbumStart;
  player.unavailableTracks = unavailable;
  if (!player.playedAlbumTracks) player.playedAlbumTracks = new Set();
  player.playedAlbumTracks.add(index);
  player.trackUrl = track.url;
  player.logged = false;
  player.title = track.title;
  player.skipped = [];
  player.streamUrl = player.hlsFailure = null;
  player.blocked = player.pendingSource = player.failed = player.playing = player.started = player.finished = false;
  player.button.disabled = true;
  if (player.bar) {
    player.bar.classList.remove('is-failed');
    player.bar.querySelector('.fp-music-external')?.remove();
    player.button.classList.remove('is-playing');
    player.seek.value = '0';
    player.clock.textContent = '';
    player.canvas.getContext('2d').clearRect(0, 0, player.canvas.width, player.canvas.height);
    player.heights = null;
    updateProfileAlbum(player);
  } else musicPreviewStatus.textContent = track.title;
  loadProfileMusic(player);
}
