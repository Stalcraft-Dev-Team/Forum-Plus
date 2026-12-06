    function hexToHsv(hex) {
      var norm = core.normalizeHexColor(hex, '#000000').slice(1);
      var r = parseInt(norm.slice(0, 2), 16) / 255;
      var g = parseInt(norm.slice(2, 4), 16) / 255;
      var b = parseInt(norm.slice(4, 6), 16) / 255;
      var max = Math.max(r, g, b);
      var min = Math.min(r, g, b);
      var d = max - min;
      var h = 0;
      if (d !== 0) {
        if (max === r) h = ((g - b) / d) % 6;
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h = Math.round(h * 60);
        if (h < 0) h += 360;
      }
      var s = max === 0 ? 0 : Math.round((d / max) * 100);
      var v = Math.round(max * 100);
      return { h: h, s: s, v: v };
    }

    function hsvToHex(h, s, v) {
      var hh = ((Number(h) % 360) + 360) % 360;
      var ss = Math.max(0, Math.min(100, Number(s))) / 100;
      var vv = Math.max(0, Math.min(100, Number(v))) / 100;
      var c = vv * ss;
      var x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
      var m = vv - c;
      var r = 0, g = 0, b = 0;
      if (hh < 60) { r = c; g = x; }
      else if (hh < 120) { r = x; g = c; }
      else if (hh < 180) { g = c; b = x; }
      else if (hh < 240) { g = x; b = c; }
      else if (hh < 300) { r = x; b = c; }
      else { r = c; b = x; }
      var toHex = function (n) {
        var str = Math.round((n + m) * 255).toString(16);
        return str.length < 2 ? '0' + str : str;
      };
      return '#' + toHex(r) + toHex(g) + toHex(b);
    }

    function renderColorPopoverUi(hexVal) {
      if (!cpPopover) return;
      if (cpSv) cpSv.style.backgroundColor = 'hsl(' + cpHsv.h + ', 100%, 50%)';
      if (cpSvDot) {
        cpSvDot.style.left = cpHsv.s + '%';
        cpSvDot.style.top = (100 - cpHsv.v) + '%';
      }
      if (cpHueRange) {
        cpHueRange.value = String(cpHsv.h);
        cpHueRange.style.setProperty('--fp-pct', ((cpHsv.h / 360) * 100).toFixed(2) + '%');
      }
      var cpHueVal = panel.querySelector('[data-cp-hue-val]');
      if (cpHueVal) {
        cpHueVal.textContent = cpHsv.h + '°';
      }
      if (cpPreview) {
        cpPreview.style.background = hexVal;
      }
      if (cpHexInput && document.activeElement !== cpHexInput) {
        cpHexInput.value = hexVal.toUpperCase();
      }
    }

    function syncOpenColorPopoverIfMatches(key, value) {
      if (!cpPopover || cpPopover.hidden || cpTargetKey !== key) {
        return;
      }
      cpHsv = hexToHsv(value);
      renderColorPopoverUi(value);
    }

    function closeColorPopover() {
      if (!cpPopover || cpPopover.hidden) return;
      cpPopover.hidden = true;
      cpTargetKey = null;
      panel.querySelectorAll('[data-color],[data-gradient-color]').forEach(function (b) {
        b.setAttribute('aria-expanded', 'false');
      });
    }

    function openColorPopover(targetKey, triggerBtn) {
      if (!cpPopover) return;
      if (typeof closeFontPopover === 'function') {
        closeFontPopover();
      }
      if (!cpPopover.hidden && cpTargetKey === targetKey) {
        closeColorPopover();
        return;
      }
      cpTargetKey = targetKey;
      var currentHex = targetKey === '__gradient__' ? gradient.color : getTheme()[targetKey];
      if (cpTitle) {
        cpTitle.textContent = targetKey === '__gradient__'
          ? 'Цвет: Второй цвет градиента'
          : ('Цвет: ' + (labels[targetKey] || targetKey));
      }
      cpHsv = hexToHsv(currentHex);
      renderColorPopoverUi(currentHex);
      panel.querySelectorAll('[data-color],[data-gradient-color]').forEach(function (b) {
        b.setAttribute('aria-expanded', String(b === triggerBtn));
      });
      cpPopover.hidden = false;
    }

    function commitPopoverHex(hexVal) {
      if (!cpTargetKey) return;
      if (cpTargetKey === '__gradient__') {
        gradient.color = core.normalizeHexColor(hexVal, gradient.color);
        applyGradient(true);
        setStatus('Цвет градиента обновлён');
      } else {
        updateColor(cpTargetKey, hexVal, true);
      }
    }

    panel.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var colorTrigger = t.closest('[data-color]');
      if (colorTrigger) {
        openColorPopover(colorTrigger.dataset.color, colorTrigger);
        return;
      }
      var gradTrigger = t.closest('[data-gradient-color]');
      if (gradTrigger) {
        openColorPopover('__gradient__', gradTrigger);
        return;
      }
      var sw = t.closest('[data-cp-swatch]');
      if (sw && cpTargetKey) {
        var hex = core.normalizeHexColor(sw.dataset.cpSwatch, '#818cf8');
        cpHsv = hexToHsv(hex);
        renderColorPopoverUi(hex);
        commitPopoverHex(hex);
        return;
      }
      if (t.closest('[data-cp-close]')) {
        closeColorPopover();
      }
    });

    if (cpSv) {
      var updateSvFromPointer = function (clientX, clientY) {
        var rect = cpSv.getBoundingClientRect();
        if (!rect || rect.width <= 0 || rect.height <= 0) return;
        var s = Math.round(Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * 100);
        var v = Math.round((1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))) * 100);
        cpHsv.s = s;
        cpHsv.v = v;
        var hex = hsvToHex(cpHsv.h, cpHsv.s, cpHsv.v);
        renderColorPopoverUi(hex);
        commitPopoverHex(hex);
      };

      cpSv.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        e.preventDefault();
        updateSvFromPointer(e.clientX, e.clientY);
        var onMove = function (ev) {
          updateSvFromPointer(ev.clientX, ev.clientY);
        };
        var onUp = function () {
          window.removeEventListener('pointermove', onMove, true);
          window.removeEventListener('pointerup', onUp, true);
          window.removeEventListener('pointercancel', onUp, true);
          suppressOutsideCloseUntil = Date.now() + 220;
        };
        window.addEventListener('pointermove', onMove, true);
        window.addEventListener('pointerup', onUp, true);
        window.addEventListener('pointercancel', onUp, true);
      });
    }

    if (cpHueRange) {
      cpHueRange.addEventListener('input', function () {
        cpHsv.h = Math.max(0, Math.min(360, Number(cpHueRange.value) || 0));
        var hex = hsvToHex(cpHsv.h, cpHsv.s, cpHsv.v);
        renderColorPopoverUi(hex);
        commitPopoverHex(hex);
      });
    }

    if (cpHexInput) {
      cpHexInput.addEventListener('input', function () {
        var raw = cpHexInput.value.trim();
        if (/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) {
          if (raw[0] !== '#') raw = '#' + raw;
          var hex = core.normalizeHexColor(raw, '#818cf8');
          cpHsv = hexToHsv(hex);
          renderColorPopoverUi(hex);
          commitPopoverHex(hex);
        }
      });
    }

    if (fields) {
      fields.addEventListener('input', function (e) {
        var t = e.target;
        var key = t.dataset.hex || t.dataset.hue || t.dataset.sat || t.dataset.light;
        if (!key) {
          return;
        }
        var custom = getTheme();
        var value = custom[key];
        if (t.dataset.hex) {
          var raw = t.value.trim();
          if (/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) {
            if (raw[0] !== '#') {
              raw = '#' + raw;
            }
            value = core.normalizeCustomTheme({ [key]: raw })[key];
          } else {
            return;
          }
        } else {
          var h = core.hexToHsl(value);
          var next = { h: h.h, s: h.s, l: h.l };
          if (t.dataset.hue) next.h = Number(t.value);
          if (t.dataset.sat) next.s = Number(t.value);
          if (t.dataset.light) next.l = Number(t.value);
          value = core.hslToHex(next.h, next.s, next.l);
        }
        updateColor(key, value);
      });
    }

    function onPanelControl(sel, ev, fn) {
      var el = panel.querySelector(sel);
      if (el) el.addEventListener(ev, fn);
    }

    onPanelControl('[data-gradient]', 'change', function (e) {
      gradient.enabled = e.target.checked;
      if (gradient.enabled && settings.forumTheme !== 'custom') {
        settings = core.normalizeSettings(Object.assign({}, settings, { forumTheme: 'custom', enabled: true }));
      }
      applyGradient(true);
      syncLauncherAndPanelLayout();
      setStatus(gradient.enabled ? 'Градиент включён' : 'Градиент выключен');
    });

    onPanelControl('[data-gradient-angle]', 'input', function (e) {
      gradient.angle = core.clampNumber(e.target.value, 0, 360, 90);
      applyGradient(true);
    });

    onPanelControl('[data-gradient-intensity]', 'input', function (e) {
      gradient.intensity = core.clampNumber(e.target.value, 0, 100, 100);
      applyGradient(true);
    });
