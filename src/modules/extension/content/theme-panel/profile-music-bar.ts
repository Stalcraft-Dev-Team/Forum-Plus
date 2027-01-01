// @ts-nocheck
// Прозрачная панель профиля, анализ частот и перемотка внутри отрезка.
// Часть общей области видимости content-скрипта, порядок файлов задаёт bundles.json.

function syncProfileMusicColor(player) {
  var card = player.bar.parentElement;
  if (!card) return;
  player.widget?.syncAccent?.();
  var ink = card.classList.contains('fp-has-profile-banner') && card.style.getPropertyValue('--fp-prof-ink');
  ink = ink || card._fpAppliedProfile?.textColor || '#f1f5f9';
  var style = settings.ui.profileMusicStyle;
  if (player.ink === ink && player.barStyle === style) return;
  player.ink = ink;
  player.barStyle = style;
  if ((player.audio || player.widget) && !player.playing && !player.bar.hidden) paintProfileMusic(player);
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
  bar.innerHTML =
    '<button type="button" class="fp-music-play"></button>' +
    '<div class="fp-music-timeline">' +
      '<canvas aria-hidden="true"></canvas>' +
      '<input type="range" min="0" max="1000" value="0" aria-label="Перемотка">' +
    '</div>' +
    '<span class="fp-music-time"></span>' +
    '<label class="fp-music-level">' +
      '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">' +
        '<path fill="currentColor" d="M3 9h4l6-5v16l-6-5H3z"/>' +
        '<path d="M16 8q4 4 0 8m3-11q7 7 0 14" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
      '</svg>' +
      '<input type="range" min="0" max="100" aria-label="Громкость музыки в профилях">' +
    '</label>';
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
    var position = player.start + Math.min(length - 0.01, length * player.seek.valueAsNumber / 1000);
    if (player.widget) player.widget.seek(position);
    else player.audio.currentTime = position;
    paintProfileMusic(player);
  });
  player.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  player.resize = new ResizeObserver(function () {
    if ((player.audio || player.widget) && !bar.hidden) paintProfileMusic(player);
  });
  player.resize.observe(player.canvas);
  if (typeof IntersectionObserver !== 'undefined') {
    player.barObserver = new IntersectionObserver(function (entries) {
      if (player !== profileMusic) return;
      player.barOffscreen = !entries[entries.length - 1].isIntersecting;
      refreshProfileMusicBar(player);
    });
    player.barObserver.observe(bar);
  }
  card.appendChild(bar);
  syncProfileBarLevel(player);
}

function profileMusicLength(player) {
  var duration = (player.widget || player.audio)?.duration;
  if (!Number.isFinite(duration)) return 0;
  return Math.max(0, Math.min(player.end || duration, duration) - player.start);
}

