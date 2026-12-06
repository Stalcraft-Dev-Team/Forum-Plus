// @ts-nocheck
// Математика раскладки PNG-карточки: ряды галереи без пустых полей и баланс колонок (`planJustifiedRows`, `partitionIntoColumns`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Splits images (aspect = width / height, in reading order) into consecutive rows of at most `maxPerRow`
// images. Every row is scaled to one common height so that its images fill `rowW` exactly, without gaps
// or letterboxing. The split is chosen by dynamic programming: each row should come out close to
// `targetH` (the cost is the squared log of the height ratio), rows that cannot fill the width pay extra.
// `hardMaxH[i]` limits the height an image may be drawn at (so small images are not blown up).
// Returns [{ h, cells: [{ index, x, w }] }]; a row that was capped by `maxH`/`hardMaxH` is left-aligned.
function planJustifiedRows(aspects, rowW, gap, targetH, maxH, maxPerRow, hardMaxH) {
  var n = Array.isArray(aspects) ? aspects.length : 0;
  if (!n) return [];
  var a = aspects.map(function (v) {
    var x = Number(v);
    return Number.isFinite(x) && x > 0 ? Math.max(0.2, Math.min(6, x)) : 1.6;
  });
  var perRow = Math.max(1, Math.floor(maxPerRow) || 1);

  var rowInfo = function (from, to) {
    var sum = 0;
    var cap = maxH;
    for (var i = from; i < to; i++) {
      sum += a[i];
      if (hardMaxH && Number(hardMaxH[i]) > 0) cap = Math.min(cap, Number(hardMaxH[i]));
    }
    var gaps = gap * (to - from - 1);
    var hRaw = (rowW - gaps) / sum;
    var h = Math.max(24, Math.min(hRaw, cap));
    var used = sum * h + gaps;
    var unused = Math.max(0, 1 - used / rowW);
    return { sum: sum, hRaw: hRaw, h: h, unused: unused };
  };

  var best = [0];
  var take = [0];
  for (var j = 1; j <= n; j++) {
    best[j] = Infinity;
    for (var k = 1; k <= perRow && j - k >= 0; k++) {
      var info = rowInfo(j - k, j);
      var r = Math.log(info.h / targetH);
      var cost = best[j - k] + r * r + 2 * info.unused * info.unused + 0.03;
      if (cost < best[j]) {
        best[j] = cost;
        take[j] = k;
      }
    }
  }

  var cuts = [];
  for (var e = n; e > 0; e -= take[e]) cuts.unshift([e - take[e], e]);

  return cuts.map(function (cut) {
    var info = rowInfo(cut[0], cut[1]);
    var h = Math.round(info.h);
    var cells = [];
    var x = 0;
    for (var i = cut[0]; i < cut[1]; i++) {
      var w = Math.round(a[i] * h);
      cells.push({ index: i, x: x, w: w });
      x += w + gap;
    }
    // A row that fills the width ends exactly at its right edge (rounding is absorbed by the last image).
    if (info.unused < 0.005 && cells.length) {
      var last = cells[cells.length - 1];
      last.w = Math.max(1, Math.round(rowW) - last.x);
    }
    return { h: h, cells: cells };
  });
}

// Splits items (consecutive, in reading order) into at most `cols` columns so that the tallest column
// is as short as possible; among equal splits the one with the more even columns wins.
// heights[i] — height of item i, gaps[i] — space below it (not counted after the last item of a column).
// Returns { groups: [[from, to), ...], maxH }. Fewer groups than `cols` come back when there are fewer items.
function partitionIntoColumns(heights, gaps, cols) {
  var n = Array.isArray(heights) ? heights.length : 0;
  var prefix = [0];
  for (var i = 0; i < n; i++) prefix.push(prefix[i] + (Number(heights[i]) || 0) + (Number(gaps && gaps[i]) || 0));
  var segment = function (from, to) {
    return prefix[to] - prefix[from] - (Number(gaps && gaps[to - 1]) || 0);
  };
  if (!n) return { groups: [], maxH: 0 };
  var k = Math.max(1, Math.min(Math.floor(cols) || 1, n));
  if (k === 1) return { groups: [[0, n]], maxH: segment(0, n) };

  var EPS = 0.5;
  // best[c][j]: the best split of the first j items into c columns as [maxHeight, sumOfSquares].
  var best = [];
  var cut = [];
  for (var c = 0; c <= k; c++) {
    best.push([]);
    cut.push([]);
    for (var jj = 0; jj <= n; jj++) {
      best[c].push(null);
      cut[c].push(0);
    }
  }
  best[0][0] = [0, 0];
  for (var cc = 1; cc <= k; cc++) {
    for (var j = cc; j <= n; j++) {
      var bestHere = null;
      var bestCut = cc - 1;
      for (var t = cc - 1; t < j; t++) {
        var prev = best[cc - 1][t];
        if (!prev) continue;
        var seg = segment(t, j);
        var cand = [Math.max(prev[0], seg), prev[1] + seg * seg];
        if (!bestHere || cand[0] < bestHere[0] - EPS || (Math.abs(cand[0] - bestHere[0]) <= EPS && cand[1] < bestHere[1])) {
          bestHere = cand;
          bestCut = t;
        }
      }
      best[cc][j] = bestHere;
      cut[cc][j] = bestCut;
    }
  }

  var groups = [];
  var end = n;
  for (var col = k; col >= 1; col--) {
    var start = cut[col][end];
    groups.unshift([start, end]);
    end = start;
  }
  return { groups: groups, maxH: best[k][n][0] };
}
