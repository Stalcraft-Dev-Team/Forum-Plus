  function runPostEnhancementSlice(batch, ctx) {
    var toMeasure = [];
    var quotesToMeasure = [];
    for (var sIdx = 0; sIdx < batch.length; sIdx++) {
      enhanceSingleStalePost(batch[sIdx], ctx, toMeasure, quotesToMeasure);
    }
    applyBatchCollapseMeasurements(toMeasure, quotesToMeasure, ctx.ui);
  }

  function scheduleRemainingEnhancementChunks(remaining, ctx) {
    if (!remaining || !remaining.length) return;
    postEnhanceChunkRaf = window.requestAnimationFrame(function () {
      postEnhanceChunkRaf = 0;
      if (isApplyingPostEnhancements) {
        postEnhancePending = true;
        return;
      }
      isApplyingPostEnhancements = true;
      try {
        var nextBatch = remaining.splice(0, 14);
        runPostEnhancementSlice(nextBatch, ctx);
        if (remaining.length > 0) {
          scheduleRemainingEnhancementChunks(remaining, ctx);
        }
      } finally {
        isApplyingPostEnhancements = false;
        if (postEnhancePending && !postEnhanceChunkRaf) {
          var nextForce = postEnhancePendingForce;
          postEnhancePending = false;
          postEnhancePendingForce = false;
          schedulePostEnhancements(nextForce);
        }
      }
    });
  }

  function applyBatchCollapseMeasurements(toMeasure, quotesToMeasure, ui) {
    var heights = toMeasure.length ? new Array(toMeasure.length) : [];
    for (var mIdx = 0; mIdx < toMeasure.length; mIdx++) {
      var mBody = toMeasure[mIdx].body;
      heights[mIdx] = (mBody && mBody.isConnected) ? mBody.scrollHeight : 0;
    }
    var quoteMetrics = quotesToMeasure.length ? new Array(quotesToMeasure.length) : [];
    for (var qmIdx = 0; qmIdx < quotesToMeasure.length; qmIdx++) {
      var qNode = quotesToMeasure[qmIdx];
      quoteMetrics[qmIdx] = (qNode && qNode.isConnected)
        ? { height: qNode.scrollHeight, hasNested: Boolean(qNode.querySelector('blockquote')) }
        : { height: 0, hasNested: false };
    }

    for (var wIdx = 0; wIdx < toMeasure.length; wIdx++) {
      var bodyEl = toMeasure[wIdx].body;
      var commentEl = toMeasure[wIdx].comment;
      if (!bodyEl || !bodyEl.isConnected || !bodyEl.parentElement || !commentEl || !commentEl.isConnected || !commentEl.parentElement) {
        continue;
      }
      var expandSlot = null;
      var existingSlots = commentEl.querySelectorAll('.fp-post-expand-slot');
      for (var es = 0; es < existingSlots.length; es++) {
        if (!expandSlot && existingSlots[es].parentElement === commentEl) expandSlot = existingSlots[es];
        else existingSlots[es].remove();
      }
      if (bodyEl.nextElementSibling && bodyEl.nextElementSibling.classList.contains('fp-expand-post-btn')) {
        bodyEl.nextElementSibling.remove();
      }
      var nextBtn = expandSlot ? expandSlot.querySelector('.fp-expand-post-btn') : null;
      var needsCollapse = heights[wIdx] > ui.longPostMaxHeight + 48;
      var userExpanded = bodyEl.dataset.fpUserExpanded === '1';

      if (needsCollapse) {
        bodyEl.dataset.fpWasCollapsed = '1';
        bodyEl.classList.toggle('fp-post-collapsed', !userExpanded);
        if (!expandSlot && commentEl.isConnected && commentEl.parentElement) {
          expandSlot = document.createElement('div');
          expandSlot.className = 'fp-post-expand-slot';
          expandSlot.setAttribute('data-fp-post-expand-slot', '1');
          commentEl.appendChild(expandSlot);
        }
        if (expandSlot && !nextBtn) {
          nextBtn = document.createElement('button');
          nextBtn.type = 'button';
          nextBtn.className = 'fp-expand-post-btn';
          (function (targetBody, targetBtn) {
            targetBtn.addEventListener('click', function (e) {
              e.stopPropagation();
              var nowExpanded = targetBody.dataset.fpUserExpanded !== '1';
              targetBody.dataset.fpUserExpanded = nowExpanded ? '1' : '0';
              targetBody.classList.toggle('fp-post-collapsed', !nowExpanded);
              targetBtn.textContent = nowExpanded ? 'Свернуть пост' : 'Показать полностью';
            });
          })(bodyEl, nextBtn);
          expandSlot.appendChild(nextBtn);
        }
        if (nextBtn) nextBtn.textContent = userExpanded ? 'Свернуть пост' : 'Показать полностью';
      } else {
        delete bodyEl.dataset.fpWasCollapsed;
        bodyEl.classList.remove('fp-post-collapsed');
        if (expandSlot) expandSlot.remove();
      }
    }

    for (var qwIdx = 0; qwIdx < quotesToMeasure.length; qwIdx++) {
      var quoteEl = quotesToMeasure[qwIdx];
      if (!quoteEl || !quoteEl.isConnected || !quoteEl.parentElement || !quoteEl.parentElement.isConnected) {
        continue;
      }
      var qm = quoteMetrics[qwIdx];
      var qNext = quoteEl.nextElementSibling;
      var qSlot = qNext && qNext.classList.contains('fp-quote-expand-slot') ? qNext : null;
      var qBtn = qSlot ? qSlot.querySelector('.fp-expand-quote-btn') : (qNext && qNext.classList.contains('fp-expand-quote-btn') ? qNext : null);
      var needsQuoteCollapse = qm.height > 130 || (qm.hasNested && qm.height > 95);
      var quoteUserExpanded = quoteEl.dataset.fpQuoteExpanded === '1';

      if (needsQuoteCollapse) {
        quoteEl.classList.toggle('fp-quote-collapsed', !quoteUserExpanded);
        if (!qSlot && quoteEl.parentElement && quoteEl.parentElement.isConnected) {
          qSlot = document.createElement('div');
          qSlot.className = 'fp-quote-expand-slot';
          if (qBtn) qSlot.appendChild(qBtn);
          quoteEl.parentElement.insertBefore(qSlot, quoteEl.nextSibling);
        }
        if (qSlot && !qBtn) {
          qBtn = document.createElement('button');
          qBtn.type = 'button';
          qBtn.className = 'fp-expand-quote-btn';
          (function (targetQuote, targetQBtn) {
            targetQBtn.addEventListener('click', function (e) {
              e.stopPropagation();
              var nowOpen = targetQuote.dataset.fpQuoteExpanded !== '1';
              targetQuote.dataset.fpQuoteExpanded = nowOpen ? '1' : '0';
              targetQuote.classList.toggle('fp-quote-collapsed', !nowOpen);
              targetQBtn.textContent = nowOpen ? 'Свернуть цитату' : 'Развернуть цитату';
            });
          })(quoteEl, qBtn);
          qSlot.appendChild(qBtn);
        }
        if (qBtn) qBtn.textContent = quoteUserExpanded ? 'Свернуть цитату' : 'Развернуть цитату';
      } else {
        quoteEl.classList.remove('fp-quote-collapsed');
        if (qSlot) qSlot.remove();
        else if (qBtn) qBtn.remove();
      }
    }
  }

  function schedulePostEnhancements(forceAll) {
    if (forceAll) postEnhancePendingForce = true;
    if (postEnhanceTimer !== null) {
      return;
    }
    postEnhanceTimer = window.setTimeout(function () {
      postEnhanceTimer = null;
      var runForce = Boolean(forceAll || postEnhancePendingForce);
      postEnhancePendingForce = false;
      applyPostEnhancements(runForce);
    }, 90);
  }

  function buildFPlusLogoSvg(size) {
    var px = size || 24;
    return (
      '<svg width="' + px + '" height="' + px + '" viewBox="0 0 28 28" fill="none" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="fpPlusGrad" x1="14" y1="7" x2="25" y2="18" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#38BDF8"/>' +
      '<stop offset="55%" stop-color="#818CF8"/>' +
      '<stop offset="100%" stop-color="#C084FC"/>' +
      '</linearGradient>' +
      '</defs>' +
      '<rect x="4" y="5" width="4" height="18" rx="1.4" fill="#F8FAFC"/>' +
      '<rect x="4" y="5" width="11.5" height="3.8" rx="1.4" fill="#F8FAFC"/>' +
      '<rect x="4" y="12.4" width="8.8" height="3.6" rx="1.3" fill="#F8FAFC"/>' +
      '<rect x="19.1" y="7.5" width="3.2" height="10.2" rx="1.2" fill="url(#fpPlusGrad)"/>' +
      '<rect x="15.6" y="11" width="10.2" height="3.2" rx="1.2" fill="url(#fpPlusGrad)"/>' +
      '</svg>'
    );
  }

  function mountThemeEditor() {
    if (document.getElementById('exbo-qr-theme-launch')) {
      return;
    }

    var style = document.createElement('style');
    style.id = 'forumplus-editor-styles';
    style.textContent = [
