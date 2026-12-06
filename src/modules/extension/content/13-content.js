          continue;
        }
        if (child.classList && child.classList.contains('PostMention')) {
          var replyName = (child.textContent || '').replace(/^[\s↩↪@]+/, '').trim();
          if (replyName) {
            if (/(?:^|\n)\s*$/.test(textBuf)) {
              flushText();
              var prevBlk = blocks.length ? blocks[blocks.length - 1] : null;
              if (prevBlk && prevBlk.type === 'reply') {
                if (prevBlk.authors.indexOf(replyName) === -1) {
                  prevBlk.authors.push(replyName);
                }
              } else {
                blocks.push({ type: 'reply', authors: [replyName] });
              }
            } else {
              textBuf += '@' + replyName;
              if (typeof pushPngStyledText === 'function') pushPngStyledText(runsBuf, '@' + replyName, childStyle);
            }
          }
          continue;
        }

        var isBlockTag = tag === 'P' || tag === 'DIV' || tag === 'PRE' || tag === 'FIGURE' || tag === 'LI' || /^H[1-6]$/.test(tag);
        if (tag === 'LI') {
          textBuf += '\n• ';
          if (typeof pushPngStyledText === 'function') pushPngStyledText(runsBuf, '\n• ', childStyle);
        } else if (isBlockTag) {
          textBuf += '\n\n';
          if (typeof pushPngStyledText === 'function') pushPngStyledText(runsBuf, '\n\n', null);
        }
        if (child.childNodes && child.childNodes.length) {
          walkNodes(child, childStyle);
        }
        if (isBlockTag) {
          textBuf += '\n\n';
          if (typeof pushPngStyledText === 'function') pushPngStyledText(runsBuf, '\n\n', null);
        }
      }
    };

    walkNodes(postBody, { color: '', bold: false, italic: false, parentComputed: baseBodyHex });
    flushText();

    if (extraHiddenImages > 0) {
      blocks.push({ type: 'text', text: '+ ещё ' + extraHiddenImages + ' медиафайл(ов)' });
    }

    if (!blocks.length) {
      var fallback = cleanPngCollectedText(postBody.innerText || postBody.textContent || '');
      blocks.push({ type: 'text', text: fallback });
    }
    return blocks;
  }

  function loadImageElementFromUrl(src, useAnonymousCors) {
    return new Promise(function (resolve) {
      if (!src) {
        resolve(null);
        return;
      }
      var settled = false;
      var img = new Image();
      var timer = window.setTimeout(function () {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 6500);

      var finish = function (ok) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (!ok || !(img.naturalWidth || img.width)) {
          resolve(null);
          return;
        }
        resolve(img);
      };

      img.onload = function () {
        if (typeof img.decode === 'function') {
          img.decode().then(function () { finish(true); }).catch(function () { finish(true); });
        } else {
          finish(true);
        }
      };
      img.onerror = function () {
        finish(false);
      };
      if (useAnonymousCors) {
        img.crossOrigin = 'anonymous';
      }
      img.src = src;
    });
  }

  function fetchImageDataUrlViaExtension(url) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = window.setTimeout(function () {
        if (!settled) {
          settled = true;
          resolve('');
        }
      }, 4500);
      var finish = function (val) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(val || '');
      };
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
          chrome.runtime.sendMessage({ type: 'FP_FETCH_IMAGE_DATA_URL', url: url }, function (resp) {
            if (chrome.runtime.lastError || !resp || !resp.ok || !resp.dataUrl) {
              finish('');
              return;
            }
            finish(resp.dataUrl);
          });
          return;
        }
      } catch (_err) {
        // ignore outside extension
      }
      finish('');
    });
  }

  // Access to images on other sites is optional. After a click-triggered action fails to load
  // an image without it, ask the background to show the permission page (once, not per image).
  // Resolves to true when the page was shown.
  function requestExternalImageAccess(url, reason) {
    return new Promise(function (resolve) {
      try {
        if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
          resolve(false);
          return;
        }
        chrome.runtime.sendMessage({ type: 'FP_REQUEST_HOST_ACCESS', url: url, reason: reason || '' }, function (resp) {
          if (chrome.runtime.lastError || !resp || !resp.ok) {
            resolve(false);
            return;
          }
          resolve(Boolean(resp.opened));
        });
      } catch (_err) {
        resolve(false);
      }
    });
  }

  function extractUrlHostLabel(url) {
    try {
      return new URL(url, window.location.href).host || 'внешний ресурс';
    } catch (_err) {
      return 'изображение';
    }
  }

  function loadSinglePngImage(src, revokeBucket, domImg) {
    var clean = String(src || '').trim();
    if (!clean) return Promise.resolve({ img: null, failedCors: false, host: '' });

    if (/^data:image\//i.test(clean) || /^blob:/i.test(clean)) {
      return loadImageElementFromUrl(clean, false).then(function (imgEl) {
        return { img: imgEl, failedCors: !imgEl, host: '' };
      });
    }

    var snapDataUrl = domImg ? trySnapshotDomImage(domImg) : '';
    if (snapDataUrl) {
      return loadImageElementFromUrl(snapDataUrl, false).then(function (snapImg) {
        if (snapImg) return { img: snapImg, failedCors: false, host: '' };
        return loadSinglePngImage(clean, revokeBucket, null);
      });
    }

    var isSameOrigin = false;
    try {
      isSameOrigin = new URL(clean, window.location.href).origin === window.location.origin;
    } catch (_err) {
      isSameOrigin = false;
    }
    var hostLabel = extractUrlHostLabel(clean);

    var tryExtensionFirst = fetchImageDataUrlViaExtension(clean).then(function (dataUrl) {
      if (!dataUrl) return null;
      return loadImageElementFromUrl(dataUrl, false).then(function (bgImg) {
        if (bgImg) return { img: bgImg, failedCors: false, host: hostLabel };
        return null;
      });
    });

    return tryExtensionFirst.then(function (res) {
      if (res && res.img) return res;
      if (typeof window.fetch !== 'function') return null;
      return window.fetch(clean, {
        mode: 'cors',
        credentials: isSameOrigin ? 'include' : 'omit',
        cache: 'default'
      }).then(function (resp) {
        if (!resp || !resp.ok) return null;
        return resp.blob().then(function (blob) {
          if (!blob || !blob.size) return null;
          var objUrl = URL.createObjectURL(blob);
          revokeBucket.push(objUrl);
          return loadImageElementFromUrl(objUrl, false).then(function (blobImg) {
            if (blobImg) return { img: blobImg, failedCors: false, host: hostLabel };
            return null;
          });
        });
      }).catch(function () {
        return null;
      });
    }).then(function (res) {
      if (res && res.img) return res;
      return loadImageElementFromUrl(clean, true).then(function (corsImg) {
        if (corsImg) return { img: corsImg, failedCors: false, host: hostLabel };
        requestExternalImageAccess(clean, 'png');
        return { img: null, failedCors: true, host: hostLabel };
      });
    });
  }

  function loadPngImagesForBlocks(blocks) {
    var revokeBucket = [];
    var sourceBlocks = Array.isArray(blocks) ? blocks : [];
    var tasks = [];

    var enriched = sourceBlocks.map(function (blk) {
      if (!blk) return blk;
      if (blk.type === 'image' || blk.type === 'media') {
        var copyImg = Object.assign({}, blk);
        if (copyImg.src) {
          tasks.push(
            loadSinglePngImage(copyImg.src, revokeBucket, copyImg.domImg || null).then(function (res) {
              copyImg.loadedImg = res.img;
              copyImg.failedCors = res.failedCors;
              copyImg.urlHost = res.host || (copyImg.mediaUrl ? extractUrlHostLabel(copyImg.mediaUrl) : '');
            })
          );
        } else {
          copyImg.loadedImg = null;
          copyImg.failedCors = false;
          copyImg.urlHost = copyImg.mediaUrl ? extractUrlHostLabel(copyImg.mediaUrl) : '';
        }
        return copyImg;
      }
      if (blk.type === 'quote' && Array.isArray(blk.images) && blk.images.length) {
        var copyQuote = Object.assign({}, blk, {
          images: blk.images.map(function (qImg) {
            var qCopy = Object.assign({}, qImg);
            tasks.push(
              loadSinglePngImage(qCopy.src, revokeBucket, qCopy.domImg || null).then(function (res) {
                qCopy.loadedImg = res.img;
                qCopy.failedCors = res.failedCors;
                qCopy.urlHost = res.host;
              })
            );
            return qCopy;
          })
        });
        return copyQuote;
      }
      return blk;
    });

    return Promise.all(tasks).then(function () {
      return {
        blocks: enriched,
        cleanup: function () {
          for (var i = 0; i < revokeBucket.length; i++) {
            try {
              URL.revokeObjectURL(revokeBucket[i]);
            } catch (_err) {
              // ignore
            }
          }
        }
      };
    });
  }

