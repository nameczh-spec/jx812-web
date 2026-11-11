/* 图表规划器：把「任意科目的数据」翻译成一组它撑得起的图。
   与桌面版 core/viz.py 同规则：覆盖率门槛 → 维度选型 → 最多 9 张 + skipped 说明。 */
(function (JX) {
  'use strict';
  var U = JX.util, D = JX.data, V = JX.viz = {};
  var MAX_CHARTS = 9, MIN_COVERAGE = 0.55, MAX_UNIQUE = 60, TOP_N = 12, SINGLE_SHARE = 0.92;
  var PRIO = { year: 0, type: 1, difficulty: 2, method: 3, form: 4, topic: 5, tag: 5, tags: 5,
    chapter: 6, book: 7, kp: 8, sec: 9, category: 9, paper: 10, score: 11, page: 12 };

  function isBlank(v) { return U.blank(v); }
  function text(v) { return U.text(v); }
  function num(v, d) { return U.num(v, d); }
  function countBy(qs, dim, value, multi) {
    var cnt = {};
    qs.forEach(function (q) {
      var v = q[dim]; if (isBlank(v)) return;
      var vals = multi ? (Array.isArray(v) ? v : [v]).map(text).filter(Boolean) : [text(v)];
      var w = value === 'score' ? (num(q.score, 1) || 1) : 1;
      vals.forEach(function (x) { cnt[x] = (cnt[x] || 0) + w; });
    });
    return cnt;
  }
  function orderedItems(d, counter, value) {
    counter = counter || d.counter;   // 与 Python 的 `counter or d["counter"]` 一致
    var items = Object.keys(counter || {}).map(function (k) { return [k, counter[k]]; });
    if (d.kind === 'ordinal' && d.values) {
      var pos = {}; d.values.forEach(function (v, i) { pos[v] = i; });
      items.sort(function (a, b) { return (pos[a[0]] === undefined ? 999 : pos[a[0]]) - (pos[b[0]] === undefined ? 999 : pos[b[0]]) || b[1] - a[1]; });
    } else items.sort(function (a, b) { return b[1] - a[1] || U.cmp(a[0], b[0]); });
    return items.map(function (x) { return [String(x[0]), Number(x[1])]; });
  }
  function usable(d, min) { return !!d && d.coverage >= (min === undefined ? MIN_COVERAGE : min) && d.unique >= 2; }
  function dimPrio(k, d) { return PRIO[k] !== undefined ? PRIO[k] : (d && d.unique <= 2 ? 8 : 5); }
  function label(k, labels, def) { return labels[k] || D.COMMON_LABELS[k] || def || k; }

  /* ------------------------------------------------------------ 量数据 */
  V.profile = function (questions, hints) {
    hints = hints || {};
    var labels = hints.field_labels || {}, exclude = {};
    (hints.exclude || []).forEach(function (x) { exclude[x] = 1; });
    var qs = (questions || []).filter(function (q) { return q && typeof q === 'object'; });
    var out = { total: qs.length, dims: {}, years: [], has_score: false };
    if (!qs.length) return out;
    var keys = {};
    qs.forEach(function (q) { Object.keys(q).forEach(function (k) { keys[k] = 1; }); });
    var cand = [];
    Object.keys(keys).sort().forEach(function (k) {
      if (D.IGNORE.indexOf(k) >= 0 || exclude[k] || k.charAt(0) === '_') return;
      if (D.FIELD_SPEC[k]) { cand.push([k, label(k, labels, D.FIELD_SPEC[k][0]), D.FIELD_SPEC[k][1]]); return; }
      var v = null;
      for (var i = 0; i < qs.length; i++) if (!isBlank(qs[i][k])) { v = qs[i][k]; break; }
      if (Array.isArray(v)) cand.push([k, label(k, labels), 'multi']);
      else if (typeof v === 'string' && v.length <= 30) cand.push([k, label(k, labels), 'cat']);
    });
    cand.forEach(function (c) {
      var k = c[0], kind = c[2];
      var records = qs.map(function (q) { return q[k]; }).filter(function (v) { return !isBlank(v); });
      if (!records.length) return;
      var coverage = records.length / qs.length;
      if (kind === 'num') {
        var nums = records.map(function (v) { return parseFloat(v); }).filter(function (n) { return isFinite(n); });
        if (!nums.length) return;
        var cntN = {}; nums.forEach(function (n) { cntN[n] = (cntN[n] || 0) + 1; });
        out.dims[k] = { label: c[1], kind: kind, coverage: coverage, counter: cntN,
          unique: Object.keys(cntN).length, values: Object.keys(cntN).map(Number).sort(function (a, b) { return a - b; }) };
        if (k === 'score') out.has_score = coverage >= 0.35;
        return;
      }
      var cnt = {};
      if (kind === 'multi') {
        records.forEach(function (v) {
          (Array.isArray(v) ? v : [v]).forEach(function (one) { var t = text(one); if (t) cnt[t] = (cnt[t] || 0) + 1; });
        });
      } else records.forEach(function (v) { var t = text(v); cnt[t] = (cnt[t] || 0) + 1; });
      if (Object.keys(cnt).length > MAX_UNIQUE) return;
      out.dims[k] = { label: c[1], kind: kind, coverage: coverage, counter: cnt,
        unique: Object.keys(cnt).length, values: Object.keys(cnt) };
    });
    Object.keys(out.dims).forEach(function (k) {
      var d = out.dims[k], order = D.ORDERS[k];
      if (order && (d.kind === 'ordinal' || d.kind === 'cat')) {
        var known = order.filter(function (v) { return d.counter[v] !== undefined; });
        var rest = Object.keys(d.counter).filter(function (v) { return order.indexOf(v) < 0; });
        d.values = known.concat(rest);
      }
    });
    var yd = out.dims.year;
    if (yd) out.years = Object.keys(yd.counter).filter(function (v) { return /^\d+$/.test(v); })
      .map(Number).sort(function (a, b) { return a - b; });
    return out;
  };

  function valueName(prof) { return prof.has_score ? ['score', '分'] : ['count', '题']; }
  function sameAsYear(qs, dim, d) {
    var pairs = {};
    qs.forEach(function (q) {
      var v = q[dim], y = text(q.year);
      if (isBlank(v) || !/^\d+$/.test(y)) return;
      var vals = d.kind === 'multi' ? (Array.isArray(v) ? v : [v]).map(text) : [text(v)];
      pairs[y] = pairs[y] || {};
      vals.forEach(function (x) { if (x) pairs[y][x] = 1; });
    });
    var ys = Object.keys(pairs);
    if (ys.length < 3) return false;
    for (var i = 0; i < ys.length; i++) if (Object.keys(pairs[ys[i]]).length !== 1) return false;
    var uniq = {}; ys.forEach(function (y) { uniq[Object.keys(pairs[y])[0]] = 1; });
    return Object.keys(uniq).length === ys.length;
  }
  function pickStackDim(dims, skip, declared) {
    var best = null;
    Object.keys(dims).forEach(function (k) {
      var d = dims[k];
      if (skip[k] || declared[k] || (d.kind !== 'cat' && d.kind !== 'ordinal')) return;
      if (!usable(d, 0.6) || d.unique < 2 || d.unique > 6) return;
      var score = [dimPrio(k, d), -d.unique];
      if (!best || score[0] < best[0][0] || (score[0] === best[0][0] && score[1] < best[0][1])) best = [score, k];
    });
    return best ? best[1] : null;
  }
  function histogram(values, bins) {
    bins = bins || 6;
    var lo = Math.min.apply(null, values), hi = Math.max.apply(null, values);
    if (hi <= lo) return [[U.fmt(lo), values.length]];
    var step = niceStep((hi - lo) / bins), start = lo - (lo % step), buckets = {};
    values.forEach(function (v) { var i = Math.floor((v - start) / step); buckets[i] = (buckets[i] || 0) + 1; });
    return Object.keys(buckets).map(Number).sort(function (a, b) { return a - b; }).map(function (i) {
      var a = start + i * step, b = a + step;
      return [U.fmt(a) + '–' + U.fmt(b), buckets[i]];
    });
  }
  function niceStep(x) {
    if (x <= 0) return 1;
    var mag = Math.pow(10, Math.floor(Math.log10(x))), ms = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < ms.length; i++) if (x <= ms[i] * mag) return ms[i] * mag;
    return 10 * mag;
  }
  function buildDeclared(spec, qs, dims, prof) {
    var field = spec.field || spec.dim;
    if (!field || !dims[field]) return null;
    var d = dims[field], kind = spec.kind || (d.unique <= 8 ? 'donut' : 'bar_h');
    var val = spec.value || valueName(prof)[0], unit = val === 'score' ? '分' : '题';
    var c = { id: 'declared:' + field, kind: kind, dim: field, title: spec.title || (d.label + '分布'),
      subtitle: spec.subtitle || '', value_unit: unit, why: '数据规范的 viz.json 指定' };
    var cnt = countBy(qs, field, val, d.kind === 'multi');
    if ((kind === 'line' || kind === 'bar_v') && d.kind === 'time') {
      var ys = Object.keys(d.counter).filter(function (v) { return /^\d+$/.test(v); }).map(Number).sort(function (a, b) { return a - b; });
      c.data = ys.map(function (y) { return [String(y), cnt[String(y)] || 0]; });
    } else if (kind === 'heatmap') {
      var other = spec.against; if (!other || !dims[other]) return null;
      var rows = d.values.slice(0, 12), cols = dims[other].values.slice(0, 12);
      c.data = { rows: rows, cols: cols, matrix: rows.map(function (r) {
        return cols.map(function (col) { return qs.filter(function (q) { return text(q[field]) === r && text(q[other]) === col; }).length; });
      }) };
    } else {
      var items = orderedItems(d, cnt, val);
      c.data = spec.top ? items.slice(0, Number(spec.top)) : items;
    }
    return c;
  }

  /* ------------------------------------------------------------ 选型 */
  V.plan = function (questions, outline, hints, maxCharts) {
    hints = hints || {}; maxCharts = maxCharts || MAX_CHARTS;
    var prof = V.profile(questions, hints);
    var qs = (questions || []).filter(function (q) { return q && typeof q === 'object'; });
    if (!qs.length) return { kpis: [], charts: [], skipped: [], profile: prof };
    var charts = [], skipped = [];
    var declDims = hints.exclude ? V.profile(questions, Object.assign({}, hints, { exclude: [] })).dims : prof.dims;
    var dims = prof.dims, vn = valueName(prof), valKey = vn[0], valUnit = vn[1], years = prof.years;
    var declared = {};

    (hints.charts || []).forEach(function (spec, i) {
      if (!spec || typeof spec !== 'object') return;
      var c = buildDeclared(spec, qs, declDims, prof);
      if (c) { c.priority = -100 + i; declared[c.dim] = 1; charts.push(c); }
    });

    var yd = dims.year;
    if (yd && usable(yd, 0.40) && years.length >= 3) {
      var yc = {};
      if (valKey === 'count') qs.forEach(function (q) { var y = text(q.year); yc[y] = (yc[y] || 0) + 1; });
      else qs.forEach(function (q) { var y = text(q.year); if (/^\d+$/.test(y)) yc[y] = (yc[y] || 0) + (num(q.score, 1) || 1); });
      charts.push({ id: 'year:trend', kind: 'bar_v', dim: 'year',
        title: valKey === 'score' ? '历年分值' : '历年题量',
        subtitle: years[0] + '–' + years[years.length - 1] + ' 年 · 共 ' + years.length + ' 年有数据',
        data: years.map(function (y) { return [String(y), yc[String(y)] || 0]; }),
        why: '年份是连续变量，用柱/线看涨落比看占比直观', priority: 0, value_unit: valUnit });
      declared.year = 1;
      var stackDim = pickStackDim(dims, { year: 1 }, declared);
      if (stackDim) {
        var sd = dims[stackDim], cats = orderedItems(sd).slice(0, 6).map(function (x) { return x[0]; });
        var series = cats.map(function (cat) {
          return { name: cat, values: years.map(function (y) {
            return qs.filter(function (q) { return text(q.year) === String(y) && text(q[stackDim]) === cat; })
              .reduce(function (a, q) { return a + (valKey === 'count' ? 1 : (num(q.score, 1) || 1)); }, 0);
          }) };
        });
        charts.push({ id: 'year:' + stackDim + ':stacked', kind: 'stacked', dim: stackDim,
          title: '年份 × ' + sd.label, subtitle: sd.label + ' 按年拆开，看结构怎么变',
          data: { xs: years.map(String), series: series },
          why: sd.label + ' 只有 ' + sd.unique + ' 类，堆叠柱能同时读出总量和结构变化',
          priority: 1, value_unit: valUnit });
      }
    }

    var catDims = Object.keys(dims).filter(function (k) {
      return k !== 'year' && ['cat', 'ordinal', 'multi'].indexOf(dims[k].kind) >= 0 && usable(dims[k]);
    }).sort(function (a, b) { return dimPrio(a, dims[a]) - dimPrio(b, dims[b]) || dims[a].unique - dims[b].unique; });
    catDims.forEach(function (k) {
      if (declared[k]) return;
      var d = dims[k], items = orderedItems(d, countBy(qs, k, valKey, d.kind === 'multi'), valKey);
      var n = items.length, total = U.sum(items.map(function (x) { return x[1]; })) || 1;
      if (items.length && items[0][1] / total >= SINGLE_SHARE) {
        skipped.push({ label: d.label, reason: Math.round(items[0][1] / total * 100) + '% 的条目都是「' + items[0][0] + '」',
          fix: '取值更多样时这张图才有意义' }); return;
      }
      if (yd && years.length && sameAsYear(qs, k, d)) {
        skipped.push({ label: d.label, reason: '每个年份只有一个取值，与「年份」重复', fix: '看上面的历年图即可' }); return;
      }
      var prio = 10 + dimPrio(k, d);
      if (n === 2) charts.push({ id: 'dim:' + k + ':bar', kind: 'bar_h', dim: k, title: d.label + '对比',
        subtitle: '两类 · 覆盖 ' + Math.round(d.coverage * 100) + '%', data: items, priority: prio,
        value_unit: valUnit, why: '只有两类，条形对比比饼图干净' });
      else if (n <= 8) charts.push({ id: 'dim:' + k + ':donut', kind: 'donut', dim: k, title: d.label + '构成',
        subtitle: n + ' 类 · 覆盖 ' + Math.round(d.coverage * 100) + '%', data: items, priority: prio,
        value_unit: valUnit, why: '只有 ' + n + ' 个类别，占比图一眼能看出主次' });
      else {
        var top = items.slice(0, TOP_N);
        charts.push({ id: 'dim:' + k + ':bar', kind: 'bar_h', dim: k, title: d.label + '排行',
          subtitle: n > top.length ? 'Top ' + top.length + ' / 共 ' + n + ' 类' : '共 ' + n + ' 类',
          data: top, priority: prio + 1, value_unit: valUnit,
          why: '类别有 ' + n + ' 个，排序条形比饼图好读' });
      }
    });

    var cd = dims.chapter;
    if (cd && yd && usable(cd, 0.5) && usable(yd, 0.4) && cd.unique >= 2 && cd.unique <= 12 && years.length >= 2 && years.length <= 14) {
      var rows = cd.values.slice(0, 12), cols = years.map(String);
      var matrix = rows.map(function (r) { return cols.map(function (c) {
        return qs.filter(function (q) { return text(q.chapter) === r && text(q.year) === c; }).length;
      }); });
      charts.push({ id: 'chapter:year:heatmap', kind: 'heatmap', dim: 'chapter',
        title: cd.label + ' × 年份 密度', subtitle: rows.length + ' 行 × ' + cols.length + ' 列',
        data: { rows: rows, cols: cols, matrix: matrix }, priority: 40, value_unit: '题',
        why: '两个维度都小，热力图能同时看出「哪章热」和「哪年热」' });
    }
    if (prof.has_score) {
      var vals = qs.map(function (q) { return num(q.score, 0); }).filter(function (v) { return v > 0; });
      if (vals.length >= 8 && U.uniq(vals).length > 2) charts.push({ id: 'score:hist', kind: 'hist', dim: 'score',
        title: '分值分布', subtitle: '共 ' + vals.length + ' 题有分值', data: histogram(vals),
        priority: 50, value_unit: '题', why: '分值档位不多，分箱后能看出「以多少分为主」' });
    }
    ['year', 'type', 'difficulty', 'method', 'form', 'kp', 'chapter'].forEach(function (k) {
      if (declared[k]) return;
      var d = dims[k];
      if (!d) skipped.push({ label: D.FIELD_SPEC[k][0], reason: '数据里没有这个字段', fix: '在条目里补 `' + k + '` 字段' });
      else if (!usable(d)) skipped.push({ label: d.label, reason: '只有 ' + Math.round(d.coverage * 100) + '% 的条目填了（需要 55% 以上）',
        fix: '补齐 `' + k + '` 后会自动出现' + d.label + '图' });
      else if (d.unique < 2) skipped.push({ label: d.label, reason: '全部条目取同一个值（' + d.values[0] + '）', fix: '至少要有 2 种取值才能比较' });
    });
    charts.sort(function (a, b) { return (a.priority === undefined ? 99 : a.priority) - (b.priority === undefined ? 99 : b.priority) ||
      U.cmp(a.title, b.title); });
    return { kpis: V.kpis(questions, outline, prof), charts: charts.slice(0, maxCharts), skipped: skipped, profile: prof };
  };

  V.kpis = function (questions, outline, prof) {
    var qs = (questions || []).filter(function (q) { return q && typeof q === 'object'; });
    if (!qs.length) return [];
    prof = prof || V.profile(qs);
    var dims = prof.dims, out = [{ label: '内容条目', value: String(qs.length), unit: '条', hint: '当前科目全部条目' }];
    var years = prof.years, yd = dims.year;
    if (yd && yd.coverage >= 0.3) {
      if (years.length >= 2) out.push({ label: '时间跨度', value: years[0] + '–' + years[years.length - 1], unit: years.length + ' 年', hint: '有数据的年份区间' });
      else if (years.length === 1) out.push({ label: '年份', value: String(years[0]), unit: '', hint: '单一年份' });
    }
    var kp = dims.kp, ch = dims.chapter;
    if (kp && usable(kp, 0.3)) out.push({ label: '考点数量', value: String(kp.unique), unit: '个', hint: '去重后的知识点数量' });
    if (ch && usable(ch, 0.3)) out.push({ label: '章节数量', value: String(ch.unique), unit: '个', hint: '去重后的章节数量' });
    if (!(kp && usable(kp, 0.3)) && !(ch && usable(ch, 0.3))) {
      var cands = Object.keys(dims).filter(function (k) {
        return ['cat', 'ordinal', 'multi'].indexOf(dims[k].kind) >= 0 && dims[k].unique >= 3 && usable(dims[k], 0.5);
      }).sort(function (a, b) { return dimPrio(a, dims[a]) - dimPrio(b, dims[b]) || dims[b].unique - dims[a].unique; });
      if (cands.length) { var d = dims[cands[0]]; out.push({ label: d.label + '数量', value: String(d.unique), unit: '个', hint: '去重后的取值个数' }); }
    }
    if (prof.has_score) {
      var vals = qs.map(function (q) { return num(q.score, 0); }).filter(function (v) { return v > 0; });
      if (vals.length) out.push({ label: '合计分值', value: U.fmt(U.sum(vals)), unit: '分', hint: '有分值条目的总分' });
    } else if (outline) {
      var n = 0; ((outline.books || []).forEach(function (b) { (b.chapters || []).forEach(function (c) { n += (c.kps || []).length; }); }));
      if (n) out.push({ label: '大纲考点', value: String(n), unit: '个', hint: '大纲里定义的考点总数' });
    }
    return out.slice(0, 5);
  };
  V.histogram = histogram;
})(window.JX = window.JX || {});
