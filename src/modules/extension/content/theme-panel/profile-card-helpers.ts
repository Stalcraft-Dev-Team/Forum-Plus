// @ts-nocheck
// Контекст карточки профиля, кнопки ссылок и текста, маска токена в био (`createProfileActionButton`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function buildProfileCardContext(card, userPage) {
  if (!card) {
    return null;
  }
  var isPopover = card.classList.contains('UserCard--popover') || Boolean(card.closest('.PostUser-card, .Dropdown-menu'));
  var rawUser = card.getAttribute('data-fp-profile-username') || '';
  if (!rawUser) {
    var userEl = card.querySelector('.UserCard-identity .username, .UserCard-profile .username, .UserCard-name .username, .username, .UserCard-identity a[href*="/u/"], .UserCard-profile a[href*="/u/"]');
    if (userEl && userEl.textContent) {
      rawUser = userEl.textContent.trim();
    }
  }
  if (!rawUser) {
    var profileHrefEl = card.querySelector('a[href*="/u/"]');
    if (profileHrefEl) {
      var uMatch = String(profileHrefEl.getAttribute('href') || '').match(/\/u\/([^/?#]+)/i);
      if (uMatch && uMatch[1]) {
        try { rawUser = decodeURIComponent(uMatch[1]); } catch (_uErr) { rawUser = uMatch[1]; }
      }
    }
  }
  var usernameFromCard = Boolean(rawUser);
  if (!rawUser && !isPopover) {
    var pathMatch = String(window.location.pathname || '').match(/^\/u\/([^/?#]+)/i);
    if (pathMatch && pathMatch[1]) {
      try {
        rawUser = decodeURIComponent(pathMatch[1]);
      } catch (_e) {
        rawUser = pathMatch[1];
      }
    }
  }
  var cleanUser = String(rawUser || '').replace(/^@+/, '').trim();
  if (!cleanUser) {
    return null;
  }
  var sessionUser = getCurrentSessionUsername();
  var isOwn = Boolean(sessionUser && cleanUser.toLowerCase() === sessionUser.toLowerCase());
  var isProfilePage = !isPopover && Boolean((userPage && userPage.contains(card)) || card.classList.contains('UserCard--profile'));
  return {
    userPage: userPage,
    card: card,
    username: cleanUser,
    usernameFromCard: usernameFromCard,
    isOwn: isOwn,
    isProfilePage: isProfilePage,
    isPopover: isPopover
  };
}

function getActiveProfilePageContext() {
  var userPage = document.querySelector('.UserPage');
  var card = (userPage && userPage.querySelector('.UserCard:not(.UserCard--popover)')) ||
    document.querySelector('.UserCard--profile:not(.UserCard--popover)') ||
    document.querySelector('.UserCard:not(.UserCard--popover)');
  return buildProfileCardContext(card, userPage);
}

function applyProfileVisualProps(el, prof) {
  var accentTuple = core.hexToRgbTuple(prof.accentColor);
  var surfaceTuple = core.hexToRgbTuple(prof.surfaceColor);
  var alpha = (core.clampNumber(prof.cardOpacity, 35, 100, 88) / 100).toFixed(2);
  var bx = core.clampNumber(prof.bannerPosX == null ? 50 : prof.bannerPosX, 0, 100, 50);
  var by = core.clampNumber(prof.bannerPosY == null ? 50 : prof.bannerPosY, 0, 100, 50);
  var bz = (core.clampNumber(prof.bannerZoom == null ? 100 : prof.bannerZoom, 100, 300, 100) / 100).toFixed(2);
  var ax = core.clampNumber(prof.avatarPosX == null ? 50 : prof.avatarPosX, 0, 100, 50);
  var ay = core.clampNumber(prof.avatarPosY == null ? 50 : prof.avatarPosY, 0, 100, 50);
  var az = (core.clampNumber(prof.avatarZoom == null ? 110 : prof.avatarZoom, 100, 300, 110) / 100).toFixed(2);
  el.style.setProperty('--fp-prof-accent', prof.accentColor);
  el.style.setProperty('--fp-prof-accent-rgb', accentTuple.join(','));
  el.style.setProperty('--fp-prof-surface', prof.surfaceColor);
  el.style.setProperty('--fp-prof-surface-rgba', 'rgba(' + surfaceTuple.join(',') + ',' + alpha + ')');
  el.style.setProperty('--fp-prof-text', prof.textColor);
  el.style.setProperty('--fp-prof-radius', prof.radius + 'px');
  el.style.setProperty('--fp-prof-blur', prof.cardBlur + 'px');
  el.style.setProperty('--fp-prof-banner-x', bx + '%');
  el.style.setProperty('--fp-prof-banner-y', by + '%');
  el.style.setProperty('--fp-prof-banner-zoom', bz);
  el.style.setProperty('--fp-prof-av-x', ax + '%');
  el.style.setProperty('--fp-prof-av-y', ay + '%');
  el.style.setProperty('--fp-prof-av-zoom', az);
}

function isMusicProfilePage(ctx) {
  if (!ctx || !ctx.isProfilePage || ctx.isPopover || !ctx.usernameFromCard ||
      !isProfileThemesActive() || !settings.ui.profileMusicEnabled) return false;
  var path = window.location.pathname.match(/^\/u\/([^/]+)\/?$/i);
  if (!path) return false;
  try {
    return core.normalizeProfileCacheUsername(decodeURIComponent(path[1])) === core.normalizeProfileCacheUsername(ctx.username);
  } catch (_err) {
    return false;
  }
}

function createProfileMusicButton(track, ctx) {
  var button = document.createElement('button');
  var service = track.kind === 'youtube' ? 'YouTube' : 'SoundCloud';
  button.type = 'button';
  button.className = 'fp-profile-link-btn fp-profile-music';
  button.textContent = '♫ ' + service + ' ↗';
  if (!ctx) {
    button.disabled = true;
    button.title = 'Предпросмотр кнопки трека';
    return button;
  }
  button.title = 'Открыть трек в новой вкладке · ' + track.url;
  button.setAttribute('aria-label', 'Открыть трек профиля на ' + service + ' в новой вкладке');
  // Без iframe, обложек и даже href до клика. URL берём из проверенного кода, не из DOM.
  button.addEventListener('click', function (event) {
    event.stopPropagation();
    if (!event.isTrusted || !button.isConnected || !isMusicProfilePage(ctx)) return;
    window.open(track.url, '_blank', 'noopener,noreferrer');
  });
  return button;
}

function syncProfileMusicButton(ctx, profile) {
  var card = ctx.card;
  var previous = card.querySelector('.fp-profile-music');
  var track = profile && profile.musicUrl && isMusicProfilePage(ctx) && core.parseProfileMusicUrl(profile.musicUrl);
  if (previous) {
    if (track && previous._fpTrack === track.url && previous._fpOwner === ctx.username) return;
    var row = previous.parentElement;
    previous.remove();
    if (row && !row.childElementCount && row.classList.contains('fp-profile-links-bar')) row.remove();
  }
  if (!track) return;
  var bar = card.querySelector('.fp-profile-links-bar');
  if (!bar) {
    var host = card.querySelector('.UserCard-info') || card.querySelector('.UserCard-profile') || card;
    bar = document.createElement(host.tagName === 'UL' ? 'li' : 'div');
    bar.className = 'fp-profile-links-bar';
    host.appendChild(bar);
  }
  var button = createProfileMusicButton(track, ctx);
  button._fpTrack = track.url;
  button._fpOwner = ctx.username;
  bar.appendChild(button);
}

function createProfileActionButton(lnk) {
  if (lnk && lnk.kind === 'text') {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fp-profile-link-btn fp-profile-copy-btn';
    var displayLabel = lnk.label ? (lnk.label + ' | ' + lnk.text) : lnk.text;
    var baseTxt = displayLabel;
    btn.textContent = baseTxt;
    btn.title = 'Нажмите, чтобы скопировать: ' + lnk.text;
    var resetTimer = null;
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var done = function () {
        btn.classList.add('is-copied');
        btn.textContent = '✓ Скопировано: ' + lnk.text;
        if (resetTimer) clearTimeout(resetTimer);
        resetTimer = window.setTimeout(function () {
          btn.classList.remove('is-copied');
          btn.textContent = baseTxt;
        }, 1500);
      };
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(lnk.text).then(done).catch(function () {
          var ta = document.createElement('textarea');
          ta.value = lnk.text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); done(); } catch (_err) { /* ignore */ }
          ta.remove();
        });
      } else {
        var ta2 = document.createElement('textarea');
        ta2.value = lnk.text;
        ta2.style.position = 'fixed';
        ta2.style.opacity = '0';
        document.body.appendChild(ta2);
        ta2.select();
        try { document.execCommand('copy'); done(); } catch (_err2) { /* ignore */ }
        ta2.remove();
      }
    });
    return btn;
  }
  var anchor = document.createElement('a');
  anchor.className = 'fp-profile-link-btn';
  anchor.href = lnk.url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.textContent = '↗ ' + lnk.label;
  return anchor;
}

