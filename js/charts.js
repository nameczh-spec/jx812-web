/* 纯 SVG 自绘图表：不引 CDN、不依赖 Canvas 库，手机上可缩放、可导出 PNG/SVG。 */
(function (JX) {
  'use strict';
  var U = JX.util, C = JX.charts = {};

  C.palette = function () {
    var cs = getComputedStyle(document.body), v = function (n, d) { return (cs.getPropertyValue(n) || '').trim() || d; };
    return { text: v('--text', '#18233a'), text2: v('--text-2', '#52617c'), text3: v('--text-3', '#8a97ad'),
      line: v('--line', '#e2e8f2'), surface: v('--surface', '#fff'), surface2: v('--surface-2', '#f8faff'),
      brand: v('--brand', '#2f6fed'),
      seq: [v('--c0', '#2f6fed'), v('--c1', '#27b39a'), v('--c2', '#f2a33c'), v('--c3', '#8b6cf0'),
        v('--c4', '#e2688d'), v('--c5', '#4aa3e8'), v('--c6', '#78bc4e'), v('--c7', '#d8854a')] };
  };
  function col(p, i) { return p.seq[i % p.seq.length]; }
  function esc(s) { return U.esc(s); }
  function t(x, y, s, p, size, anchor, weight) {
    return '<text x="' + x + '" y="' + y + '" fill="' + p[weight ? 'text' : 'text2'] + '" font-size="' + (size || 11) + '"' +
      ' text-anchor="' + (anchor || 'start') + '"' + (weight ? ' font-weight="600"' : '') + '>' + esc(s) + '</text>';
  }
  function wrap(svg, w, h) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="100%" ' +
      'preserveAspectRatio="xMidYMid meet" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,PingFang SC,Microsoft YaHei,sans-serif">' + svg + '</svg>';
  }
  function short(s, n) { return U.trunc(s, n || 14); }
  function maxOf(items) { return Math.max.apply(null, [1].concat(items.map(function (x) { return Number(x[1]) || 0; }))); }

  function donut(items, p) {
    var w = 360, h = 230, cx = 180, cy = 92, r = 62, sw = 24;
    var total = U.sum(items.map(function (x) { return x[1]; })) || 1, s = '';
    var circumference = 2 * Math.PI * r, offset = 0;
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + p.surface2 + '" stroke-width="' + sw + '"/>';
    items.forEach(function (it, i) {
      var len = circumference * it[1] / total;
      s += '<circle class="chart-bar-hit" data-act="chart-click" data-label="' + esc(it[0]) + '" cx="' + cx + '" cy="' + cy + '" r="' + r +
        '" fill="none" stroke="' + col(p, i) + '" stroke-width="' + sw + '" stroke-dasharray="' + len + ' ' + (circumference - len) +
        '" stroke-dashoffset="' + (-offset) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"><title>' + esc(it[0]) + '：' + U.fmt(it[1]) + '</title></circle>';
      offset += len;
    });
    s += t(cx, cy + 4, String(items.length), p, 22, 'middle', true);
    s += t(cx, cy + 21, '类', p, 10, 'middle');
    var lx = 12, ly = 178, perRow = 2;
    items.slice(0, 8).forEach(function (it, i) {
      var x = lx + (i % perRow) * 174, y = ly + Math.floor(i / perRow) * 15;
      s += '<rect x="' + x + '" y="' + (y - 8) + '" width="9" height="9" rx="2" fill="' + col(p, i) + '"/>';
      s += t(x + 14, y, short(it[0], 12) + '  ' + U.fmt(it[1]), p, 10.5);
    });
    return wrap(s, w, h);
  }

  function barH(items, p, opts) {
    var w = 360, left = 116, right = 12, rowH = 26, top = 12;
    var h = Math.max(90, top + items.length * rowH + 12), mx = maxOf(items), s = '';
    s += '<line x1="' + left + '" y1="' + (top - 4) + '" x2="' + left + '" y2="' + (h - 8) + '" stroke="' + p.line + '"/>';
    items.forEach(function (it, i) {
      var y = top + i * rowH, len = (w - left - right - 44) * (Number(it[1]) || 0) / mx;
      s += t(left - 7, y + 13, short(it[0], 9), p, 10.5, 'end');
      s += '<g class="chart-bar-hit" data-act="chart-click" data-label="' + esc(it[0]) + '">' +
        '<rect x="' + left + '" y="' + (y + 3) + '" width="' + Math.max(2, len) + '" height="15" rx="4" fill="' + col(p, i) + '">' +
        '<title>' + esc(it[0]) + '：' + U.fmt(it[1]) + '</title></rect>' +
        t(left + Math.max(2, len) + 5, y + 15, U.fmt(it[1]), p, 10.5) + '</g>';
    });
    if (opts && opts.unit) s += t(w - 4, 10, '单位：' + opts.unit, p, 9.5, 'end');
    return wrap(s, w, h);
  }

  function barV(items, p, opts) {
    var w = 360, h = 210, left = 34, bottom = 34, top = 14, mx = maxOf(items);
    var plotW = w - left - 10, plotH = h - bottom - top, bw = Math.min(28, plotW / items.length * 0.66), step = plotW / items.length, s = '';
    [0, 0.5, 1].forEach(function (f) {
      var y = top + plotH * (1 - f);
      s += '<line x1="' + left + '" y1="' + y + '" x2="' + (w - 8) + '" y2="' + y + '" stroke="' + p.line + '"/>';
      s += t(left - 5, y + 3, U.fmt(mx * f), p, 9.5, 'end');
    });
    items.forEach(function (it, i) {
      var bh = plotH * (Number(it[1]) || 0) / mx, x = left + i * step + (step - bw) / 2, y = top + plotH - bh;
      s += '<g class="chart-bar-hit" data-act="chart-click" data-label="' + esc(it[0]) + '">' +
        '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + Math.max(1, bh) + '" rx="3" fill="' + col(p, i % 1 === 0 ? 0 : 0) + '">' +
        '<title>' + esc(it[0]) + '：' + U.fmt(it[1]) + '</title></rect></g>';
      if (items.length <= 14 || i % 2 === 0) s += t(x + bw / 2, h - bottom + 15, short(it[0], 6), p, 9.5, 'middle');
    });
    if (opts && opts.unit) s += t(w - 6, 10, '单位：' + opts.unit, p, 9.5, 'end');
    return wrap(s, w, h);
  }

  function lineChart(items, p) {
    var w = 360, h = 210, left = 34, bottom = 30, top = 14, mx = maxOf(items);
    var plotW = w - left - 12, plotH = h - bottom - top, s = '';
    [0, 0.5, 1].forEach(function (f) {
      var y = top + plotH * (1 - f);
      s += '<line x1="' + left + '" y1="' + y + '" x2="' + (w - 8) + '" y2="' + y + '" stroke="' + p.line + '"/>';
      s += t(left - 5, y + 3, U.fmt(mx * f), p, 9.5, 'end');
    });
    var pts = items.map(function (it, i) {
      return [left + (items.length === 1 ? plotW / 2 : i * plotW / (items.length - 1)), top + plotH - plotH * (it[1] || 0) / mx];
    });
    s += '<polyline fill="none" stroke="' + p.brand + '" stroke-width="2.5" stroke-linejoin="round" points="' +
      pts.map(function (x) { return x[0] + ',' + x[1]; }).join(' ') + '"/>';
    pts.forEach(function (pt, i) {
      s += '<circle class="chart-bar-hit" data-act="chart-click" data-label="' + esc(items[i][0]) + '" cx="' + pt[0] + '" cy="' + pt[1] + '" r="3.2" fill="' + p.brand + '">' +
        '<title>' + esc(items[i][0]) + '：' + U.fmt(items[i][1]) + '</title></circle>';
      if (items.length <= 14 || i % 2 === 0) s += t(pt[0], h - bottom + 15, short(items[i][0], 6), p, 9.5, 'middle');
    });
    return wrap(s, w, h);
  }

  function stacked(data, p) {
    var xs = data.xs || [], series = data.series || [], w = 360, h = 224, left = 34, bottom = 34, top = 14;
    var plotW = w - left - 12, plotH = h - bottom - top, s = '';
    var totals = xs.map(function (_, j) { return U.sum(series.map(function (se) { return (se.values || [])[j] || 0; })); });
    var mx = Math.max.apply(null, [1].concat(totals)), bw = Math.min(30, plotW / (xs.length || 1) * 0.66), step = plotW / (xs.length || 1);
    [0, 0.5, 1].forEach(function (f) {
      var y = top + plotH * (1 - f);
      s += '<line x1="' + left + '" y1="' + y + '" x2="' + (w - 8) + '" y2="' + y + '" stroke="' + p.line + '"/>';
      s += t(left - 5, y + 3, U.fmt(mx * f), p, 9.5, 'end');
    });
    xs.forEach(function (x, j) {
      var acc = 0, bx = left + j * step + (step - bw) / 2;
      series.forEach(function (se, k) {
        var v = (se.values || [])[j] || 0, bh = plotH * v / mx;
        if (bh > 0) s += '<g class="chart-bar-hit" data-act="chart-click" data-label="' + esc(se.name) + '"><rect x="' + bx +
          '" y="' + (top + plotH - acc - bh) + '" width="' + bw + '" height="' + bh + '" fill="' + col(p, k) + '">' +
          '<title>' + esc(x + ' / ' + se.name) + '：' + U.fmt(v) + '</title></rect></g>';
        acc += bh;
      });
      s += t(bx + bw / 2, h - bottom + 15, short(x, 6), p, 9.5, 'middle');
    });
    series.slice(0, 6).forEach(function (se, k) {
      var lx = 12 + (k % 3) * 116, ly = h - 8 - Math.floor(k / 3) * 0;
      s += '<rect x="' + lx + '" y="' + (h - 12) + '" width="8" height="8" rx="2" fill="' + col(p, k) + '"/>';
      s += t(lx + 12, h - 4, short(se.name, 9), p, 9.5);
    });
    return wrap(s, w, h);
  }

  function heatmap(data, p) {
    var rows = data.rows || [], cols = data.cols || [], m = data.matrix || [];
    var w = 360, left = 108, top = 24, cellW = Math.min(34, (w - left - 8) / (cols.length || 1)), cellH = 22;
    var h = top + rows.length * cellH + 26, s = '';
    var max = 1; m.forEach(function (r) { r.forEach(function (v) { max = Math.max(max, v); }); });
    cols.forEach(function (c, j) { s += t(left + j * cellW + cellW / 2, top - 7, short(c, 5), p, 9, 'middle'); });
    rows.forEach(function (r, i) {
      s += t(left - 6, top + i * cellH + 15, short(r, 9), p, 9.5, 'end');
      (m[i] || []).forEach(function (v, j) {
        var a = v ? (0.18 + 0.72 * v / max) : 0;
        var fill = v ? 'rgba(47,111,237,' + a.toFixed(2) + ')' : p.surface2;
        var fg = v / max > 0.55 ? '#fff' : p.text2;
        s += '<g class="heat-cell" data-act="heat-click" data-row="' + esc(r) + '" data-col="' + esc(cols[j]) + '">' +
          '<rect x="' + (left + j * cellW + 1) + '" y="' + (top + i * cellH + 1) + '" width="' + (cellW - 2) + '" height="' + (cellH - 2) +
          '" rx="3" fill="' + fill + '"/>' +
          (v ? '<text x="' + (left + j * cellW + cellW / 2) + '" y="' + (top + i * cellH + 15) + '" fill="' + fg +
            '" font-size="10" text-anchor="middle">' + v + '</text>' : '') +
          '<title>' + esc(r + ' / ' + cols[j]) + '：' + v + '</title></g>';
      });
    });
    return wrap(s, w, h);
  }

  C.render = function (chart, opts) {
    opts = opts || {}; var p = opts.colors || C.palette(), items = chart.data, kind = chart.kind;
    if (kind === 'stacked' || kind === 'heatmap') {
      if (kind === 'stacked' && items && items.xs) return stacked(items, p);
      if (kind === 'heatmap' && items && items.rows) return heatmap(items, p);
      kind = 'bar_h';
    }
    if (!Array.isArray(items)) return wrap(t(10, 30, '暂无可绘制的数据', p, 12), 360, 60);
    if (kind === 'donut') return donut(items, p);
    if (kind === 'line') return lineChart(items, p);
    if (kind === 'hist') return barV(items, p, opts);
    if (kind === 'bar_v') return barV(items, p, opts);
    return barH(items, p, opts);
  };

  /* 年份 × 题型多序列折线（命题趋势页） */
  C.yearType = function (data, p) {
    p = p || C.palette();
    var years = data.years || [], series = (data.series || []).slice(0, 6);
    var w = 360, h = 232, left = 34, bottom = 30, top = 14, plotW = w - left - 12, plotH = h - bottom - top;
    var mx = 1; series.forEach(function (se) { (se.data || []).forEach(function (v) { mx = Math.max(mx, v); }); });
    var s = '';
    [0, 0.5, 1].forEach(function (f) {
      var y = top + plotH * (1 - f);
      s += '<line x1="' + left + '" y1="' + y + '" x2="' + (w - 8) + '" y2="' + y + '" stroke="' + p.line + '"/>';
      s += t(left - 5, y + 3, U.fmt(mx * f), p, 9.5, 'end');
    });
    var X = function (i) { return left + (years.length === 1 ? plotW / 2 : i * plotW / (years.length - 1)); };
    series.forEach(function (se, k) {
      var pts = years.map(function (_, i) { return [X(i), top + plotH - plotH * ((se.data || [])[i] || 0) / mx]; });
      s += '<polyline fill="none" stroke="' + col(p, k) + '" stroke-width="2.2" stroke-linejoin="round" points="' +
        pts.map(function (x) { return x[0] + ',' + x[1]; }).join(' ') + '"><title>' + esc(se.name) + '</title></polyline>';
      pts.forEach(function (pt) { s += '<circle cx="' + pt[0] + '" cy="' + pt[1] + '" r="2.4" fill="' + col(p, k) + '"/>'; });
    });
    years.forEach(function (y, i) { if (years.length <= 14 || i % 2 === 0) s += t(X(i), h - bottom + 15, String(y), p, 9.5, 'middle'); });
    series.forEach(function (se, k) {
      var lx = 12 + (k % 3) * 116;
      s += '<rect x="' + lx + '" y="' + (h - 12) + '" width="8" height="8" rx="2" fill="' + col(p, k) + '"/>';
      s += t(lx + 12, h - 4, short(se.name, 8), p, 9.5);
    });
    return wrap(s, w, h);
  };

  C.kindsFor = function (chart) {
    if (chart.kind === 'stacked' || chart.kind === 'heatmap') return [chart.kind];
    return ['bar_h', 'bar_v', 'donut', 'line', 'hist'];
  };
  C.kindLabel = function (k) {
    return { bar_h: '横向条形', bar_v: '纵向柱', donut: '环形', line: '折线', hist: '分布柱', stacked: '堆叠柱', heatmap: '热力图' }[k] || k;
  };

  C.svgOf = function (chart) {
    var svg = C.render(chart, { colors: C.palette(), unit: chart.value_unit });
    var style = getComputedStyle(document.body);
    return svg.replace('<svg ', '<svg style="background:' + (style.getPropertyValue('--surface') || '#fff').trim() + '" ');
  };
  C.exportSVG = function (chart, filename) { U.download((filename || '鲸析图表') + '.svg', C.svgOf(chart), 'image/svg+xml;charset=utf-8'); };
  C.exportPNG = function (chart, filename) {
    var svg = C.svgOf(chart), blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    var url = URL.createObjectURL(blob), img = new Image();
    img.onload = function () {
      var scale = 2, canvas = document.createElement('canvas');
      canvas.width = 360 * scale; canvas.height = Math.max(60, img.height / img.width * 360) * scale;
      var ctx = canvas.getContext('2d'); ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, 360, canvas.height / scale);
      canvas.toBlob(function (b) { if (b) U.download((filename || '鲸析图表') + '.png', b); else JX.util.toast('导出失败'); }, 'image/png');
      URL.revokeObjectURL(url);
    };
    img.onerror = function () { URL.revokeObjectURL(url); JX.util.toast('图片导出失败，请改用 SVG'); };
    img.src = url;
  };
})(window.JX = window.JX || {});
