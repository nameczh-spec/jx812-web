/* 统计逻辑：与桌面版 core/analytics.py 等价，输入题目数组、输出纯数据。 */
(function (JX) {
  'use strict';
  var U = JX.util, D = JX.data, A = JX.analytics = {};

  function yearsOf(qs) {
    return U.uniq(qs.filter(function (q) { return /^\d+$/.test(String(q.year || '')); })
      .map(function (q) { return Number(q.year); })).sort(function (a, b) { return a - b; });
  }
  A.yearsOf = yearsOf;
  A.yearCoverage = function (qs) {
    return qs.length ? qs.filter(function (q) { return /^\d+$/.test(String(q.year || '')); }).length / qs.length : 0;
  };

  A.weightedKp = function (qs) {
    var agg = {};
    qs.forEach(function (q) {
      var w = D.score(q), y = q.year;
      D.kps(q).forEach(function (t) {
        if (!t[2]) return;
        var key = t.join('\u0000');
        var a = agg[key] = agg[key] || { book: t[0], chapter: t[1], kp: t[2], count: 0, weight: 0, yset: {} };
        a.count++; a.weight += w; if (!U.blank(y)) a.yset[String(y)] = 1;
      });
    });
    return Object.keys(agg).map(function (k) {
      var a = agg[k];
      return { key: k, book: a.book, chapter: a.chapter, kp: a.kp, count: a.count,
        weight: Math.round(a.weight * 10) / 10,
        years: Object.keys(a.yset).map(Number).sort(function (x, y) { return x - y; }) };
    }).sort(function (x, y) { return y.weight - x.weight || y.count - x.count || U.cmp(x.kp, y.kp); });
  };
  A.gradeClassification = function (wk) {
    var total = U.sum(wk.map(function (x) { return x.weight; })) || 1, cum = 0, out = {};
    wk.forEach(function (x) {
      cum += x.weight; var r = cum / total;
      out[x.key] = r <= 0.70 ? '核心必考' : (r <= 0.90 ? '常考轮换' : '冷门');
    });
    return out;
  };
  A.difficultyLabel = function (q) {
    var d = q.difficulty;
    if (U.blank(d)) return '未标注';
    if (D.DIFFICULTY_LEVELS.indexOf(d) >= 0) return d;
    var n = parseInt(d, 10); if (!isFinite(n)) return '未标注';
    return n <= 2 ? '低' : (n <= 3 ? '中' : '高');
  };
  A.methodLabel = function (q) { return !U.blank(q.method) ? q.method : (q.type === '计算' ? '计算' : '记忆'); };
  A.formLabel = function (q) { return U.blank(q.form) ? '未标注' : q.form; };
  A.distribution = function (qs, fn) {
    var c = {}; qs.forEach(function (q) { var k = fn(q); c[k] = (c[k] || 0) + 1; }); return c;
  };
  A.typeDistribution = function (qs) { return A.distribution(qs, function (q) { return U.blank(q.type) ? '未标注' : U.text(q.type); }); };
  A.difficultyDistribution = function (qs) { return A.distribution(qs, A.difficultyLabel); };
  A.methodDistribution = function (qs) {
    var inferred = qs.filter(function (q) { return U.blank(q.method); }).length;
    return { counter: A.distribution(qs, A.methodLabel), inferred: inferred };
  };
  A.formDistribution = function (qs) { return A.distribution(qs, A.formLabel); };
  A.yearlyWeight = function (qs) {
    var out = {};
    qs.forEach(function (q) {
      if (!/^\d+$/.test(String(q.year || ''))) return;
      var y = Number(q.year), a = out[y] = out[y] || [0, 0];
      a[0]++; a[1] += D.score(q);
    });
    Object.keys(out).forEach(function (k) { out[k][1] = Math.round(out[k][1] * 10) / 10; });
    return out;
  };

  A.trendByKp = function (qs) {
    var per = {}, ys = yearsOf(qs);
    if (!ys.length) return [];
    var mid = ys[Math.floor(ys.length / 2)];
    qs.forEach(function (q) {
      if (!/^\d+$/.test(String(q.year || ''))) return;
      var y = Number(q.year), w = D.score(q);
      D.kps(q).forEach(function (t) {
        if (!t[2]) return;
        var key = t.join('\u0000'), a = per[key] = per[key] || { book: t[0], chapter: t[1], kp: t[2], series: {} };
        a.series[y] = (a.series[y] || 0) + w;
      });
    });
    return Object.keys(per).map(function (key) {
      var x = per[key], years = Object.keys(x.series).map(Number);
      var early = 0, late = 0, total = 0;
      years.forEach(function (y) { total += x.series[y]; if (y <= mid) early += x.series[y]; else late += x.series[y]; });
      var first = Math.min.apply(null, years), last = Math.max.apply(null, years), status;
      if (late > early * 1.3 && late > 0) status = '升温';
      else if (early > late * 1.3 && early > 0) status = '降温';
      else status = '平稳';
      if (last >= ys[ys.length - 1] && first >= ys[Math.max(0, ys.length - 2)]) status = '新出现';
      else if (last < mid) status = '消失';
      var series = {}; years.forEach(function (y) { series[y] = Math.round(x.series[y] * 10) / 10; });
      return { key: key, book: x.book, chapter: x.chapter, kp: x.kp, series: series,
        status: status, first_year: first, last_year: last, weight: Math.round(total * 10) / 10 };
    }).sort(function (a, b) { return b.last_year - a.last_year || U.cmp(a.kp, b.kp); });
  };

  /* 趋势页：年份 × 题型 折线数据 */
  A.yearTypeSeries = function (qs) {
    var ys = yearsOf(qs), cells = {}, types = A.typeDistribution(qs);
    qs.forEach(function (q) {
      if (!/^\d+$/.test(String(q.year || ''))) return;
      var key = Number(q.year) + '\u0000' + (U.blank(q.type) ? '未标注' : U.text(q.type));
      cells[key] = (cells[key] || 0) + 1;
    });
    var names = Object.keys(types).sort(function (a, b) { return types[b] - types[a]; });
    return { years: ys, series: names.map(function (tp) {
      return { name: tp, data: ys.map(function (y) { return cells[y + '\u0000' + tp] || 0; }) };
    }) };
  };

  A.heatMatrix = function (chapters, years, qs) {
    var matrix = [];
    chapters.forEach(function (ch) {
      matrix.push(years.map(function (y) {
        return qs.filter(function (q) { return U.text(q.chapter) === ch && String(q.year) === String(y); }).length;
      }));
    });
    return matrix;
  };

  A.heatmapInsight = function (qs) {
    var dated = qs.filter(function (q) { return /^\d+$/.test(String(q.year || '')); });
    if (!dated.length) return [{ text: '当前科目没有可用于统计的真题数据。', level: 'warn' }];
    var years = yearsOf(dated), span = years[years.length - 1] - years[0] + 1, out = [];
    var totalScore = U.sum(dated.map(D.score));
    out.push({ level: 'info', text: '考查跨度 ' + years[0] + '–' + years[years.length - 1] + ' 年（' + span +
      ' 年中有 ' + years.length + ' 年命题），共 ' + dated.length + ' 题、累计 ' + U.fmt(totalScore) + ' 分。' });
    var yw = A.yearlyWeight(dated), topY = Object.keys(yw).map(Number).sort(function (a, b) {
      return yw[b][0] - yw[a][0] || yw[b][1] - yw[a][1]; })[0];
    if (topY) out.push({ level: 'info', text: '命题最集中的年份是 ' + topY + ' 年：' + yw[topY][0] +
      ' 题，为各年最多（当年累计 ' + U.fmt(yw[topY][1]) + ' 分）。' });
    var wk = A.weightedKp(dated).filter(function (x) { return x.kp; });
    if (!wk.length) return out;
    var totW = U.sum(wk.map(function (x) { return x.weight; })) || 1, top3 = wk.slice(0, 3);
    var share = U.sum(top3.map(function (x) { return x.weight; })) / totW * 100;
    out.push({ level: share >= 30 ? 'good' : 'info', text: '分值最高的 3 个考点是 ' +
      top3.map(function (x) { return x.kp + '（' + U.fmt(x.weight) + ' 分）'; }).join('、') +
      '，合计占 ' + Math.round(share) + '%，是复习优先级最高的一档。' });
    var steady = wk.slice().sort(function (a, b) { return b.years.length - a.years.length || b.weight - a.weight; })[0];
    if (steady && steady.years.length >= 2) out.push({ level: 'info', text: '最稳定的考点是「' + steady.kp +
      '」：' + years.length + ' 年中有 ' + steady.years.length + ' 年考到（' +
      Math.round(steady.years.length / Math.max(years.length, 1) * 100) + '%），属反复考查型。' });
    var k = Math.max(1, Math.floor(years.length / 3)), recent = years.slice(-k), earlier = years.slice(0, -k);
    var risers = [];
    A.trendByKp(dated).forEach(function (x) {
      var late = 0, early = 0;
      Object.keys(x.series).forEach(function (y) {
        var n = Number(y); if (recent.indexOf(n) >= 0) late += x.series[y]; else if (earlier.indexOf(n) >= 0) early += x.series[y];
      });
      if (late > 0 && (early === 0 || late >= early * 1.5)) risers.push([late - early, x.kp, late, early]);
    });
    if (risers.length) {
      risers.sort(function (a, b) { return b[0] - a[0]; });
      var r = risers[0];
      out.push({ level: 'warn', text: '近年升温最快的是「' + r[1] + '」：最近 ' + k + ' 年得 ' + U.fmt(r[2]) +
        ' 分，此前累计 ' + U.fmt(r[3]) + ' 分，需重点关注。' });
    }
    var missing = []; for (var y = years[0]; y <= years[years.length - 1]; y++) if (years.indexOf(y) < 0) missing.push(y);
    if (missing.length) out.push({ level: 'warn', text: missing.slice(0, 6).join('、') + (missing.length > 6 ? '…' : '') +
      ' 年没有收录真题（共 ' + missing.length + ' 年空档），这些年份的数据请勿当作「没考」解读。' });
    var once = wk.filter(function (x) { return x.years.length === 1; }).length;
    if (wk.length >= 5) out.push({ level: 'info', text: wk.length + ' 个考点中 ' + once + ' 个（' +
      Math.round(once / wk.length * 100) + '%）只出现过 1 次，属于长尾，优先保证头部考点。' });
    return out;
  };

  /* ------------------------------------------------------------ 分析页门控 */
  A.gateFreq = function (qs) {
    var wk = A.weightedKp(qs);
    if (wk.length) return { ok: true, wk: wk };
    var bound = qs.filter(function (q) { return !U.blank(q.kp) || (q.kps || []).length; }).length;
    return { ok: false, wk: [], title: '出题频率需要「考点绑定」',
      desc: '当前 ' + qs.length + ' 条数据里 ' + bound + ' 条带 kp / kps，无法按考点聚合。补齐后这张图会自动出现；也可以在「科目大纲管理」把条目挂到大纲考点上。',
      action: '去「可视化报表」看其它维度', pid: 'report' };
  };
  A.gateTrend = function (qs) {
    var yw = A.yearlyWeight(qs), years = Object.keys(yw).map(Number).sort(function (a, b) { return a - b; });
    var typed = qs.filter(function (q) { return !U.blank(q.type); }).length;
    var dated = qs.filter(function (q) { return /^\d+$/.test(String(q.year || '')); }).length;
    var cov = qs.length ? dated / qs.length : 0, need = Math.max(2, Math.floor(qs.length * 0.5));
    var ok = years.length >= 2 && cov >= 0.3 && typed >= need;
    if (ok) return { ok: true };
    if (!qs.length) return { ok: false, title: '当前科目还没有条目', desc: '没有可统计的数据，导入条目后这里会自动出图。', action: '去「资料数据导入」', pid: 'importdata' };
    if (years.length < 2) return { ok: false, title: '趋势需要至少 2 个年份',
      desc: '当前只有 ' + years.length + ' 个年份。请确认条目的 year 是 4 位数字（例如 2019），而不是「2019年」或「2019.1」；只想看结构可以先用可视化报表。', action: '去「可视化报表」', pid: 'report' };
    if (cov < 0.3) return { ok: false, title: '年份字段覆盖太少',
      desc: '趋势图按年份铺开，但 ' + qs.length + ' 条数据里只有 ' + dated + ' 条（' + Math.round(cov * 100) + '%）填了可识别的 year，画出来会是一条贴着底部的线。补齐年份后这张图会自动出现。', action: '去「可视化报表」', pid: 'report' };
    return { ok: false, title: '题型字段覆盖太少',
      desc: '趋势图要按题型分线，但 ' + qs.length + ' 条数据里只有 ' + typed + ' 条填了 type（题型），其余会全部落进「未标注」。补齐 type 后这张图会自动出现。', action: '去「可视化报表」', pid: 'report' };
  };
  A.gateHeatmap = function (qs, outline) {
    var chapters = D.chaptersOf(outline, qs);
    var years = U.uniq(qs.filter(function (q) { return !U.blank(q.year); }).map(function (q) { return String(q.year); })).sort();
    var dated = qs.filter(function (q) { return /^\d+$/.test(String(q.year || '')); }).length;
    var cov = qs.length ? dated / qs.length : 0;
    var ok = !!chapters.length && years.length >= 2 && cov >= 0.3;
    if (ok) return { ok: true, chapters: chapters, years: years };
    var r = { ok: false, action: '去「可视化报表」', pid: 'report' };
    if (!chapters.length) { r.title = '热力矩阵需要章节'; r.desc = '当前数据既没有大纲章节，条目里也没有 chapter 字段（' + qs.length + ' 条）。补齐章节信息后这张图会自动出现。'; }
    else if (!years.length) { r.title = '热力矩阵需要年份'; r.desc = '当前 ' + qs.length + ' 条数据都没有可识别的 year（4 位数字）。补上年份后才能看跨年密度。'; }
    else if (years.length < 2) { r.title = '只有一个年份，看不出跨年分布'; r.desc = '当前只有 ' + years.length + ' 个年份：' + years.slice(0, 6).join('、') + '。单年的数据用「可视化报表」里的章节排行更直观。'; }
    else { r.title = '年份字段覆盖太少'; r.desc = '热力矩阵按年份铺开，但 ' + qs.length + ' 条数据里只有 ' + dated + ' 条（' + Math.round(cov * 100) + '%）填了可识别的 year，矩阵会大面积为空。'; }
    return r;
  };

  /* ------------------------------------------------------------ 本地相似（字符 3-gram Jaccard，离线） */
  var STRIP = /[\s\u3000，。、；：！？,.;:!?"'“”‘’（）()【】\[\]《》〈〉<>—\-·…~～_①②③④⑤⑥⑦⑧⑨⑩]/g;
  function norm(s) { return String(s || '').replace(STRIP, '').toLowerCase(); }
  function grams(s, n) {
    s = norm(s); var set = {};
    for (var i = 0; i + n <= s.length; i++) set[s.slice(i, i + n)] = 1;
    return Object.keys(set);
  }
  function jaccard(a, b) {
    var sa = {}, sb = {}; a.forEach(function (x) { sa[x] = 1; }); b.forEach(function (x) { sb[x] = 1; });
    var inter = 0; Object.keys(sa).forEach(function (k) { if (sb[k]) inter++; });
    var uni = Object.keys(sa).length + Object.keys(sb).length - inter;
    return uni ? inter / uni : 0;
  }
  A.localSimilar = function (qs, index, n) {
    var seed = qs[index]; if (!seed) return [];
    var g = grams(D.fullText(seed, false), 3), out = [];
    qs.forEach(function (q, i) {
      if (i === index) return;
      var jac = jaccard(g, grams(D.fullText(q, false), 3));
      var bonus = (seed.kp && q.kp === seed.kp ? 0.16 : 0) + (seed.chapter && q.chapter === seed.chapter ? 0.07 : 0) +
        (seed.type && q.type === seed.type ? 0.04 : 0);
      var score = Math.min(0.999, jac + bonus);
      if (score > 0.02) out.push({ index: i, score: score, exact: norm(D.fullText(seed, false)) === norm(D.fullText(q, false)) });
    });
    return out.sort(function (a, b) { return b.score - a.score; }).slice(0, n || 12);
  };

  /* ------------------------------------------------------------ 大纲章节统计 / 学习报告 */
  A.chapterStats = function (qs, outline) {
    var chapters = D.chaptersOf(outline, qs), wk = A.weightedKp(qs), grade = A.gradeClassification(wk);
    return chapters.map(function (ch) {
      var rows = qs.filter(function (q) { return U.text(q.chapter) === ch; });
      var types = {}; rows.forEach(function (q) { var t = U.text(q.type) || '未标注'; types[t] = (types[t] || 0) + 1; });
      var hard = { '低': 1, '中': 2, '高': 3 }, diffs = rows.map(function (q) { return hard[A.difficultyLabel(q)] || 0; }).filter(Boolean);
      var core = wk.filter(function (x) { return x.chapter === ch && grade[x.key] === '核心必考'; }).length;
      var rep = rows.slice().sort(function (a, b) { return D.score(b) - D.score(a); })[0];
      return { chapter: ch, count: rows.length, types: types, difficulty: diffs.length ? U.fmt(U.sum(diffs) / diffs.length) : '—',
        core: core, sample: rep ? U.trunc(D.blocksText(rep.blocks, 200) || U.text(rep.text), 60) : '' };
    });
  };
  A.learningReport = function (subjectName) {
    var S = JX.store.s, sid = S.subject, qs = (D.current ? D.current.effective : []) || [];
    var fav = Object.keys(S.favorites).filter(function (k) { return k.indexOf(sid + ':') === 0; });
    var wrong = Object.keys(S.wrongs).filter(function (k) { return k.indexOf(sid + ':') === 0; });
    var notes = Object.keys(S.notes).filter(function (k) { return k.indexOf(sid + ':') === 0; });
    var edits = S.editList(sid);
    var lines = ['# 学习报告 · ' + subjectName, '', '生成时间：' + new Date().toLocaleString('zh-CN'),
      '', '> 本报告由浏览器本地数据按规则生成，不联网、不上传，也不含题目正文。', '',
      '## 数据概览', '', '- 当前科目条目：' + qs.length + ' 条',
      '- 有数据的年份：' + yearsOf(qs).join('、'),
      '- 考点数量：' + A.weightedKp(qs).length + ' 个', '',
      '## 本机学习痕迹', '',
      '- 收藏：' + fav.length + ' 题', '- 错题：' + wrong.length + ' 题',
      '- 笔记：' + notes.length + ' 条', '- 本地修改：' + edits.length + ' 条', ''];
    if (wrong.length) {
      lines.push('## 错题涉及的考点（优先复习）', '');
      var kpc = {};
      wrong.forEach(function (k) {
        var q = qs[Number(k.slice(sid.length + 1))]; if (!q) return;
        D.kps(q).forEach(function (t) { if (t[2]) kpc[t[2]] = (kpc[t[2]] || 0) + 1; });
      });
      Object.keys(kpc).sort(function (a, b) { return kpc[b] - kpc[a]; }).slice(0, 12)
        .forEach(function (k) { lines.push('- ' + k + '：' + kpc[k] + ' 题'); });
      lines.push('');
    }
    var wk = A.weightedKp(qs), grade = A.gradeClassification(wk), core = wk.filter(function (x) { return grade[x.key] === '核心必考'; });
    if (core.length) {
      lines.push('## 按分值排序的头部考点', '');
      core.slice(0, 10).forEach(function (x, i) { lines.push((i + 1) + '. ' + x.kp + ' — ' + U.fmt(x.weight) + ' 分 / ' + x.count + ' 次'); });
      lines.push('');
    }
    lines.push('## 说明', '', '在线 AI 问答、联网找题、语音与截图属于桌面版本机能力，网页版不提供。',
      '收藏、错题、笔记与修改只保存在当前浏览器，换设备不会同步。', '');
    return lines.join('\n');
  };
})(window.JX = window.JX || {});
