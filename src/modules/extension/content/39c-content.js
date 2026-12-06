    function stopMlbActivePlayback() {
      if (mlbActiveMediaEl && mlbActiveMediaEl.tagName === 'VIDEO') {
        try {
          mlbActiveMediaEl.pause();
          mlbActiveMediaEl.removeAttribute('src');
          mlbActiveMediaEl.load();
        } catch (_errPause) {
          // ignore
        }
      }
      mlbActiveMediaEl = null;
      if (mlbCanvasEl) mlbCanvasEl.innerHTML = '';
    }

    function updateMlbDimLabel(w, h) {
      if (!mlbDimEl) return;
      if (w > 0 && h > 0) {
        mlbDimEl.textContent = '· ' + Math.round(w) + '×' + Math.round(h);
        mlbDimEl.hidden = false;
      } else {
        mlbDimEl.hidden = true;
      }
    }

    function renderMlbStrip() {
      if (!mlbStripEl) return;
      if (mlbItems.length <= 1) {
        mlbStripEl.hidden = true;
        mlbStripEl.innerHTML = '';
        return;
      }
      mlbStripEl.hidden = false;
      mlbStripEl.innerHTML = '';
      mlbItems.forEach(function (item, idx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fp-mlb-thumb' + (idx === mlbIndex ? ' is-active' : '');
        btn.title = item.alt || ('Медиа #' + (idx + 1));
        var thumbUrl = item.thumbSrc || (item.kind === 'image' ? item.src : '');
        if (thumbUrl) {
          var tImg = document.createElement('img');
          tImg.src = thumbUrl;
          tImg.alt = '';
          tImg.loading = 'lazy';
          tImg.decoding = 'async';
          tImg.referrerPolicy = 'no-referrer';
          btn.appendChild(tImg);
        }
        if (item.kind === 'video' || item.kind === 'youtube' || item.kind === 'embed') {
          var badge = document.createElement('span');
          badge.className = 'fp-mlb-thumb-badge';
          badge.textContent = '▶';
          btn.appendChild(badge);
        }
        btn.addEventListener('click', function () {
          if (idx === mlbIndex) return;
          mlbIndex = idx;
          renderMlbItem();
        });
        mlbStripEl.appendChild(btn);
      });
      var activeThumb = mlbStripEl.querySelector('.fp-mlb-thumb.is-active');
      if (activeThumb && typeof activeThumb.scrollIntoView === 'function') {
        activeThumb.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
      }
    }

    function renderMlbItem() {
      if (!mlbItems.length || mlbIndex < 0 || mlbIndex >= mlbItems.length) return;
      var item = mlbItems[mlbIndex];
      stopMlbActivePlayback();
      mlbNaturalW = 0;
      mlbNaturalH = 0;
      updateMlbDimLabel(0, 0);
      resetMlbTransform(false);

      if (mlbAuthorEl) mlbAuthorEl.textContent = item.author ? ('@' + String(item.author).replace(/^@+/, '')) : '@author';
      var hasPost = Number(item.postNumber) > 0;
      if (mlbPostSepEl) mlbPostSepEl.hidden = !hasPost;
      if (mlbPostEl) {
        mlbPostEl.hidden = !hasPost;
        mlbPostEl.textContent = '#' + item.postNumber;
      }
      if (mlbCounterEl) mlbCounterEl.textContent = (mlbIndex + 1) + ' / ' + mlbItems.length;
      if (mlbJumpBtn) {
        mlbJumpBtn.hidden = !hasPost;
        if (hasPost) mlbJumpBtn.textContent = 'К посту #' + item.postNumber;
      }
      var origUrl = item.href || (/^https?:\/\//i.test(item.src) ? item.src : '');
      if (mlbOrigLink) {
        if (origUrl) {
          mlbOrigLink.href = origUrl;
          mlbOrigLink.hidden = false;
        } else {
          mlbOrigLink.removeAttribute('href');
          mlbOrigLink.hidden = true;
        }
      }
      if (mlbDownloadBtn) {
        mlbDownloadBtn.hidden = item.kind === 'youtube' || item.kind === 'embed';
        mlbDownloadBtn.textContent = 'Скачать';
      }
      if (mlbPrevBtn) mlbPrevBtn.hidden = mlbItems.length <= 1;
      if (mlbNextBtn) mlbNextBtn.hidden = mlbItems.length <= 1;

      if (item.kind === 'video') {
        var vid = document.createElement('video');
        vid.className = 'fp-mlb-media';
        vid.controls = true;
        vid.autoplay = true;
        vid.playsInline = true;
        if (item.loop) vid.loop = true;
        if (item.muted) vid.muted = true;
        if (item.poster) vid.poster = item.poster;
        vid.src = item.src;
        mlbActiveMediaEl = vid;
        recomputeMlbMetrics();
        vid.addEventListener('loadedmetadata', function () {
          mlbNaturalW = Number(vid.videoWidth) || 640;
          mlbNaturalH = Number(vid.videoHeight) || 360;
          updateMlbDimLabel(mlbNaturalW, mlbNaturalH);
          recomputeMlbMetrics();
        });
        if (mlbCanvasEl) mlbCanvasEl.appendChild(vid);
      } else if (item.kind === 'youtube' || item.kind === 'embed') {
        var ifr = document.createElement('iframe');
        ifr.className = 'fp-mlb-media fp-mlb-embed';
        ifr.src = item.src;
        ifr.allowFullscreen = true;
        ifr.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture');
        ifr.title = item.alt || 'Видео';
        mlbActiveMediaEl = ifr;
        recomputeMlbMetrics();
        if (mlbCanvasEl) mlbCanvasEl.appendChild(ifr);
      } else {
        var img = document.createElement('img');
        img.className = 'fp-mlb-media';
        img.alt = item.alt || ('Изображение #' + (mlbIndex + 1));
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.draggable = false;
        mlbActiveMediaEl = img;
        if (item.domEl && item.domEl.naturalWidth > 0) {
          mlbNaturalW = item.domEl.naturalWidth;
          mlbNaturalH = item.domEl.naturalHeight;
          updateMlbDimLabel(mlbNaturalW, mlbNaturalH);
        }
        recomputeMlbMetrics();
        img.addEventListener('load', function () {
          if (mlbActiveMediaEl !== img) return;
          mlbNaturalW = Number(img.naturalWidth) || mlbNaturalW;
          mlbNaturalH = Number(img.naturalHeight) || mlbNaturalH;
          updateMlbDimLabel(mlbNaturalW, mlbNaturalH);
          recomputeMlbMetrics();
        });
        img.addEventListener('error', function () {
          if (item.thumbSrc && img.src !== item.thumbSrc) {
            img.src = item.thumbSrc;
          }
        });
        img.src = item.src;
        if (mlbCanvasEl) mlbCanvasEl.appendChild(img);
      }

      renderMlbStrip();
    }

    function openMediaLightbox(items, initialIdx) {
      var list = Array.isArray(items) ? items.filter(function (it) { return it && it.src; }) : [];
      if (!list.length) return;
      mlbItems = list;
      mlbIndex = Math.max(0, Math.min(list.length - 1, Number(initialIdx) || 0));
      applyExtensionThemeAttrs();
      markFeatureSeen('f-media-lightbox');
      mediaLightbox.hidden = false;
      renderMlbItem();
    }

    function closeMediaLightbox() {
      if (mediaLightbox.hidden) return;
      mediaLightbox.hidden = true;
      mlbPointers.clear();
      mlbDragOrigin = null;
      mlbPinchOrigin = null;
      stopMlbActivePlayback();
      mlbItems = [];
      mlbIndex = -1;
    }

    openMediaLightboxHook = openMediaLightbox;
    window.__FPP_OPEN_LIGHTBOX__ = openMediaLightbox;
