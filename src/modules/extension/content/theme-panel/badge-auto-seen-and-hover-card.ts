// @ts-nocheck
// Авто-прочтение бейджей и карточка антифишинга при наведении на ссылки (`hideHoverCard`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var panelScrollEl = panel.querySelector('.fp-scroll');
// При малой высоте оставляем закреплённой только шапку. Сохраняем тот же
// контейнер прокрутки для наблюдателя значков и переходов по настройкам.
var shortPanelViewport = window.matchMedia('(max-height: 500px)');
var panelSearchBlock = panel.querySelector('.fp-settings-search');
var panelFooterBlock = panel.querySelector('.fp-foot');
function positionPanelSections() {
  var compact = shortPanelViewport.matches;
  if (compact === (panelSearchBlock.parentElement === panelScrollEl)) return;
  var target = compact ? panelScrollEl : panel;
  var before = compact ? panelScrollEl.firstChild : panelScrollEl;
  var active = document.activeElement;
  var editing = panelSearchBlock.contains(active) && active.matches('input[data-settings-search]');
  if (typeof target.moveBefore === 'function') {
    // В отличие от повторной вставки, перенос не прерывает ввод с клавиатуры.
    target.moveBefore(panelSearchBlock, before);
    target.moveBefore(panelFooterBlock, null);
  } else {
    var selection = editing && [active.selectionStart, active.selectionEnd, active.selectionDirection];
    target.insertBefore(panelSearchBlock, before);
    target.append(panelFooterBlock);
    if (editing) {
      active.focus({ preventScroll: true });
      active.setSelectionRange(...selection);
    }
  }
  if (compact && editing) panelScrollEl.scrollTop = 0;
}
positionPanelSections();
shortPanelViewport.addEventListener('change', positionPanelSections);

var visibleBadgeObserver = typeof IntersectionObserver === 'function' && panelScrollEl
  ? new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var fid = entry.target.getAttribute('data-new-target');
        if (!fid || seenFeaturesSet.has(fid)) return;
        var viewEl = entry.target.closest('.fp-view');
        var canAutoDismiss = panel.classList.contains('open') && (!viewEl || !viewEl.hidden) && entry.isIntersecting;
        if (canAutoDismiss) {
          if (!badgeDwellTimers[fid]) {
            badgeDwellTimers[fid] = window.setTimeout(function () {
              delete badgeDwellTimers[fid];
              if (panel.classList.contains('open') && (!viewEl || !viewEl.hidden)) {
                markFeatureSeen(fid);
              }
            }, 1200);
          }
        } else {
          clearBadgeDwellTimer(fid);
        }
      });
    }, { root: panelScrollEl, threshold: 0.55 })
  : null;

if (visibleBadgeObserver) {
  panel.querySelectorAll('[data-new-target]').forEach(function (el) {
    visibleBadgeObserver.observe(el);
  });
}

function scheduleVisibleBadgeAutoSeen() {
  if (!panelScrollEl) return;
  var rootRect = panelScrollEl.getBoundingClientRect();
  panel.querySelectorAll('[data-new-target]').forEach(function (el) {
    var fid = el.getAttribute('data-new-target');
    if (!fid || seenFeaturesSet.has(fid)) return;
    var viewEl = el.closest('.fp-view');
    if (!panel.classList.contains('open') || (viewEl && viewEl.hidden)) {
      clearBadgeDwellTimer(fid);
      return;
    }
    var rect = el.getBoundingClientRect();
    var visible = rect.height > 0 && rect.bottom > rootRect.top + 12 && rect.top < rootRect.bottom - 12;
    if (visible) {
      if (!badgeDwellTimers[fid]) {
        badgeDwellTimers[fid] = window.setTimeout(function () {
          delete badgeDwellTimers[fid];
          if (panel.classList.contains('open') && (!viewEl || !viewEl.hidden)) {
            markFeatureSeen(fid);
          }
        }, 1200);
      }
    } else {
      clearBadgeDwellTimer(fid);
    }
  });
}

syncNewFeatureBadges();
syncComposerHelpers();

// #32 Anti-phishing link hover card (reply/mention hover uses native forum popup only)
var hoverTargetEl = null;

function hideHoverCard() {
  hoverTargetEl = null;
  if (!hoverCard) return;
  hoverCard.hidden = true;
  hoverCard.innerHTML = '';
}

function positionHoverCard(clientX, clientY) {
  if (!hoverCard) return;
  var cardW = Math.min(360, window.innerWidth - 24);
  var x = Math.max(12, Math.min(window.innerWidth - cardW - 12, clientX + 14));
  var y = clientY + 18;
  if (y + 160 > window.innerHeight) {
    y = Math.max(12, clientY - 150);
  }
  hoverCard.style.left = x + 'px';
  hoverCard.style.top = y + 'px';
}

document.addEventListener('pointerover', function (e) {
  var target = e.target && e.target.nodeType === 3 ? e.target.parentElement : e.target;
  if (!target || typeof target.closest !== 'function') return;

  if (!isForumPlusActive()) {
    if (hoverTargetEl || (hoverCard && !hoverCard.hidden)) hideHoverCard();
    return;
  }
  var postLink = settings.ui.safeLinksEnabled
    ? target.closest('.Post-body a[href]:not(.PostMention):not(.UserMention):not(.GroupMention)')
    : null;
  if (hoverCard && postLink && typeof core.inspectExternalLink === 'function') {
    var info = core.inspectExternalLink(postLink.getAttribute('href'), postLink.textContent, window.location.hostname);
    if (info && (info.isExternal || info.isMismatch)) {
      hoverTargetEl = postLink;
      applyExtensionThemeAttrs();
      hoverCard.innerHTML = '';
      var lHd = document.createElement('div');
      lHd.className = 'fp-hc-head';
      var lTitle = document.createElement('span');
      lTitle.className = 'fp-hc-author';
      lTitle.textContent = info.isMismatch ? 'Внимание: домен не совпадает' : 'Внешняя ссылка';
      var lHost = document.createElement('span');
      lHost.textContent = info.host;
      lHd.append(lTitle, lHost);
      var lBody = document.createElement('div');
      lBody.className = 'fp-hc-body';
      lBody.textContent = 'Ведёт на: ' + info.host;
      hoverCard.append(lHd, lBody);
      if (info.isMismatch) {
        var warn = document.createElement('div');
        warn.className = 'fp-hc-warn';
        warn.textContent = 'В тексте указан домен «' + info.claimedHost + '», но ссылка ведёт на «' + info.host + '»!';
        hoverCard.appendChild(warn);
      }
      positionHoverCard(e.clientX, e.clientY);
      hoverCard.hidden = false;
      return;
    }
  }

  if (hoverTargetEl && !hoverTargetEl.contains(target)) {
    hideHoverCard();
  }
}, true);

document.addEventListener('pointerout', function (e) {
  if (hoverTargetEl && (!e.relatedTarget || !hoverTargetEl.contains(e.relatedTarget))) {
    hideHoverCard();
  }
}, true);
