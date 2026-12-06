    var DEV_BADGE_USER_IDS = { '1695813': 1, '559948': 1 };
    var verifiedUserIdMap = Object.create(null);
    var verifiedIdLookupInflight = Object.create(null);
    var verifiedIdNotFoundSet = Object.create(null);
    var devBadgeSvgSeq = 0;

    function normIdLookupKey(raw) {
      return typeof core.normalizeProfileCacheUsername === 'function'
        ? core.normalizeProfileCacheUsername(raw)
        : String(raw || '').replace(/^@+/, '').trim().toLowerCase();
    }

    function recordVerifiedUserId(username, slug, userId) {
      var strId = userId != null ? String(userId).trim() : '';
      if (!/^\d+$/.test(strId)) return;
      var k1 = normIdLookupKey(username);
      var k2 = normIdLookupKey(slug);
      if (k1) verifiedUserIdMap[k1] = strId;
      if (k2) verifiedUserIdMap[k2] = strId;
    }

    recordVerifiedUserIdHook = recordVerifiedUserId;

    function learnVerifiedIdsFromInitialPayload() {
      var payload = typeof readFlarumInitialPayload === 'function' ? readFlarumInitialPayload() : null;
      if (!payload || !payload.apiDocument) return;
      var nodes = [];
      if (payload.apiDocument.data) nodes.push(payload.apiDocument.data);
      if (Array.isArray(payload.apiDocument.included)) nodes = nodes.concat(payload.apiDocument.included);
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (!n || n.type !== 'users' || n.id == null) continue;
        var attrs = n.attributes || {};
        recordVerifiedUserId(attrs.username, attrs.slug, n.id);
      }
    }

    function resolveVerifiedUserId(username, slug) {
      var sTrim = String(slug || '').trim();
      if (/^\d+$/.test(sTrim) && Object.prototype.hasOwnProperty.call(DEV_BADGE_USER_IDS, sTrim)) {
        return sTrim;
      }
      var k1 = normIdLookupKey(username);
      var k2 = normIdLookupKey(slug);
      if (k1 && verifiedUserIdMap[k1]) return verifiedUserIdMap[k1];
      if (k2 && verifiedUserIdMap[k2]) return verifiedUserIdMap[k2];
      learnVerifiedIdsFromInitialPayload();
      if (k1 && verifiedUserIdMap[k1]) return verifiedUserIdMap[k1];
      if (k2 && verifiedUserIdMap[k2]) return verifiedUserIdMap[k2];
      return '';
    }

    function extractSlugFromAnchorContainer(container) {
      if (!container) return '';
      var link = container.querySelector('a[href*="/u/"]');
      if (!link) return '';
      var m = String(link.getAttribute('href') || '').match(/\/u\/([^/?#]+)/i);
      if (!m || !m[1]) return '';
      try { return decodeURIComponent(m[1]); } catch (_e) { return m[1]; }
    }

    function fetchUserIdFromApiIfNeeded(username, slug) {
      var target = String(slug || username || '').trim();
      var key = normIdLookupKey(target);
      if (!key || detectSandboxEnv() || typeof fetch !== 'function') return;
      if (verifiedUserIdMap[key] || verifiedIdLookupInflight[key] || verifiedIdNotFoundSet[key]) return;
      verifiedIdLookupInflight[key] = true;
      var isNum = /^\d+$/.test(target);
      var url = getForumOrigin() + '/api/users/' + encodeURIComponent(target) + (isNum ? '' : '?bySlug=true');
      fetch(url, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/vnd.api+json' }
      }).then(function (resp) {
        if (!resp || !resp.ok) {
          verifiedIdNotFoundSet[key] = true;
          return null;
        }
        return resp.json().then(function (json) {
          var d = json && json.data;
          if (d && d.type === 'users' && d.id != null) {
            var attrs = d.attributes || {};
            recordVerifiedUserId(attrs.username || username, attrs.slug || slug, d.id);
            syncDevBadgesInDom(false);
          } else {
            verifiedIdNotFoundSet[key] = true;
          }
        });
      }).catch(function () {
        // ignore transient network errors
      }).finally(function () {
        delete verifiedIdLookupInflight[key];
      });
    }

    function queryBridgeUserIdsBatch(names, profileFallbacks) {
      if (!names.length || detectSandboxEnv() || typeof requestUserBiosFromBridge !== 'function') {
        if (Array.isArray(profileFallbacks)) {
          profileFallbacks.forEach(function (fb) { fetchUserIdFromApiIfNeeded(fb.username, fb.slug); });
        }
        return;
      }
      var batchKey = names.join('|').toLowerCase();
      if (verifiedIdLookupInflight['bridge:' + batchKey]) return;
      verifiedIdLookupInflight['bridge:' + batchKey] = true;
      requestUserBiosFromBridge(names).then(function (usersMap) {
        var foundDev = false;
        Object.keys(usersMap || {}).forEach(function (k) {
          var rec = usersMap[k];
          if (rec && rec.id != null) {
            recordVerifiedUserId(k, k, rec.id);
            if (Object.prototype.hasOwnProperty.call(DEV_BADGE_USER_IDS, String(rec.id).trim())) {
              foundDev = true;
            }
          }
        });
        if (Array.isArray(profileFallbacks)) {
          profileFallbacks.forEach(function (fb) {
            if (!resolveVerifiedUserId(fb.username, fb.slug)) {
              fetchUserIdFromApiIfNeeded(fb.username, fb.slug);
            }
          });
        }
        if (foundDev) syncDevBadgesInDom(false);
      }).finally(function () {
        delete verifiedIdLookupInflight['bridge:' + batchKey];
      });
    }

    function buildForumPlusDevBadgeItem(uid) {
      var seq = ++devBadgeSvgSeq;
      var gradId = 'fpDevGrad' + seq;
      var bgId = 'fpDevBg' + seq;

      var li = document.createElement('li');
      li.className = 'fp-dev-badge-item';
      li.setAttribute('data-fp-dev-badge', uid);

      var badge = document.createElement('span');
      badge.className = 'Badge fp-dev-badge';
      badge.setAttribute('tabindex', '0');
      badge.setAttribute('aria-label', 'forum+ dev');
      badge.innerHTML =
        '<svg class="fp-dev-badge-svg" width="22" height="22" viewBox="0 0 28 28" fill="none" aria-hidden="true">' +
        '<defs>' +
        '<radialGradient id="' + bgId + '" cx="30%" cy="25%" r="85%">' +
        '<stop offset="0%" stop-color="#252b59"/><stop offset="100%" stop-color="#0b0f21"/>' +
        '</radialGradient>' +
        '<linearGradient id="' + gradId + '" x1="14" y1="7" x2="25" y2="18" gradientUnits="userSpaceOnUse">' +
        '<stop offset="0%" stop-color="#38BDF8"/><stop offset="55%" stop-color="#818CF8"/><stop offset="100%" stop-color="#C084FC"/>' +
        '</linearGradient>' +
        '</defs>' +
        '<circle cx="14" cy="14" r="14" fill="url(#' + bgId + ')"/>' +
        '<rect x="5" y="6.2" width="3.7" height="15.6" rx="1.2" fill="#F8FAFC"/>' +
        '<rect x="5" y="6.2" width="10.4" height="3.5" rx="1.2" fill="#F8FAFC"/>' +
        '<rect x="5" y="12.5" width="8.0" height="3.3" rx="1.1" fill="#F8FAFC"/>' +
        '<rect x="18.6" y="8.4" width="2.9" height="9.2" rx="1.1" fill="url(#' + gradId + ')"/>' +
        '<rect x="15.4" y="11.6" width="9.2" height="2.9" rx="1.1" fill="url(#' + gradId + ')"/>' +
        '</svg>';

      var tip = document.createElement('span');
      tip.className = 'fp-dev-tooltip';
      tip.setAttribute('role', 'tooltip');
      tip.textContent = 'forum+ dev';

      badge.appendChild(tip);
      li.appendChild(badge);
      return li;
    }

    function removeDevBadgesInScope(scopeEl) {
      if (!scopeEl) return;
      scopeEl.querySelectorAll('.fp-dev-badge-item').forEach(function (el) { el.remove(); });
      scopeEl.querySelectorAll('.fp-dev-badges-host').forEach(function (ul) {
        if (!ul.children.length) ul.remove();
      });
    }

    function ensureBadgesList(containerEl, listClass, insertAfterEl, uid) {
      if (!containerEl) return;
      var isDev = Boolean(uid && Object.prototype.hasOwnProperty.call(DEV_BADGE_USER_IDS, uid));
      if (!isDev) {
        removeDevBadgesInScope(containerEl);
        return;
      }
      var listEl = null;
      var nativeList = containerEl.querySelector('.' + listClass + ':not(.fp-dev-badges-host)');
      if (nativeList) {
        containerEl.querySelectorAll('.' + listClass + '.fp-dev-badges-host').forEach(function (ul) {
          ul.remove();
        });
        listEl = nativeList;
      } else {
        listEl = containerEl.querySelector('.' + listClass + '.fp-dev-badges-host');
      }

      if (!listEl) {
        listEl = document.createElement('ul');
        listEl.className = listClass + ' badges fp-dev-badges-host';
        if (insertAfterEl && insertAfterEl.parentElement === containerEl) {
          insertAfterEl.insertAdjacentElement('afterend', listEl);
        } else {
          containerEl.appendChild(listEl);
        }
      }
      var existing = listEl.querySelectorAll('.fp-dev-badge-item');
      if (existing.length === 1 && existing[0].getAttribute('data-fp-dev-badge') === uid) return;
      existing.forEach(function (el) { el.remove(); });
      listEl.appendChild(buildForumPlusDevBadgeItem(uid));
    }

    function syncDevBadgesInDom(allowNetwork, scopeCardsOnly) {
      if (!isForumPlusActive()) {
        removeDevBadgesInScope(document);
        return;
      }

      var missingNames = [];
      var missingSet = new Set();
      var profileFallbacks = [];
      var collectMissing = function (uname, slug) {
        [uname, slug].forEach(function (n) {
          var clean = String(n || '').trim();
          var lk = clean.toLowerCase();
          if (clean && !missingSet.has(lk)) {
            missingSet.add(lk);
            missingNames.push(clean);
          }
        });
      };

      var userPage = document.querySelector('.UserPage');
      document.querySelectorAll('.UserCard').forEach(function (card) {
        var ctx = typeof buildProfileCardContext === 'function' ? buildProfileCardContext(card, userPage) : null;
        var profileWrap = card.querySelector('.UserCard-profile') || card;
        var identityEl = card.querySelector('.UserCard-identity');
        if (!ctx || !identityEl) {
          removeDevBadgesInScope(card);
          return;
        }
        var slug = extractSlugFromAnchorContainer(card) || ctx.username;
        var uid = resolveVerifiedUserId(ctx.username, slug);
        if (!uid && allowNetwork !== false) {
          collectMissing(ctx.username, slug);
          profileFallbacks.push({ username: ctx.username, slug: slug });
        }
        ensureBadgesList(profileWrap, 'UserCard-badges', identityEl, uid);
      });

      var hasDevBadgeInEl = function (el) {
        return typeof el.getElementsByClassName === 'function'
          ? el.getElementsByClassName('fp-dev-badge-item').length > 0
          : Boolean(el.querySelector && el.querySelector('.fp-dev-badge-item'));
      };

      if (!scopeCardsOnly) {
        var posts = document.querySelectorAll('.PostStream .CommentPost');
        for (var pIdx = 0; pIdx < posts.length; pIdx++) {
          var post = posts[pIdx];
          var cachedUid = post.dataset ? post.dataset.fpDevUid : '';
          if (cachedUid && !Object.prototype.hasOwnProperty.call(DEV_BADGE_USER_IDS, cachedUid) && !hasDevBadgeInEl(post)) {
            continue;
          }
          var header = post.querySelector('.Post-header');
          var unameEl = header ? header.querySelector('.username') : null;
          var postUserEl = header ? header.querySelector('.PostUser') : null;
          if (!header || !unameEl || !postUserEl || unameEl.hasAttribute('data-fp-za-orig')) {
            if (post.dataset) delete post.dataset.fpDevUid;
            if (hasDevBadgeInEl(post)) removeDevBadgesInScope(post);
            continue;
          }
          var uname = (unameEl.textContent || '').trim();
          var slug = extractSlugFromAnchorContainer(header) || uname;
          var uid = resolveVerifiedUserId(uname, slug);
          if (!uid && allowNetwork !== false) {
            collectMissing(uname, slug);
          }
          if (uid && post.dataset) post.dataset.fpDevUid = uid;
          if (uid && Object.prototype.hasOwnProperty.call(DEV_BADGE_USER_IDS, uid)) {
            var nameEl = postUserEl.querySelector('.PostUser-name');
            ensureBadgesList(postUserEl, 'PostUser-badges', nameEl, uid);
          } else if (hasDevBadgeInEl(post)) {
            removeDevBadgesInScope(post);
          }
        }
      }

      if (allowNetwork !== false && (missingNames.length || profileFallbacks.length)) {
        queryBridgeUserIdsBatch(missingNames, profileFallbacks);
      }
    }

    syncDevBadgesHook = syncDevBadgesInDom;
