      var inner = document.createElement('div');
      inner.className = 'fp-pe-prev-inner';

      var topRow = document.createElement('div');
      topRow.className = 'fp-pe-prev-top';

      var avWrap = document.createElement('div');
      avWrap.className = 'fp-prev-avatar-wrap' + (profileDraft.frameStyle !== 'none' ? (' fp-frame-' + profileDraft.frameStyle) : '');
      var uname = (liveCtx && liveCtx.username) || getCurrentSessionUsername() || 'artimnstr';
      var previewAvatarSrc = profileDraft.avatarUrl || fallbackNativeAvatarUrl;
      var avClipPrev = document.createElement('span');
      avClipPrev.className = 'fp-av-clip';
      if (previewAvatarSrc) {
        var avImg = document.createElement('img');
        avImg.className = 'fp-prev-avatar';
        avImg.src = previewAvatarSrc;
        avImg.alt = uname;
        avImg.referrerPolicy = 'no-referrer';
        avImg.addEventListener('error', function () {
          var fallbackAv = document.createElement('div');
          fallbackAv.className = 'fp-prev-avatar';
          fallbackAv.textContent = uname.slice(0, 2).toUpperCase();
          avImg.replaceWith(fallbackAv);
        });
        avClipPrev.appendChild(avImg);
      } else {
        var avFallback = document.createElement('div');
        avFallback.className = 'fp-prev-avatar';
        avFallback.textContent = uname.slice(0, 2).toUpperCase();
        avClipPrev.appendChild(avFallback);
      }
      avWrap.appendChild(avClipPrev);
      if (typeof syncAvatarCropLiveHook === 'function') {
        syncAvatarCropLiveHook(profileDraft.avatarPosX, profileDraft.avatarPosY, profileDraft.avatarZoom, false, false);
      }
      if (profileDraft.frameUrl) {
        var fImg = document.createElement('img');
        fImg.className = 'fp-profile-avatar-frame';
        fImg.src = profileDraft.frameUrl;
        fImg.alt = '';
        fImg.referrerPolicy = 'no-referrer';
        fImg.addEventListener('error', function () { fImg.remove(); });
        avWrap.appendChild(fImg);
      }

      var infoCol = document.createElement('div');
      infoCol.className = 'fp-pe-prev-info';

      var titleCol = document.createElement('div');
      var nameEl = document.createElement('div');
      nameEl.className = 'fp-pe-prev-name';
      nameEl.textContent = uname;
      titleCol.appendChild(nameEl);

      var metaRow = document.createElement('div');
      metaRow.className = 'fp-pe-prev-meta';
      if (profileDraft.status) {
        var stPill = document.createElement('span');
        stPill.className = 'fp-profile-status-pill';
        stPill.textContent = profileDraft.status;
        metaRow.appendChild(stPill);
      } else {
        var roleMuted = document.createElement('span');
        roleMuted.style.fontSize = '11px';
        roleMuted.style.opacity = '0.72';
        roleMuted.textContent = 'Предпросмотр профиля Forum+';
        metaRow.appendChild(roleMuted);
      }
      titleCol.appendChild(metaRow);
      infoCol.appendChild(titleCol);

      var bioPrev = document.createElement('div');
      bioPrev.className = 'fp-pe-prev-bio';
      bioPrev.textContent = 'Описание профиля на форуме автоматически подхватит ваш код/ссылку Forum+ и оформит карточку.';
      infoCol.appendChild(bioPrev);

      var cleanPreviewLinks = typeof core.normalizeProfileLinks === 'function'
        ? core.normalizeProfileLinks(profileDraft.links)
        : [];
      if (cleanPreviewLinks.length > 0) {
        var linksPrev = document.createElement('div');
        linksPrev.className = 'fp-profile-links-bar';
        cleanPreviewLinks.forEach(function (lnk) {
          linksPrev.appendChild(createProfileActionButton(lnk));
        });
        infoCol.appendChild(linksPrev);
      }

      topRow.append(avWrap, infoCol);
      inner.appendChild(topRow);
      prevCard.appendChild(inner);
    }

    function renderProfileLinksInputs() {
      var listEl = profileEditorModal.querySelector('[data-pe-links-list]');
      if (!listEl) return;
      listEl.innerHTML = '';
      var links = Array.isArray(profileDraft.links) ? profileDraft.links : [];
      if (!links.length) {
        var emptyHint = document.createElement('div');
        emptyHint.className = 'fp-pe-hint';
        emptyHint.textContent = 'Пока нет кнопок. Нажмите «+ Ссылка» для URL или «+ Текст» для копируемой кнопки (напр. discord | nick).';
        listEl.appendChild(emptyHint);
        return;
      }
      links.forEach(function (lnk, idx) {
        var isText = Boolean(lnk && lnk.kind === 'text');
        var row = document.createElement('div');
        row.className = 'fp-pe-link-item';

        var kindBtn = document.createElement('button');
        kindBtn.type = 'button';
        kindBtn.className = 'fp-pe-link-kind';
        kindBtn.textContent = isText ? '📋' : '🔗';
        kindBtn.title = isText ? 'Копируемый текст (нажмите для смены на URL)' : 'Ссылка URL (нажмите для смены на текст)';

        var lblInput = document.createElement('input');
        lblInput.type = 'text';
        lblInput.maxLength = 28;
        lblInput.className = 'fp-pe-input';
        lblInput.placeholder = isText ? 'Метка (discord)' : 'Название';
        lblInput.value = lnk.label || '';

        var valInput = document.createElement('input');
        valInput.type = isText ? 'text' : 'url';
        if (isText) valInput.maxLength = 80;
        valInput.className = 'fp-pe-input';
        valInput.placeholder = isText ? 'Текст (напр. nick)' : 'https://...';
        valInput.value = isText ? (lnk.text || '') : (lnk.url || '');

        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'fp-pe-del';
        delBtn.title = 'Удалить';
        delBtn.textContent = '✕';

        kindBtn.addEventListener('click', function () {
          var cur = profileDraft.links[idx];
          if (!cur) return;
          if (cur.kind === 'text') {
            profileDraft.links[idx] = { label: cur.label || '', url: /^https?:\/\//i.test(cur.text || '') ? cur.text : '' };
          } else {
            profileDraft.links[idx] = { kind: 'text', label: cur.label || '', text: cur.url || '' };
          }
          renderProfileLinksInputs();
          renderProfilePreviewAndCode();
        });
        lblInput.addEventListener('input', function () {
          if (!profileDraft.links[idx]) return;
          profileDraft.links[idx].label = lblInput.value.slice(0, 28);
          renderProfilePreviewAndCode();
        });
        valInput.addEventListener('input', function () {
          if (!profileDraft.links[idx]) return;
          if (isText) {
            profileDraft.links[idx].text = valInput.value.slice(0, 80);
          } else {
            profileDraft.links[idx].url = valInput.value.trim();
          }
          renderProfilePreviewAndCode();
        });
        delBtn.addEventListener('click', function () {
          profileDraft.links.splice(idx, 1);
          renderProfileLinksInputs();
          renderProfilePreviewAndCode();
        });

        row.append(kindBtn, lblInput, valInput, delBtn);
        listEl.appendChild(row);
      });
    }

    function syncProfileEditorFieldsFromDraft() {
      profileDraft = core.normalizeProfileCustomization(profileDraft);
      profileEditorModal.querySelectorAll('[data-pe-field]').forEach(function (input) {
        var key = input.getAttribute('data-pe-field');
        if (!key || !Object.prototype.hasOwnProperty.call(profileDraft, key)) return;
        input.value = String(profileDraft[key] == null ? '' : profileDraft[key]);
      });
      profileEditorModal.querySelectorAll('[data-pe-color]').forEach(function (cInput) {
        var key = cInput.getAttribute('data-pe-color');
        if (!key || !Object.prototype.hasOwnProperty.call(profileDraft, key)) return;
        cInput.value = String(profileDraft[key] || '#38bdf8');
      });
      [
        ['bannerPosX', '%'], ['bannerPosY', '%'], ['bannerZoom', '%'],
        ['avatarPosX', '%'], ['avatarPosY', '%'], ['avatarZoom', '%'],
        ['cardOpacity', '%'], ['cardBlur', 'px'], ['radius', 'px']
      ].forEach(function (pair) {
        var badgeEl = profileEditorModal.querySelector('[data-pe-val="' + pair[0] + '"]');
        if (badgeEl) badgeEl.textContent = profileDraft[pair[0]] + pair[1];
      });

      renderProfileLinksInputs();
      renderProfilePreviewAndCode();
    }

    profileEditorModal.querySelectorAll('[data-pe-field]').forEach(function (input) {
      var key = input.getAttribute('data-pe-field');
      var evtName = input.tagName === 'SELECT' ? 'change' : 'input';
      input.addEventListener(evtName, function () {
        if (!key) return;
        if (input.type === 'range') {
          if (key === 'bannerPosX' || key === 'bannerPosY' || key === 'bannerZoom') {
            var nextBx = key === 'bannerPosX' ? Number(input.value) : profileDraft.bannerPosX;
            var nextBy = key === 'bannerPosY' ? Number(input.value) : profileDraft.bannerPosY;
            var nextBz = key === 'bannerZoom' ? Number(input.value) : profileDraft.bannerZoom;
            syncBannerPositionLive(nextBx, nextBy, true, nextBz);
            return;
          }
          if (key === 'avatarPosX' || key === 'avatarPosY' || key === 'avatarZoom') {
            var nextAx = key === 'avatarPosX' ? Number(input.value) : profileDraft.avatarPosX;
            var nextAy = key === 'avatarPosY' ? Number(input.value) : profileDraft.avatarPosY;
            var nextAz = key === 'avatarZoom' ? Number(input.value) : profileDraft.avatarZoom;
            if (typeof syncAvatarCropLiveHook === 'function') {
              syncAvatarCropLiveHook(nextAx, nextAy, nextAz, true, false);
            }
            return;
          }
          profileDraft[key] = Number(input.value);
          var badge = profileEditorModal.querySelector('[data-pe-val="' + key + '"]');
          if (badge) {
            badge.textContent = key === 'cardOpacity' ? (input.value + '%') : (input.value + 'px');
          }
        } else if (key === 'accentColor' || key === 'surfaceColor' || key === 'textColor') {
          var normalizedHex = core.normalizeHexColor(input.value, '');
          if (normalizedHex) {
            profileDraft[key] = normalizedHex;
            var picker = profileEditorModal.querySelector('[data-pe-color="' + key + '"]');
            if (picker) picker.value = normalizedHex;
          } else {
            return;
          }
        } else {
          profileDraft[key] = input.value;
          if (key === 'avatarUrl') {
            profileDraft.avatarFreezeFrame = -1;
          }
        }
        renderProfilePreviewAndCode();
      });
    });

    profileEditorModal.querySelectorAll('[data-pe-color]').forEach(function (cInput) {
      var key = cInput.getAttribute('data-pe-color');
      cInput.addEventListener('input', function () {
        if (!key) return;
        profileDraft[key] = cInput.value;
        var textField = profileEditorModal.querySelector('[data-pe-field="' + key + '"]');
        if (textField) textField.value = cInput.value;
        renderProfilePreviewAndCode();
      });
    });

    profileEditorModal.querySelectorAll('[data-pe-preset]').forEach(function (pBtn) {
      pBtn.addEventListener('click', function () {
        var pid = pBtn.getAttribute('data-pe-preset');
        if (!pid || !profilePresets[pid]) return;
        profileDraft = core.normalizeProfileCustomization(Object.assign({}, profileDraft, profilePresets[pid]));
        syncProfileEditorFieldsFromDraft();
        setProfileEditorStatus('Шаблон применён в предпросмотре.', false);
      });
    });

    profileEditorModal.querySelectorAll('[data-pe-add-link]').forEach(function (addBtn) {
      addBtn.addEventListener('click', function () {
        if (!Array.isArray(profileDraft.links)) profileDraft.links = [];
        if (profileDraft.links.length >= 4) {
          setProfileEditorStatus('Можно добавить максимум 4 кнопки.', true);
          return;
        }
        var kind = addBtn.getAttribute('data-pe-add-link') === 'text' ? 'text' : 'url';
        profileDraft.links.push(kind === 'text' ? { kind: 'text', label: '', text: '' } : { label: '', url: '' });
        renderProfileLinksInputs();
      });
    });