function resetProfileCardVisuals(card) {
  if (!card) return;
  card.classList.remove('fp-profile-customized', 'fp-has-profile-banner');
  card.removeAttribute('data-fp-profile-code');
  card.removeAttribute('data-fp-profile-sig'); delete card._fpAppliedProfile;
  [
    '--fp-prof-accent',
    '--fp-prof-accent-rgb',
    '--fp-prof-surface',
    '--fp-prof-surface-rgba',
    '--fp-prof-text',
    '--fp-prof-radius',
    '--fp-prof-blur',
    '--fp-prof-banner-x',
    '--fp-prof-banner-y',
    '--fp-prof-banner-zoom',
    '--fp-prof-av-x',
    '--fp-prof-av-y',
    '--fp-prof-av-zoom', 'background-position'
  ].forEach(function (prop) {
    card.style.removeProperty(prop);
  });
  card.querySelectorAll('.fp-profile-bg-layer, .fp-profile-banner, .fp-profile-avatar-frame, .fp-profile-status-row, .fp-profile-status-pill, .fp-profile-links-bar, .fp-av-clip, .fp-profile-custom-avatar, .fp-profile-bio-warn').forEach(function (n) {
    n.remove();
  });
  var avatarWrap = card.querySelector('.UserCard-avatar');
  if (avatarWrap) {
    avatarWrap.classList.remove('fp-frame-none', 'fp-frame-glow', 'fp-frame-gradient', 'fp-frame-dashed');
    avatarWrap.querySelectorAll('.Avatar').forEach(function (av) {
      av.style.removeProperty('display');
    });
  }
}

