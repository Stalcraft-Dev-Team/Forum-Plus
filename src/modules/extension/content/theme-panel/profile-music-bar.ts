// @ts-nocheck
// Прозрачная панель профиля, анализ частот и перемотка внутри отрезка.
// Часть общей области видимости content-скрипта, порядок файлов задаёт bundles.json.

function syncProfileBarLevel(player) {
  var volume = settings.ui.profileMusicVolume;
  if (player.level.title === volume + '%') return;
  player.level.value = volume;
  player.level.title = volume + '%';
  player.level.style.setProperty('--fp-music-percent', volume + '%');
}

function mountProfileMusicBar(player, card) {
  var bar = player.bar = document.createElement('div');
  bar.className = 'fp-music-bar';
  bar.hidden = true;
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Музыка профиля');
  bar.innerHTML = [
    '<button type="button" class="fp-music-play"></button>',
    '<div class="fp-music-timeline">',
      '<canvas aria-hidden="true"></canvas>',
      '<input type="range" min="0" max="1000" value="0" aria-label="Перемотка">',
    '</div>',
    '<span class="fp-music-time"></span>',
    '<label class="fp-music-level">',
      '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">',
        '<path fill="currentColor" d="M3 9h4l6-5v16l-6-5H3z"/>',
        '<path d="M16 8q4 4 0 8m3-11q7 7 0 14" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>',
      '</svg>',
      '<input type="range" min="0" max="100" aria-label="Громкость музыки в профилях">',
    '</label>'
  ].join('');
  player.button = bar.querySelector('button');
  player.canvas = bar.querySelector('canvas');
  player.clock = bar.querySelector('.fp-music-time');
  player.seek = bar.querySelector('.fp-music-timeline input');
  player.level = bar.querySelector('.fp-music-level input');
  syncProfileBarLevel(player);
  player.level.addEventListener('input', function () {
    var control = panel.querySelector('[data-ui-range="profileMusicVolume"]');
    control.value = player.level.value;
    control.dispatchEvent(new Event('input'));
  });
  var timeline = player.seek.parentElement;
  player.seek.addEventListener('pointerdown', function () { timeline.classList.add('is-pointer'); });
  function clearPointerFocus() { timeline.classList.remove('is-pointer'); }
  player.seek.addEventListener('keydown', clearPointerFocus);
  player.seek.addEventListener('blur', clearPointerFocus);
  player.seek.addEventListener('input', function () {
    var length = profileMusicLength(player);
    if (!length) return;
    player.audio.currentTime = player.start + Math.min(length - 0.01, length * player.seek.valueAsNumber / 1000);
    paintProfileMusic(player);
  });
  player.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  player.resize = new ResizeObserver(function () {
    if (player.audio && !bar.hidden) paintProfileMusic(player);
  });
  player.resize.observe(player.canvas);
  card.appendChild(bar);
}

function profileMusicLength(player) {
  var duration = player.audio?.duration;
  if (!Number.isFinite(duration)) return 0;
  return Math.max(0, Math.min(player.end || duration, duration) - player.start);
}

function paintProfileMusic(player) {
  var length = profileMusicLength(player);
  var elapsed = Math.max(0, player.audio.currentTime - player.start);
  var progress = length ? Math.min(1, elapsed / length) : 0;
  if (player.seek.disabled !== !length) player.seek.disabled = !length;
  player.seek.value = Math.round(progress * 1000);
  var time = musicTimeText(Math.floor(elapsed)) + ' / ' + (length ? musicTimeText(Math.floor(length)) : '–:––');
  if (player.clock.textContent !== time) {
    player.clock.textContent = time;
    player.seek.setAttribute('aria-valuetext', time);
  }
  var canvas = player.canvas;
  var width = canvas.clientWidth;
  var height = canvas.clientHeight;
  if (!width || !height) return;
  var scale = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
  }
  var ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  // CSS меняет контраст шкалы вместе с текстом даже на паузе.
  ctx.fillStyle = '#fff';
  var bins = player.spectrum;
  if (player.playing && !player.reducedMotion.matches) player.analyser.getByteFrequencyData(bins);
  else bins.fill(0);
  var cursor = progress * width;
  for (var x = 0; x < width; x += 4) {
    // Низкие частоты занимают больше места на шкале.
    var index = Math.floor(Math.pow(x / width, 1.8) * (bins.length - 1));
    var size = 3 + Math.pow(bins[index] / 255, 2) * (height - 5);
    ctx.globalAlpha = x < cursor ? 1 : 0.58;
    ctx.fillRect(x, (height - size) / 2, 2.5, size);
  }
  ctx.globalAlpha = 1;
  ctx.fillRect(Math.min(width - 2, cursor), 1, 2, height - 2);
}

function refreshProfileMusicBar(player) {
  cancelAnimationFrame(player.frame);
  var last = -Infinity;
  function draw(now) {
    if (!player.audio || player !== profileMusic) return;
    if (now - last >= (player.reducedMotion.matches ? 250 : 33)) {
      paintProfileMusic(player);
      last = now;
    }
    if (player.playing) player.frame = requestAnimationFrame(draw);
  }
  draw(performance.now());
}