function paintProfileMusic(player) {
  if (player.barOffscreen) return;
  var length = profileMusicLength(player);
  var elapsed = Math.max(0, (player.widget || player.audio).currentTime - player.start);
  if (length) elapsed = Math.min(length, elapsed);
  var progress = length ? elapsed / length : 0;
  // Читаем размеры до изменения ползунка и часов. Уточнения придут через ResizeObserver.
  var canvas = player.canvas;
  var width = canvas.clientWidth;
  var height = canvas.clientHeight;
  var disabled = !length || !player.started;
  if (player.seek.disabled !== disabled) player.seek.disabled = disabled;
  var seekPosition = Math.round(progress * 1000);
  if (player.seek.valueAsNumber !== seekPosition) player.seek.value = seekPosition;
  var time = musicTimeText(Math.floor(elapsed)) + ' / ' + (length ? musicTimeText(Math.floor(length)) : '–:––');
  if (player.clock.textContent !== time) {
    player.clock.textContent = time;
    player.seek.setAttribute('aria-valuetext', time);
  }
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
  var style = player.barStyle = settings.ui.profileMusicStyle;
  if (style === 'minimal') {
    ctx.globalAlpha = 0.32;
    ctx.fillRect(0, height / 2 - 1, width, 2);
    ctx.globalAlpha = 1;
    ctx.fillRect(0, height / 2 - 1, width * progress, 2);
    ctx.beginPath();
    ctx.arc(Math.max(3, Math.min(width - 3, width * progress)), height / 2, 3, 0, 2 * Math.PI);
    ctx.fill();
    return;
  }
  var bins = player.spectrum;
  var samples = player.waveform;
  var intensity = settings.ui.profileMusicIntensity / 100;
  var animate = intensity > 0 && player.playing && !player.reducedMotion.matches;
  var pulse = 0;
  if (animate && !player.widget) {
    player.analyser.getFloatTimeDomainData(samples);
    player.analyser.getByteFrequencyData(bins);
    var energy = 0;
    for (var i = 0; i < samples.length; i++) {
      energy += samples[i] * samples[i];
    }
    var rms = Math.sqrt(energy / samples.length);
    var bass = Math.max(bins[1], bins[2], bins[3], bins[4]) / 255;
    pulse = Math.min(1, rms * 5) * (0.6 + 0.4 * bass);
  }
  // Срезы сигнала по всей ширине двигаются даже при отсутствии верхних частот.
  // Спектр добавляет форму в пределах музыкального диапазона до 12 кГц.
  var lastBin = player.widget ? 0 : Math.min(bins.length - 1, Math.floor(12000 * samples.length / player.context.sampleRate));
  var cursor = progress * width;
  if (style === 'wave') {
    ctx.beginPath();
    ctx.strokeStyle = player.ink;
    ctx.lineWidth = 2;
    for (var px = 0; px <= width; px += 2) {
      var sample = player.widget ? 0.45 * Math.sin(px * 0.11 - elapsed * 6) * Math.cos(px * 0.035 + elapsed)
        : samples[Math.floor(px / width * (samples.length - 1))];
      var amplitude = animate ? Math.tanh(sample * intensity * 4) : 0;
      ctx.lineTo(px, height / 2 + amplitude * (height / 2 - 2));
    }
    ctx.globalAlpha = 0.45;
    ctx.stroke();
    ctx.save();
    ctx.clip(new Path2D('M0 0 H' + cursor + ' V' + height + ' H0 Z'));
    ctx.globalAlpha = 1;
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.fillRect(Math.min(width - 2, cursor), 1, 2, height - 2);
    return;
  }
  var count = Math.ceil(width / 4);
  if (player.heights?.length !== count) player.heights = new Float32Array(count);
  // Огибающая по времени, чтобы скорость движения не зависела от частоты экрана.
  var now = performance.now();
  var dt = Math.min(80, now - (player.lastPaint || now - 16));
  player.lastPaint = now;
  var attack = 1 - Math.exp(-dt / (75 - 58 * intensity));
  var release = 1 - Math.exp(-dt / (200 - 144 * intensity));
  var strength = Math.pow(2 * intensity, 0.8);
  for (var x = 0; x < width; x += 4) {
    var level = 0;
    if (player.widget && animate) {
      // Widget API передаёт время, но не спектр. Декоративная волна в том же масштабе.
      var phase = elapsed * 6 + x * 0.022;
      var wave = 0.43 + 0.18 * Math.sin(phase) + 0.12 * Math.sin(x * 0.09 - elapsed * 4)
        + 0.09 * Math.cos(x * 1.15 + elapsed * 7);
      level = 1 - Math.pow(1 - wave, strength);
    } else if (pulse > 0) {
      // Собираем диапазон частот каждого столбца, не пропуская узкие пики.
      var position = x / width;
      var next = Math.min(1, (x + 4) / width);
      var first = Math.max(1, Math.floor(Math.pow(position, 1.5) * lastBin));
      var last = Math.ceil(Math.pow(next, 1.5) * lastBin);
      var band = bins[first];
      for (var k = first + 1; k < last; k++) band = Math.max(band, bins[k]);
      var peak = 0;
      var end = Math.ceil(next * samples.length);
      for (var j = Math.floor(position * samples.length); j < end; j++) {
        peak = Math.max(peak, Math.abs(samples[j]));
      }
      var frequency = Math.pow(band / 255, 1.65);
      var signal = style === 'spectrum' ? frequency : 0.62 * frequency + 0.22 * Math.min(1, peak * 3) + 0.16 * pulse;
      // На высокой интенсивности усиливаем тихие детали без срезания пиков.
      level = 1 - Math.pow(1 - signal, strength);
    }
    var previous = player.heights[x / 4];
    var rate = level > previous ? attack : release;
    var smooth = animate ? previous + (level - previous) * rate : 0;
    player.heights[x / 4] = smooth;
    var size = 3 + smooth * (height - 5);
    ctx.globalAlpha = x < cursor ? 1 : 0.58;
    if (style === 'spectrum') {
      ctx.fillStyle = 'hsl(' + (190 + x / width * 110) + ' 85% 72%)';
      ctx.fillRect(x, height - size, 3, size);
    } else ctx.fillRect(x, (height - size) / 2, 2.5, size);
  }
  ctx.fillStyle = player.ink;
  ctx.globalAlpha = 1;
  ctx.fillRect(Math.min(width - 2, cursor), 1, 2, height - 2);
}

function refreshProfileMusicBar(player) {
  cancelAnimationFrame(player.frame);
  var last = -Infinity;
  function draw(now) {
    if (player.barOffscreen || !(player.audio || player.widget) || player !== profileMusic) return;
    if (now - last >= (settings.ui.profileMusicStyle === 'minimal' || player.reducedMotion.matches || !settings.ui.profileMusicIntensity ? 250 : 16)) {
      paintProfileMusic(player);
      last = now;
    }
    if (player.playing) player.frame = requestAnimationFrame(draw);
  }
  draw(performance.now());
}
