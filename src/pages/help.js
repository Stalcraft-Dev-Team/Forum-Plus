'use strict';

(function () {
  var searchInput = document.getElementById('help-search');
  var clearBtn = document.getElementById('help-search-clear');
  var countBadge = document.getElementById('help-search-count');
  var kbdHint = document.getElementById('help-search-kbd');
  var emptyState = document.getElementById('empty-search');
  var emptyResetBtn = document.getElementById('empty-reset-btn');
  var sections = Array.prototype.slice.call(document.querySelectorAll('[data-search-section]'));
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.toc a[href^="#"]'));

  var SKIP_HIGHLIGHT_TAGS = {
    CODE: true,
    PRE: true,
    KBD: true,
    BUTTON: true,
    SCRIPT: true,
    STYLE: true,
    SVG: true
  };

  function removeHighlights(root) {
    if (!root) return;
    var marks = root.querySelectorAll('mark.fp-hl');
    for (var i = 0; i < marks.length; i++) {
      var mark = marks[i];
      var parent = mark.parentNode;
      if (!parent) continue;
      parent.replaceChild(document.createTextNode(mark.textContent || ''), mark);
      parent.normalize();
    }
  }

  function highlightTerms(root, terms) {
    if (!root || !terms.length || typeof document.createTreeWalker !== 'function') return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    var node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || !node.nodeValue.trim()) continue;
      var p = node.parentElement;
      if (!p) continue;
      var skip = false;
      var cur = p;
      while (cur && cur !== root) {
        if (SKIP_HIGHLIGHT_TAGS[cur.tagName] || cur.classList.contains('fp-hl')) {
          skip = true;
          break;
        }
        cur = cur.parentElement;
      }
      if (!skip) nodes.push(node);
    }

    var escaped = terms.map(function (t) {
      return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    });
    var rx = new RegExp('(' + escaped.join('|') + ')', 'gi');

    for (var j = 0; j < nodes.length; j++) {
      var tn = nodes[j];
      var txt = tn.nodeValue || '';
      rx.lastIndex = 0;
      if (!rx.test(txt)) continue;
      rx.lastIndex = 0;

      var frag = document.createDocumentFragment();
      var last = 0;
      var m;
      while ((m = rx.exec(txt)) !== null) {
        if (m.index > last) {
          frag.appendChild(document.createTextNode(txt.slice(last, m.index)));
        }
        var mk = document.createElement('mark');
        mk.className = 'fp-hl';
        mk.textContent = m[0];
        frag.appendChild(mk);
        last = m.index + m[0].length;
        if (m[0].length === 0) break;
      }
      if (last < txt.length) {
        frag.appendChild(document.createTextNode(txt.slice(last)));
      }
      if (tn.parentNode) {
        tn.parentNode.replaceChild(frag, tn);
      }
    }
  }

  function buildSearchTerms(raw) {
    var lower = raw.toLowerCase();
    if (!lower) return [];
    return lower.split(/\s+/).filter(Boolean);
  }

  function runSearchFilter() {
    var raw = String((searchInput && searchInput.value) || '').trim();
    var terms = buildSearchTerms(raw);
    var matchedItems = 0;

    if (clearBtn) clearBtn.hidden = !raw;
    if (kbdHint) kbdHint.hidden = Boolean(raw);

    sections.forEach(function (sec) {
      var secHead = sec.querySelector('.sec-head');
      var secTitleText = secHead ? (secHead.textContent || '').toLowerCase() : '';
      var items = Array.prototype.slice.call(sec.querySelectorAll('[data-search-item]'));
      var visibleInSection = 0;

      items.forEach(function (item) {
        removeHighlights(item);
        if (!terms.length) {
          item.hidden = false;
          visibleInSection += 1;
          matchedItems += 1;
          return;
        }
        var tags = String(item.getAttribute('data-tags') || '').toLowerCase();
        var numAttr = String(item.getAttribute('data-num') || '').toLowerCase();
        var hay = (item.textContent || '').toLowerCase() + ' ' + numAttr + ' ' + tags + ' ' + secTitleText;
        var allMatch = terms.every(function (term) {
          var cleanTerm = term.replace(/\.+$/, '');
          return hay.indexOf(term) !== -1 || (cleanTerm && hay.indexOf(cleanTerm) !== -1);
        });
        item.hidden = !allMatch;
        if (allMatch) {
          visibleInSection += 1;
          matchedItems += 1;
          var hlTerms = terms.map(function (t) {
            return t;
          });
          highlightTerms(item, hlTerms);
        }
      });

      sec.hidden = terms.length > 0 && visibleInSection === 0;
    });

    if (countBadge) {
      countBadge.hidden = !terms.length;
      countBadge.textContent = 'Пунктов: ' + matchedItems;
    }
    if (emptyState) {
      emptyState.hidden = !(terms.length > 0 && matchedItems === 0);
    }

    syncActiveTocByScroll();
  }

  if (searchInput) {
    searchInput.addEventListener('input', runSearchFilter);
  }
  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      if (!searchInput) return;
      searchInput.value = '';
      runSearchFilter();
      searchInput.focus();
    });
  }
  if (emptyResetBtn) {
    emptyResetBtn.addEventListener('click', function () {
      if (!searchInput) return;
      searchInput.value = '';
      runSearchFilter();
      searchInput.focus();
    });
  }

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
      e.preventDefault();
      if (searchInput) {
        searchInput.focus();
        searchInput.select();
      }
      return;
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var active = document.activeElement;
      var tag = active && active.tagName ? active.tagName.toUpperCase() : '';
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !(active && active.isContentEditable)) {
        e.preventDefault();
        if (searchInput) searchInput.focus();
      }
      return;
    }
    if (e.key === 'Escape' && document.activeElement === searchInput && searchInput && searchInput.value) {
      searchInput.value = '';
      runSearchFilter();
    }
  });

  // One-click Copy Example buttons
  function fallbackCopyText(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch (_err) {
      // ignore
    }
    ta.remove();
  }

  document.querySelectorAll('[data-copy-target]').forEach(function (btn) {
    var resetTimer = 0;
    var defaultLabel = btn.textContent || 'Скопировать пример';
    btn.addEventListener('click', function () {
      var targetId = btn.getAttribute('data-copy-target');
      var codeEl = targetId ? document.getElementById(targetId) : null;
      var text = codeEl ? codeEl.textContent || '' : '';
      if (!text) return;

      var onCopied = function () {
        btn.classList.add('is-copied');
        btn.textContent = 'Скопировано ✓';
        clearTimeout(resetTimer);
        resetTimer = window.setTimeout(function () {
          btn.classList.remove('is-copied');
          btn.textContent = defaultLabel;
        }, 1800);
      };

      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(onCopied).catch(function () {
          fallbackCopyText(text);
          onCopied();
        });
      } else {
        fallbackCopyText(text);
        onCopied();
      }
    });
  });

  // Active Table of Contents tracking on scroll
  function setActiveTocId(id) {
    if (!id) return;
    tocLinks.forEach(function (link) {
      var target = link.getAttribute('data-toc') || (link.getAttribute('href') || '').slice(1);
      link.classList.toggle('is-active', target === id);
    });
  }

  var observedSections = Array.prototype.slice.call(
    document.querySelectorAll('.doc-section[id]')
  );

  var topbar = document.querySelector('.topbar');
  var anchorOffset = 90;
  function updateAnchorOffset() {
    anchorOffset = topbar.offsetHeight + 12;
    document.documentElement.style.setProperty('--help-anchor-offset', anchorOffset + 'px');
    syncActiveTocByScroll();
  }
  updateAnchorOffset();
  new ResizeObserver(updateAnchorOffset).observe(topbar);

  function syncActiveTocByScroll() {
    var topLine = anchorOffset + 60;
    var bestId = '';
    for (var i = 0; i < observedSections.length; i++) {
      var el = observedSections[i];
      if (el.hidden) continue;
      var rect = el.getBoundingClientRect();
      if (rect.top <= topLine && rect.bottom > anchorOffset) {
        bestId = el.id;
      }
    }
    if (!bestId) {
      for (var j = 0; j < observedSections.length; j++) {
        if (!observedSections[j].hidden) {
          bestId = observedSections[j].id;
          break;
        }
      }
    }
    if (bestId) setActiveTocId(bestId);
  }

  var scrollTick = false;
  window.addEventListener('scroll', function () {
    if (scrollTick) return;
    scrollTick = true;
    window.requestAnimationFrame(function () {
      scrollTick = false;
      syncActiveTocByScroll();
    });
  }, { passive: true });

  tocLinks.forEach(function (link) {
    link.addEventListener('click', function () {
      var href = link.getAttribute('href') || '';
      if (href.charAt(0) === '#' && searchInput && searchInput.value) {
        var targetEl = document.getElementById(href.slice(1));
        if (targetEl && targetEl.hidden) {
          searchInput.value = '';
          runSearchFilter();
        }
      }
      setActiveTocId(href.slice(1));
    });
  });

  syncActiveTocByScroll();
})();