function restoreBioTokenChips(bioEl) {
  if (!bioEl) return;
  bioEl.querySelectorAll('.fp-profile-bio-chip[data-fp-raw-token]').forEach(function (chip) {
    var raw = chip.getAttribute('data-fp-raw-token') || '';
    chip.replaceWith(document.createTextNode(raw));
  });
}

function maskBioProfileToken(bioEl, rawMatch) {
  if (!bioEl || !rawMatch) return;
  // Do not touch bio while native editor textarea is open
  if (bioEl.querySelector('textarea, input')) {
    return;
  }
  var links = bioEl.querySelectorAll('a[href]');
  for (var i = 0; i < links.length; i++) {
    var a = links[i];
    var href = a.getAttribute('href') || '';
    if (href === rawMatch || /[?#&]fpp=(?:FPP[12]:)?[A-Za-z0-9_:-]{4,}|\bFPP[12]:[A-Za-z0-9_:-]{4,}/i.test(href)) {
      if (!a.previousSibling || !a.previousSibling.classList || !a.previousSibling.classList.contains('fp-profile-bio-chip')) {
        var chipLink = document.createElement('span');
        chipLink.className = 'fp-profile-bio-chip';
        chipLink.setAttribute('data-fp-raw-token', href);
        chipLink.title = 'Профиль оформлен через Forum+';
        chipLink.textContent = '✦ Оформление Forum+';
        a.replaceWith(chipLink);
      }
      return;
    }
  }

  var walker = document.createTreeWalker(bioEl, NodeFilter.SHOW_TEXT, null);
  var textNodes = [];
  var curNode;
  while ((curNode = walker.nextNode())) {
    if (curNode.parentElement && curNode.parentElement.closest('.fp-profile-bio-chip')) continue;
    if (curNode.nodeValue && curNode.nodeValue.indexOf(rawMatch) !== -1) {
      textNodes.push(curNode);
    }
  }
  textNodes.forEach(function (tn) {
    var val = tn.nodeValue || '';
    var idx = val.indexOf(rawMatch);
    if (idx === -1) return;
    var before = val.slice(0, idx);
    var after = val.slice(idx + rawMatch.length);
    var frag = document.createDocumentFragment();
    if (before) frag.appendChild(document.createTextNode(before));
    var chip = document.createElement('span');
    chip.className = 'fp-profile-bio-chip';
    chip.setAttribute('data-fp-raw-token', rawMatch);
    chip.title = 'Профиль оформлен через Forum+';
    chip.textContent = '✦ Оформление Forum+';
    frag.appendChild(chip);
    if (after) frag.appendChild(document.createTextNode(after));
    tn.parentNode.replaceChild(frag, tn);
  });
}
