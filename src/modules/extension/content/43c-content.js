    // Profile Editor: Avatar Crop & GIF Stop-Frame Picker
    var peAvDecoderSession = null;
    var peAvDecoderUrl = '';
    var peAvInflightUrl = '';
    var peAvCheckedUrl = '';
    var peAvInspectSeq = 0;
    var peAvFrameCount = 0;
    var peAvFrameBitmap = null;

    function closePeAvDecoderSession() {
      if (peAvDecoderSession && peAvDecoderSession.decoder) {
        try { peAvDecoderSession.decoder.close(); } catch (_e) { /* ignore */ }
      }
      peAvDecoderSession = null;
      peAvDecoderUrl = '';
      peAvInflightUrl = '';
      peAvCheckedUrl = '';
      peAvFrameCount = 0;
      if (peAvFrameBitmap && typeof peAvFrameBitmap.close === 'function') {
        try { peAvFrameBitmap.close(); } catch (_e2) { /* ignore */ }
      }
      peAvFrameBitmap = null;
    }
    closePeAvDecoderHook = closePeAvDecoderSession;

    function updateAvatarFramePickerUi(hintMsg) {
      var badge = profileEditorModal.querySelector('[data-pe-av-frame-badge]');
      var autoBtn = profileEditorModal.querySelector('[data-pe-av-frame-auto]');
      var prevBtn = profileEditorModal.querySelector('[data-pe-av-frame-prev]');
      var nextBtn = profileEditorModal.querySelector('[data-pe-av-frame-next]');
      var rangeEl = profileEditorModal.querySelector('[data-pe-av-frame-range]');
      var hintEl = profileEditorModal.querySelector('[data-pe-av-frame-hint]');
      var af = typeof profileDraft.avatarFreezeFrame === 'number' ? profileDraft.avatarFreezeFrame : -1;
      var hasMultiFrames = peAvFrameCount > 1;
      if (autoBtn) autoBtn.classList.toggle('is-active', af < 0);
      if (rangeEl) {
        rangeEl.disabled = !hasMultiFrames;
        rangeEl.min = '0';
        rangeEl.max = String(Math.max(0, peAvFrameCount - 1));
        rangeEl.value = String(af >= 0 ? Math.min(af, Math.max(0, peAvFrameCount - 1)) : 0);
      }
      if (prevBtn) prevBtn.disabled = !hasMultiFrames;
      if (nextBtn) nextBtn.disabled = !hasMultiFrames;
      if (badge) {
        badge.textContent = af >= 0
          ? (hasMultiFrames ? ('Кадр ' + (af + 1) + ' / ' + peAvFrameCount) : ('Кадр #' + (af + 1)))
          : 'Авто (при наведении)';
      }
      if (hintEl && hintMsg) hintEl.textContent = hintMsg;
    }

    function renderAvatarCropBoxVisual(forceRebuild) {
      var cropWrap = profileEditorModal.querySelector('[data-pe-av-crop-wrap]');
      var cropBox = profileEditorModal.querySelector('[data-pe-av-crop]');
      if (!cropWrap || !cropBox) return;
      var avUrl = typeof profileDraft.avatarUrl === 'string' ? profileDraft.avatarUrl.trim() : '';
      if (!avUrl) {
        cropWrap.hidden = true;
        cropBox.innerHTML = '';
        closePeAvDecoderSession();
        return;
      }
      cropWrap.hidden = false;
      var ax = core.clampNumber(profileDraft.avatarPosX == null ? 50 : profileDraft.avatarPosX, 0, 100, 50);
      var ay = core.clampNumber(profileDraft.avatarPosY == null ? 50 : profileDraft.avatarPosY, 0, 100, 50);
      var az = core.clampNumber(profileDraft.avatarZoom == null ? 110 : profileDraft.avatarZoom, 100, 300, 110);
      var af = typeof profileDraft.avatarFreezeFrame === 'number' ? profileDraft.avatarFreezeFrame : -1;
      cropBox.style.setProperty('--fp-prof-av-x', ax + '%');
      cropBox.style.setProperty('--fp-prof-av-y', ay + '%');
      cropBox.style.setProperty('--fp-prof-av-zoom', (az / 100).toFixed(2));
      if (af >= 0 && peAvFrameBitmap && fpGifDecodeTool) {
        var canvas = cropBox.querySelector('canvas');
        if (!canvas || forceRebuild) {
          cropBox.innerHTML = '';
          canvas = document.createElement('canvas');
          cropBox.appendChild(canvas);
        }
        fpGifDecodeTool.drawCropped(canvas, peAvFrameBitmap, 80, 80, ax, ay, az);
        return;
      }
      var curImg = cropBox.querySelector('img');
      if (!curImg || curImg.getAttribute('src') !== avUrl || forceRebuild) {
        cropBox.innerHTML = '';
        var img = document.createElement('img');
        img.src = avUrl;
        img.alt = 'Обрезка аватара';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', function () { cropWrap.hidden = true; });
        cropBox.appendChild(img);
      }
    }

    function decodeSelectedEditorFrame(frameIdx) {
      if (!peAvDecoderSession || !peAvDecoderSession.decoder || !fpGifDecodeTool) return;
      var safeIdx = core.clampNumber(frameIdx, 0, Math.max(0, peAvFrameCount - 1), 0);
      var seq = ++peAvInspectSeq;
      peAvDecoderSession.decoder.decode({ frameIndex: safeIdx }).then(function (res) {
        if (seq !== peAvInspectSeq || !res || !res.image) {
          if (res && res.image) try { res.image.close(); } catch (_e) { /* ignore */ }
          return;
        }
        createImageBitmap(res.image).then(function (bmp) {
          try { res.image.close(); } catch (_e2) { /* ignore */ }
          if (seq !== peAvInspectSeq) {
            try { bmp.close(); } catch (_e3) { /* ignore */ }
            return;
          }
          if (peAvFrameBitmap && typeof peAvFrameBitmap.close === 'function') {
            try { peAvFrameBitmap.close(); } catch (_e4) { /* ignore */ }
          }
          peAvFrameBitmap = bmp;
          renderAvatarCropBoxVisual(true);
        }).catch(function () {
          try { res.image.close(); } catch (_e5) { /* ignore */ }
        });
      }).catch(function () { /* ignore decode failure */ });
    }

    function inspectAvatarFramesForEditor(avUrl) {
      var cleanUrl = typeof avUrl === 'string' ? avUrl.trim() : '';
      if (!cleanUrl) {
        closePeAvDecoderSession();
        return;
      }
      if (peAvInflightUrl === cleanUrl || peAvCheckedUrl === cleanUrl) {
        updateAvatarFramePickerUi();
        if (peAvDecoderSession && profileDraft.avatarFreezeFrame >= 0 && peAvFrameCount > 1 && !peAvFrameBitmap) {
          decodeSelectedEditorFrame(profileDraft.avatarFreezeFrame);
        }
        return;
      }
      closePeAvDecoderSession();
      peAvDecoderUrl = cleanUrl;
      peAvInflightUrl = cleanUrl;
      if (!fpGifDecodeTool || typeof fpGifDecodeTool.createSession !== 'function') {
        peAvInflightUrl = '';
        peAvCheckedUrl = cleanUrl;
        updateAvatarFramePickerUi('Браузер не поддерживает декодер кадров GIF.');
        return;
      }
      var seq = ++peAvInspectSeq;
      updateAvatarFramePickerUi('Определяем кадры GIF…');
      fpGifDecodeTool.createSession(cleanUrl).then(function (sess) {
        if (peAvInflightUrl === cleanUrl) peAvInflightUrl = '';
        if (seq !== peAvInspectSeq || peAvDecoderUrl !== cleanUrl) {
          if (sess && sess.decoder) try { sess.decoder.close(); } catch (_e) { /* ignore */ }
          return;
        }
        peAvCheckedUrl = cleanUrl;
        if (!sess || !sess.ok) {
          updateAvatarFramePickerUi('Не удалось прочитать кадры (при наведении остановится текущий кадр).');
          return;
        }
        peAvDecoderSession = sess;
        peAvFrameCount = sess.frameCount || 1;
        if (peAvFrameCount <= 1) {
          updateAvatarFramePickerUi('Изображение статичное (1 кадр) — выбор стоп-кадра доступен для GIF.');
          return;
        }
        if (profileDraft.avatarFreezeFrame >= peAvFrameCount) {
          profileDraft.avatarFreezeFrame = peAvFrameCount - 1;
        }
        updateAvatarFramePickerUi('Выберите конкретный стоп-кадр или оставьте «Авто» (кадр при наведении).');
        if (profileDraft.avatarFreezeFrame >= 0) {
          decodeSelectedEditorFrame(profileDraft.avatarFreezeFrame);
        }
      });
    }

    function syncAvatarCropLive(ax, ay, az, commitCode, skipInspect) {
      var cleanX = core.clampNumber(ax == null ? profileDraft.avatarPosX : ax, 0, 100, 50);
      var cleanY = core.clampNumber(ay == null ? profileDraft.avatarPosY : ay, 0, 100, 50);
      var cleanZ = core.clampNumber(az == null ? profileDraft.avatarZoom : az, 100, 300, 110);
      profileDraft.avatarPosX = cleanX;
      profileDraft.avatarPosY = cleanY;
      profileDraft.avatarZoom = cleanZ;
      var prevCard = profileEditorModal.querySelector('[data-pe-preview]');
      if (prevCard) {
        prevCard.style.setProperty('--fp-prof-av-x', cleanX + '%');
        prevCard.style.setProperty('--fp-prof-av-y', cleanY + '%');
        prevCard.style.setProperty('--fp-prof-av-zoom', (cleanZ / 100).toFixed(2));
      }
      [['avatarPosX', cleanX], ['avatarPosY', cleanY], ['avatarZoom', cleanZ]].forEach(function (pair) {
        var inp = profileEditorModal.querySelector('[data-pe-field="' + pair[0] + '"]');
        var valEl = profileEditorModal.querySelector('[data-pe-val="' + pair[0] + '"]');
        if (inp && Number(inp.value) !== pair[1]) inp.value = String(pair[1]);
        if (valEl) valEl.textContent = pair[1] + '%';
      });
      renderAvatarCropBoxVisual(false);
      if (!skipInspect) inspectAvatarFramesForEditor(profileDraft.avatarUrl);
      else updateAvatarFramePickerUi();
      if (commitCode) {
        saveProfileDraftLocal();
        var origin = getForumOrigin();
        updateProfileOutputFields(core.encodeProfileCode(profileDraft), core.buildProfileShareLink(profileDraft, origin), origin);
      }
    }
    syncAvatarCropLiveHook = syncAvatarCropLive;

    var peAvCropBox = profileEditorModal.querySelector('[data-pe-av-crop]');
    if (peAvCropBox) {
      var avDrag = null;
      peAvCropBox.addEventListener('pointerdown', function (e) {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        if (typeof peAvCropBox.setPointerCapture === 'function') {
          try { peAvCropBox.setPointerCapture(e.pointerId); } catch (_err) { /* ignore */ }
        }
        peAvCropBox.classList.add('is-dragging');
        avDrag = {
          startX: e.clientX,
          startY: e.clientY,
          initX: Number(profileDraft.avatarPosX) || 50,
          initY: Number(profileDraft.avatarPosY) || 50
        };
      });
      peAvCropBox.addEventListener('pointermove', function (e) {
        if (!avDrag) return;
        var rect = peAvCropBox.getBoundingClientRect();
        var nx = Math.round(avDrag.initX - ((e.clientX - avDrag.startX) / Math.max(60, rect.width || 80)) * 100);
        var ny = Math.round(avDrag.initY - ((e.clientY - avDrag.startY) / Math.max(60, rect.height || 80)) * 100);
        syncAvatarCropLive(nx, ny, profileDraft.avatarZoom, false, true);
      });
      var finishAvDrag = function () {
        if (!avDrag) return;
        avDrag = null;
        peAvCropBox.classList.remove('is-dragging');
        syncAvatarCropLive(profileDraft.avatarPosX, profileDraft.avatarPosY, profileDraft.avatarZoom, true, true);
      };
      peAvCropBox.addEventListener('pointerup', finishAvDrag);
      peAvCropBox.addEventListener('pointercancel', finishAvDrag);
      peAvCropBox.addEventListener('wheel', function (e) {
        e.preventDefault();
        var nextZoom = core.clampNumber((profileDraft.avatarZoom || 110) + (e.deltaY < 0 ? 10 : -10), 100, 300, 110);
        syncAvatarCropLive(profileDraft.avatarPosX, profileDraft.avatarPosY, nextZoom, true, true);
      }, { passive: false });
    }

    var peAvResetBtn = profileEditorModal.querySelector('[data-pe-av-reset]');
    if (peAvResetBtn) {
      peAvResetBtn.addEventListener('click', function () { syncAvatarCropLive(50, 50, 110, true, true); });
    }

    var setEditorAvatarFreezeFrame = function (nextFrame) {
      profileDraft.avatarFreezeFrame = nextFrame < 0
        ? -1
        : core.clampNumber(nextFrame, 0, Math.max(0, peAvFrameCount - 1), 0);
      if (profileDraft.avatarFreezeFrame < 0) {
        if (peAvFrameBitmap && typeof peAvFrameBitmap.close === 'function') {
          try { peAvFrameBitmap.close(); } catch (_e) { /* ignore */ }
        }
        peAvFrameBitmap = null;
        renderAvatarCropBoxVisual(true);
      } else {
        decodeSelectedEditorFrame(profileDraft.avatarFreezeFrame);
      }
      updateAvatarFramePickerUi();
      saveProfileDraftLocal();
      var origin = getForumOrigin();
      updateProfileOutputFields(core.encodeProfileCode(profileDraft), core.buildProfileShareLink(profileDraft, origin), origin);
    };

    var peAvFrameAutoBtn = profileEditorModal.querySelector('[data-pe-av-frame-auto]');
    var peAvFramePrevBtn = profileEditorModal.querySelector('[data-pe-av-frame-prev]');
    var peAvFrameNextBtn = profileEditorModal.querySelector('[data-pe-av-frame-next]');
    var peAvFrameRange = profileEditorModal.querySelector('[data-pe-av-frame-range]');
    if (peAvFrameAutoBtn) peAvFrameAutoBtn.addEventListener('click', function () { setEditorAvatarFreezeFrame(-1); });
    if (peAvFramePrevBtn) {
      peAvFramePrevBtn.addEventListener('click', function () {
        setEditorAvatarFreezeFrame(Math.max(0, (profileDraft.avatarFreezeFrame >= 0 ? profileDraft.avatarFreezeFrame : 0) - 1));
      });
    }
    if (peAvFrameNextBtn) {
      peAvFrameNextBtn.addEventListener('click', function () {
        setEditorAvatarFreezeFrame(Math.min(Math.max(0, peAvFrameCount - 1), (profileDraft.avatarFreezeFrame >= 0 ? profileDraft.avatarFreezeFrame : -1) + 1));
      });
    }
    if (peAvFrameRange) {
      peAvFrameRange.addEventListener('input', function () { setEditorAvatarFreezeFrame(Number(peAvFrameRange.value)); });
    }
