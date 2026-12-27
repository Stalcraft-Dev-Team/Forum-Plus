// @ts-nocheck
// Прозрачная панель профиля, анализ частот и перемотка внутри отрезка.
// Часть общей области видимости content-скрипта, порядок файлов задаёт bundles.json.

// Сохраняем оттенок текста профиля. На светлой подложке затемняем его,
// на тёмной поднимаем яркость, сильнее всего для тёмных цветов.
function syncProfileMusicColor(player) {
  var card = player.bar.parentElement;
  var text = card?._fpAppliedProfile?.textColor || '#f1f5f9';
  var dim = card?.classList.contains('fp-has-profile-banner') ? (settings.ui.profileBannerDim ?? 40) / 100 : null;
  var key = text + ':' + dim;
  if (key === player.colorKey) return;
  player.colorKey = key;
  var rgb = core.hexToRgbTuple(text);
  var brightness = (rgb[0] * 0.213 + rgb[1] * 0.715 + rgb[2] * 0.072) / 255;
  var amount = 0;
  if (dim !== null) {
    // На очень тёмном баннере достаточно сохранить светлый текст как есть.
    var target = 0.22 + 0.68 * (1 - Math.pow(1 - dim, 3));
    var difference = (target - brightness) * 0.65;
    if (dim >= 0.4 && difference < 0) difference *= Math.max(0, 1 - (dim - 0.4) * 5);
    amount = difference / Math.max(0.001, difference > 0 ? 1 - brightness : brightness);
    brightness += difference;
  }
  var ink = rgb.map(function (channel) {
    return Math.round(channel + (amount > 0 ? 255 - channel : channel) * amount);
  });
  player.ink = 'rgb(' + ink.join(',') + ')';
  player.bar.style.setProperty('--fp-music-ink', player.ink);
  player.bar.style.setProperty('--fp-music-halo', brightness >= 0.5 ? 'rgba(0,0,0,.92)' : 'rgba(255,255,255,.92)');
  if (player.audio && !player.playing && !player.bar.hidden) paintProfileMusic(player);
}

function syncProfileBarLevel(player) {
  syncProfileMusicColor(player);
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
  syncProfileBarLevel(player);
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
  ctx.fillStyle = player.ink;
  var bins = player.spectrum;
  var samples = player.waveform;
  var pulse = 0;
  if (player.playing && !player.reducedMotion.matches) {
    player.analyser.getFloatTimeDomainData(samples);
    player.analyser.getByteFrequencyData(bins);
    var energy = 0;
    for (var i = 0; i < samples.length; i++) {
      energy += samples[i] * samples[i];
    }
    var rms = Math.sqrt(energy / samples.length);
    var bass = Math.max(bins[1], bins[2]) / 255;
    pulse = Math.min(1, rms * 5) * (0.6 + 0.4 * bass);
  }
  // Срезы сигнала по всей ширине двигаются даже при отсутствии верхних частот.
  // Спектр добавляет форму в пределах музыкального диапазона до 12 кГц.
  var lastBin = Math.min(bins.length - 1, Math.floor(12000 * samples.length / player.context.sampleRate));
  var cursor = progress * width;
  for (var x = 0; x < width; x += 4) {
    var position = x / width;
    var index = Math.floor(Math.pow(position, 1.6) * lastBin);
    var peak = 0;
    var end = Math.min(samples.length, Math.ceil((x + 4) / width * samples.length));
    for (var j = Math.floor(position * samples.length); j < end; j++) {
      peak = Math.max(peak, Math.abs(samples[j]));
    }
    var level = pulse ? 0.25 * pulse + 0.35 * Math.min(1, peak * 3) + 0.4 * Math.pow(bins[index] / 255, 2) : 0;
    var size = 3 + level * (height - 5);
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
