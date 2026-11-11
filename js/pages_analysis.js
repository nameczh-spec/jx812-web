/* 页面（1/2）：真题分析 4 页 + 命题分析 4 页。
   每页 = render(ctx) 返回 HTML，mount(root, ctx) 可选绑定事件；动作统一走 JX.on。 */
(function (JX) {
  'use strict';
  var U = JX.util, D = JX.data, S = JX.store, A = JX.analytics, V = JX.viz, C = JX.charts, B = JX.blocks;
  var P = JX.pages = JX.pages || {};
  P.defs = P.defs || {};

  /* ------------------------------------------------------------ 公共组件 */
  P.head = function (title, desc, extra) {
    return '<div class="page-head"><h1>' + U.esc(title) + '</h1><p>' + U.esc(desc) + '</p></div>' + (extra || '');
  };
  P.card = function (title, body, sub) {
    // title 由页面代码构造（可含 <span class="sub">），不含用户数据
    return '<section class="card"><div class="card-title">' + title +
      (sub ? '<span class="sub">' + U.esc(sub) + '</span>' : '') + '</div>' + body + '</section>';
  };
  P.empty = function (gate) {
    return '<div class="empty"><div class="e-icon">▧</div><h3>' + U.esc(gate.title) + '</h3><p>' +
      U.esc(gate.desc) + '</p>' + (gate.action ?
      '<button class="btn primary sm" data-act="go-page" data-pid="' + U.attr(gate.pid) + '">' + U.esc(gate.action) + '</button>' : '') + '</div>';
  };
  P.table = function (headers, rows, opts) {
    opts = opts || {};
    var h = '<div class="scroll-x"><table class="tbl"><thead><tr>' + headers.map(function (x, i) {
      return '<th' + (opts.num && opts.num.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + U.esc(x) + '</th>';
    }).join('') + '</tr></thead><tbody>';
    if (!rows.length) h += '<tr><td colspan="' + headers.length + '" class="muted small">没有数据</td></tr>';
    rows.forEach(function (r) {
      h += '<tr>' + r.map(function (cell, i) {
        if (cell && typeof cell === 'object' && cell.html !== undefined) return '<td' + (opts.num && opts.num.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + cell.html + '</td>';
        return '<td' + (opts.num && opts.num.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + U.esc(cell) + '</td>';
      }).join('') + '</tr>';
    });
    return h + '</tbody></table></div>';
  };
  P.pager = function (total, page, size, act) {
    var pages = Math.max(1, Math.ceil(total / size));
    if (pages <= 1) return '';
    return '<div class="pager"><button class="btn sm" data-act="' + act + '" data-p="' + (page - 1) + '"' +
      (page <= 0 ? ' disabled' : '') + '>上一页</button><span class="small muted">第 ' + (page + 1) + ' / ' + pages + ' 页 · 共 ' + total + ' 条</span>' +
      '<button class="btn sm" data-act="' + act + '" data-p="' + (page + 1) + '"' + (page >= pages - 1 ? ' disabled' : '') + '>下一页</button></div>';
  };
  P.list = function (qs, indices, opts) {
    opts = opts || {};
    if (!indices.length) return '<div class="note">没有符合条件的条目。</div>';
    return indices.map(function (i) { return B.item(qs[i], i, opts); }).join('');
  };
  P.register = function (pid, def) { P.defs[pid] = def; };
  P.kpiRow = function (kpis) {
    return '<div class="grid kpis">' + kpis.map(function (k) {
      return '<div class="kpi"><div class="k-label">' + U.esc(k.label) + '</div><div class="k-value">' +
        U.esc(k.value) + (k.unit ? '<small>' + U.esc(k.unit) + '</small>' : '') + '</div>' +
        '<div class="k-hint">' + U.esc(k.hint || '') + '</div></div>';
    }).join('') + '</div>';
  };
  P.chartMap = {};
  P.chartCard = function (chart, ctx) {
    var override = S.s.chartKinds[chart.id];
    var shown = Object.assign({}, chart, override ? { kind: override } : {});
    P.chartMap[chart.id] = shown;
    var kinds = C.kindsFor(chart);
    var opts = '<select data-act="chart-kind" data-id="' + U.attr(chart.id) + '" aria-label="切换画法">' +
      kinds.map(function (k) { return '<option value="' + k + '"' + (k === shown.kind ? ' selected' : '') + '>' + C.kindLabel(k) + '</option>'; }).join('') +
      '</select>';
    return '<section class="chart-card"><div class="cc-head"><div class="grow"><div class="cc-title">' + U.esc(shown.title) +
      '</div><div class="cc-sub">' + U.esc(shown.subtitle || '') + '</div></div></div>' +
      '<div class="chart-svg" data-chart-id="' + U.attr(chart.id) + '">' + C.render(shown, { unit: shown.value_unit }) + '</div>' +
      '<div class="cc-why">' + U.esc(shown.why || '') + '</div>' +
      '<div class="cc-actions">' + opts +
      '<button class="btn sm" data-act="chart-png" data-id="' + U.attr(chart.id) + '">导出 PNG</button>' +
      '<button class="btn sm" data-act="chart-svg" data-id="' + U.attr(chart.id) + '">导出 SVG</button></div></section>';
  };
  P.findChart = function (ctx, id) {
    if (P.chartMap[id]) return P.chartMap[id];
    var plan = ctx.plan || (ctx.plan = V.plan(ctx.qs, ctx.outline, ctx.hints));
    return plan.charts.filter(function (c) { return c.id === id; })[0];
  };
  P.downloadReport = function (ctx) {
    var plan = ctx.plan || (ctx.plan = V.plan(ctx.qs, ctx.outline, ctx.hints));
    var css = 'body{font-family:-apple-system,Segoe UI,PingFang SC,Microsoft YaHei,sans-serif;background:#f4f6fb;color:#18233a;padding:24px}' +
      '.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px}.card{background:#fff;border:1px solid #e2e8f2;border-radius:14px;padding:16px;margin-bottom:16px}' +
      '.kpi{display:inline-block;background:#fff;border-radius:12px;padding:12px 18px;margin:0 8px 16px 0}h1{font-size:22px}h3{margin:0 0 4px;font-size:15px}.sub{color:#8a97ad;font-size:12px}svg{width:100%}';
    var html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>鲸析可视化报表 · ' + U.esc(ctx.sub.name) + '</title><style>' + css + '</style></head><body>' +
      '<h1>鲸析可视化报表 · ' + U.esc(ctx.sub.name) + '</h1><p class="sub">生成时间：' + new Date().toLocaleString('zh-CN') +
      ' · 共 ' + ctx.qs.length + ' 条 · 图表由数据现场选型</p><div>' +
      plan.kpis.map(function (k) { return '<div class="kpi"><b>' + U.esc(k.value) + '</b> ' + U.esc(k.label) + '</div>'; }).join('') + '</div><div class="grid">' +
      plan.charts.map(function (c) {
        var shown = Object.assign({}, c, S.s.chartKinds[c.id] ? { kind: S.s.chartKinds[c.id] } : {});
        return '<div class="card"><h3>' + U.esc(shown.title) + '</h3><div class="sub">' + U.esc(shown.subtitle || '') + '</div>' +
          C.render(shown, { colors: C.palette(), unit: shown.value_unit }) + '<p class="sub">' + U.esc(shown.why || '') + '</p></div>';
      }).join('') + '</div></body></html>';
    U.download('鲸析图表-' + ctx.sub.name + '.html', html, 'text/html;charset=utf-8');
    U.toast('已导出全部 ' + plan.charts.length + ' 张图为一份 HTML 报表');
  };

  /* ------------------------------------------------------------ 1. 章节浏览 */
  /* 树的「展开」与「当前筛选」彻底分离。
     旧写法 bookOpen = sel.book===book || chaptersOpen[book]：只要选中该教材就无条件展开，
     用户点三角收起后状态被选中项覆盖 → 收不起来。现在只由 treeOpen[key] 决定。 */
  function treeKey(book, chapter) { return JSON.stringify(chapter ? [book, chapter] : [book]); }
  function defaultOpen(ctx, sel) {
    var books = Object.keys(D.treeOf(ctx.outline, ctx.qs)), m = {};
    if (sel.book) m[treeKey(sel.book)] = true;
    else if (books.length) m[treeKey(books[0])] = true;   // 首本教材默认展开，进来就有内容
    if (sel.book && sel.chapter) m[treeKey(sel.book, sel.chapter)] = true;
    return m;
  }
  function treeIsOpen(ctx, sel, key) {
    var v = S.s.treeOpen[key];
    if (v === true || v === false) return v;
    return !!defaultOpen(ctx, sel)[key];
  }
  P.treeKey = treeKey; P.treeIsOpen = treeIsOpen;

  P.register('browse', {
    title: '章节浏览',
    render: function (ctx) {
      var tree = D.treeOf(ctx.outline, ctx.qs), sel = S.s.browse || {}, size = 30;
      var caret = function (open, key, hasChild) {
        return '<span class="caret' + (hasChild ? ' toggle' : '') + '"' +
          (hasChild ? ' data-act="tree-toggle" data-key="' + U.attr(key) + '" role="button" tabindex="0" ' +
            'aria-label="' + (open ? '收起' : '展开') + '" aria-expanded="' + (open ? 'true' : 'false') + '"' : '') +
          '>' + (hasChild ? (open ? '▾' : '▸') : '·') + '</span>';
      };
      var treeHTML = '<div class="tree">' + Object.keys(tree).map(function (book) {
        var chapters = tree[book], bk = treeKey(book), bookOpen = treeIsOpen(ctx, sel, bk);
        return '<button class="tree-node' + (sel.book === book && !sel.chapter ? ' active' : '') +
          '" data-act="browse-pick" data-book="' + U.attr(book) + '">' + caret(bookOpen, bk, true) +
          '<span class="grow">' + U.esc(book) + '</span><span class="cnt">' + Object.keys(chapters).length + ' 章</span></button>' +
          '<div class="tree-children' + (bookOpen ? '' : ' collapsed') + '">' + Object.keys(chapters).map(function (ch) {
            var kps = chapters[ch], ck = treeKey(book, ch), chOpen = treeIsOpen(ctx, sel, ck);
            return '<button class="tree-node' + (sel.book === book && sel.chapter === ch && !sel.kp ? ' active' : '') +
              '" data-act="browse-pick" data-book="' + U.attr(book) + '" data-chapter="' + U.attr(ch) + '">' +
              caret(chOpen, ck, kps.length > 0) +
              '<span class="grow">' + U.esc(ch) + '</span><span class="cnt">' + kps.length + '</span></button>' +
              (chOpen && kps.length ? '<div class="tree-children">' + kps.map(function (kp) {
                return '<button class="tree-node' + (sel.kp === kp ? ' active' : '') + '" data-act="browse-pick" data-book="' + U.attr(book) +
                  '" data-chapter="' + U.attr(ch) + '" data-kp="' + U.attr(kp) + '">' + caret(false, '', false) +
                  '<span class="grow">' + U.esc(kp || '（未命名考点）') + '</span></button>';
              }).join('') + '</div>' : '');
          }).join('') + '</div>';
      }).join('') + '</div>';
      var matched = ctx.qs.map(function (q, i) { return [q, i]; }).filter(function (x) {
        var q = x[0];
        return (!sel.book || U.text(q.book) === sel.book) && (!sel.chapter || U.text(q.chapter) === sel.chapter) &&
          (!sel.kp || U.text(q.kp) === sel.kp || (q.kps || []).some(function (k) { return (k.kp || k.name) === sel.kp; }));
      });
      var page = U.clamp(Number((S.s.params.browsePage || 0)), 0, Math.ceil(matched.length / size) - 1);
      S.s.params.browsePage = page;
      var idx = matched.slice(page * size, page * size + size).map(function (x) { return x[1]; });
      var crumb = [sel.book, sel.chapter, sel.kp].filter(Boolean).join(' / ') || '全部条目';
      return P.head('章节浏览', '教材 → 章节 → 考点三级树 + 题列表 + 详情；点击题目看题干与参考答案。') +
        '<div class="browse-layout"><section class="card"><div class="card-title">科目大纲 <span class="sub">' +
        U.esc(ctx.sub.name) + '</span></div>' + treeHTML +
        '<div class="row tight" style="margin-top:10px"><button class="btn sm" data-act="browse-pick">显示全部</button></div></section>' +
        '<section><div class="row" style="margin-bottom:10px"><span class="tag blue">' + U.esc(crumb) + '</span>' +
        '<span class="small muted">命中 ' + matched.length + ' 条</span>' +
        '<button class="btn sm right" data-act="go-page" data-pid="outline">大纲管理</button></div>' +
        P.list(ctx.qs, idx) + P.pager(matched.length, page, size, 'browse-page') + '</section></div>';
    }
  });

  /* ------------------------------------------------------------ 2. 年份真题 */
  P.register('year', {
    title: '年份真题',
    render: function (ctx) {
      var years = A.yearsOf(ctx.qs), params = S.s.params || {};
      var y = params.year && years.indexOf(Number(params.year)) >= 0 ? Number(params.year) : (years[years.length - 1] || years[0]);
      var mode = params.yearMode || 'single';
      var list = ctx.qs.map(function (q, i) { return [q, i]; }).filter(function (x) { return Number(x[0].year) === y; });
      var paper = list.length ? (list[0][0].paper || '') : '', info = list.length ? (list[0][0].paper_info || '') : '';
      var h = P.head('年份真题', '按年份查看逐题或整卷；卷头信息、大题分组与题号都来自数据。') +
        '<div class="card"><div class="row tight">' + years.map(function (yy) {
          return '<button class="btn sm' + (yy === y ? ' primary' : '') + '" data-act="year-pick" data-y="' + yy + '">' + yy + '</button>';
        }).join('') + '<span class="right"></span><div class="seg">' +
        ['single', 'paper'].map(function (m) {
          return '<button data-act="year-mode" data-m="' + m + '"' + (mode === m ? ' class="active"' : '') + '>' + (m === 'single' ? '逐题' : '整卷') + '</button>';
        }).join('') + '</div></div>' +
        (years.length ? '' : '<div class="note">当前科目的条目没有可识别的 year 字段。</div>') + '</div>';
      if (paper || info) h += '<div class="note"><b>' + U.esc(paper) + '</b>' + (info ? '<div class="small">' + U.esc(info) + '</div>' : '') + '</div>';
      h += '<div class="small muted" style="margin:12px 0">' + y + ' 年共 ' + list.length + ' 题 · 累计 ' +
        U.fmt(U.sum(list.map(function (x) { return D.score(x[0]); }))) + ' 分</div>';
      if (mode === 'single') h += P.list(ctx.qs, list.map(function (x) { return x[1]; }));
      else {
        var groups = {};
        list.forEach(function (x) { var k = U.text(x[0].sec) || '其它'; (groups[k] = groups[k] || []).push(x); });
        h += Object.keys(groups).map(function (g) {
          return '<section class="card" style="margin-bottom:12px"><div class="card-title">' + U.esc(g) +
            '<span class="sub">' + groups[g].length + ' 题</span></div>' +
            groups[g].map(function (x) {
              return '<div style="margin-bottom:14px"><div class="row tight"><span class="tag">第 ' + U.esc(U.text(x[0].no)) + ' 题</span>' +
                '<span class="tag">' + U.esc(U.text(x[0].type)) + '</span>' +
                '<button class="linklike small" data-act="open-q" data-i="' + x[1] + '">查看详情</button></div>' +
                B.render(x[0].blocks, 'data/subjects/' + ctx.sub.id + '/', x[0].text) +
                (S.s.answerMode === 'show' ? '<div class="answer-body">' + B.render(x[0].ablocks, 'data/subjects/' + ctx.sub.id + '/', x[0].answer) + '</div>' : '') +
                '</div>';
            }).join('') + '</section>';
        }).join('');
      }
      return h;
    }
  });

  /* ------------------------------------------------------------ 3. 检索筛选 */
  function searchDims(ctx) {
    var prof = V.profile(ctx.qs, ctx.hints);
    return Object.keys(prof.dims).filter(function (k) {
      var d = prof.dims[k];
      return d.coverage >= 0.08 && d.unique <= 45 && ['cat', 'ordinal', 'multi', 'time'].indexOf(d.kind) >= 0;
    }).map(function (k) { return { key: k, label: prof.dims[k].label, values: Object.keys(prof.dims[k].counter).sort(function (a, b) {
      return a.localeCompare(b, 'zh', { numeric: true }); }) }; });
  }
  function applyFilters(ctx) {
    var f = S.s.filters || {}, kw = (f._kw || '').trim().toLowerCase();
    return ctx.qs.map(function (q, i) { return [q, i]; }).filter(function (x) {
      var q = x[0];
      for (var k in f) {
        if (k === '_kw' || !f[k]) continue;
        var v = q[k];
        if (Array.isArray(v)) { if (v.map(U.text).indexOf(f[k]) < 0) return false; }
        else if (U.text(v) !== f[k]) return false;
      }
      if (kw && D.fullText(q, true).toLowerCase().indexOf(kw) < 0) return false;
      return true;
    }).map(function (x) { return x[1]; });
  }
  P.applyFilters = applyFilters; P.searchDims = searchDims;
  P.register('search', {
    title: '检索筛选',
    render: function (ctx) {
      var dims = searchDims(ctx), f = S.s.filters || {}, size = 40;
      var idx = applyFilters(ctx), page = U.clamp(Number(S.s.params.searchPage || 0), 0, Math.ceil(idx.length / size) - 1);
      S.s.params.searchPage = page;
      var filters = '<div class="filter-bar"><label class="field">关键词（题干 / 答案 / 元数据）' +
        '<input type="search" id="search-kw" value="' + U.attr(f._kw || '') + '" placeholder="例如：抽样分布"></label>' +
        dims.map(function (d) {
          return '<label class="field">' + U.esc(d.label) + '<select data-act="search-filter" data-k="' + U.attr(d.key) + '">' +
            '<option value="">全部</option>' + d.values.map(function (v) {
              return '<option value="' + U.attr(v) + '"' + (f[d.key] === v ? ' selected' : '') + '>' + U.esc(U.trunc(v, 22)) + '</option>';
            }).join('') + '</select></label>';
        }).join('') + '</div><div class="row tight"><button class="btn sm" data-act="search-clear">清空条件</button>' +
        '<button class="btn sm" data-act="search-export">导出结果 CSV</button>' +
        '<span class="small muted">维度由当前数据动态生成，共 ' + dims.length + ' 个可筛选字段</span></div>';
      return P.head('检索筛选', '按任意字段组合过滤，关键词搜题干与答案；点击条目打开详情。') +
        P.card('筛选条件', filters) + '<div class="hit-count">命中 <b>' + idx.length + '</b> / ' + ctx.qs.length + ' 条</div>' +
        P.list(ctx.qs, idx.slice(page * size, page * size + size)) +
        P.pager(idx.length, page, size, 'search-page');
    },
    mount: function (root, ctx) {
      var kw = U.el('#search-kw', root); if (!kw) return;
      kw.addEventListener('input', U.debounce(function () {
        S.s.filters._kw = kw.value; S.s.params.searchPage = 0; S.save(); JX.app.rerender(false);
        var n = U.el('#search-kw'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
      }, 260));
    }
  });

  /* ------------------------------------------------------------ 4. 相似题拓展 */
  P.register('related', {
    title: '相似题拓展',
    render: function (ctx) {
      var qi = Number(S.s.params.relatedQi || 0), n = Number(S.s.params.relatedN || 12);
      if (!ctx.qs[qi]) qi = 0;
      var seed = ctx.qs[qi];
      var sims = seed ? A.localSimilar(ctx.qs, qi, n) : [];
      var h = P.head('相似题拓展', '网页版用字符 3-gram 相似度 + 同考点/章节/题型加权，在当前科目里找相近条目；全部离线计算。') +
        '<div class="note info">桌面版的「AI 生成变式题 / 联网找题 / 语音 / 截图」依赖本机环境与模型密钥，静态网页不提供；这里给出的是可溯源的本地候选。</div>' +
        '<section class="card"><div class="card-title">原题（种子） <span class="sub">点列表里的题目可换种子</span></div>' +
        (seed ? '<div class="row tight"><label class="field grow">种子条目<select data-act="related-seed">' +
          ctx.qs.map(function (q, i) {
            return '<option value="' + i + '"' + (i === qi ? ' selected' : '') + '>#' + (i + 1) + ' ' + U.esc(U.trunc(B.summary(q, 34), 34)) + '</option>';
          }).join('') + '</select></label><label class="field">候选数<select data-act="related-n">' +
          [6, 12, 20, 30].map(function (x) { return '<option value="' + x + '"' + (x === n ? ' selected' : '') + '>' + x + '</option>'; }).join('') +
          '</select></label></div><div class="note" style="margin-top:10px">' + U.esc(B.summary(seed, 220)) + '</div>' : '<div class="note">当前科目没有条目。</div>') +
        '</section>';
      h += '<div class="row" style="margin:14px 0 8px"><b>本地相似候选</b><span class="tag">' + sims.length + ' 条</span>' +
        '<button class="btn sm right" data-act="related-export">导出候选 CSV</button></div>';
      h += P.list(ctx.qs, sims.map(function (x) { return x.index; }), { extra: '' }) +
        (sims.length ? '' : '<div class="note">没有找到相似度超过阈值的条目；可以换一道种子题，或去「检索筛选」手动查。</div>');
      // 相似度分数插到列表后面作为标签（用 DOM 后处理，避免重复渲染逻辑）
      return h;
    },
    mount: function (root, ctx) {
      var qi = Number(S.s.params.relatedQi || 0), sims = A.localSimilar(ctx.qs, ctx.qs[qi] ? qi : 0, Number(S.s.params.relatedN || 12));
      U.els('.q-item', root).forEach(function (node, j) {
        if (!sims[j]) return;
        var meta = U.el('.q-meta', node); if (!meta) return;
        meta.insertAdjacentHTML('beforeend', '<span class="tag ' + (sims[j].exact ? 'good' : 'purple') + '">' +
          (sims[j].exact ? '完全重复' : '相似 ' + Math.round(sims[j].score * 100) + '%') + '</span>');
      });
    }
  });

  /* ------------------------------------------------------------ 5. 出题频率 */
  P.register('freq', {
    title: '出题频率',
    render: function (ctx) {
      var gate = A.gateFreq(ctx.qs);
      var h = P.head('出题频率', '按考点聚合：出现次数 + 累计分值 + 考查年份；帕累托 70/90 切分核心必考 / 常考轮换 / 冷门。');
      if (!gate.ok) return h + P.empty(gate);
      var wk = gate.wk, grade = A.gradeClassification(wk), top = wk.slice(0, 20);
      var chart = { id: 'freq:rank', kind: 'bar_h', title: '考频排行（按累计分值 Top 20）',
        subtitle: '共 ' + wk.length + ' 个考点', value_unit: '分',
        data: top.map(function (x) { return [x.kp + ' / ' + x.chapter, x.weight]; }), why: '点击条形可到检索页筛选该考点' };
      var rows = wk.map(function (x) {
        return [{ html: '<button class="linklike" data-act="search-kp" data-v="' + U.attr(x.kp) + '">' + U.esc(x.kp) + '</button>' },
          x.chapter, x.count, U.fmt(x.weight),
          { html: '<span class="tag ' + (grade[x.key] === '核心必考' ? 'bad' : grade[x.key] === '常考轮换' ? 'warn' : '') + '">' + U.esc(grade[x.key]) + '</span>' },
          x.years.join('、')];
      });
      return h + '<div class="grid charts" style="margin-bottom:14px">' + P.chartCard(chart, ctx) + '</div>' +
        P.card('考点明细 <span class="sub">点考点名跳到检索</span>', P.table(['考点', '章节', '次数', '累计分值', '分级', '考查年份'], rows, { num: [2, 3] }) +
          '<div class="row tight" style="margin-top:10px"><button class="btn sm" data-act="freq-export">导出考点清单 CSV</button></div>');
    }
  });

  /* ------------------------------------------------------------ 6. 命题趋势 */
  P.register('trend', {
    title: '命题趋势',
    render: function (ctx) {
      var gate = A.gateTrend(ctx.qs);
      var h = P.head('命题趋势', '年份 × 题型 出题量趋势 + 每个考点的升温 / 降温 / 平稳 / 新出现 / 消失判定。');
      if (!gate.ok) return h + P.empty(gate);
      var yt = A.yearTypeSeries(ctx.qs), yw = A.yearlyWeight(ctx.qs), td = A.typeDistribution(ctx.qs);
      var years = Object.keys(yw).map(Number).sort(function (a, b) { return a - b; });
      var rows = years.map(function (y) { return [y, '合计', yw[y][0], U.fmt(yw[y][1])]; })
        .concat(Object.keys(td).sort(function (a, b) { return td[b] - td[a]; }).map(function (t) { return ['—', t, td[t], '']; }));
      var tk = A.trendByKp(ctx.qs), statusCls = { '升温': 'bad', '新出现': 'warn', '降温': 'good', '消失': '', '平稳': 'blue' };
      var krows = tk.map(function (x) {
        return [x.kp, x.chapter, U.fmt(x.weight), x.first_year + '–' + x.last_year,
          { html: '<span class="tag ' + (statusCls[x.status] || '') + '">' + U.esc(x.status) + '</span>' }];
      });
      return h + '<section class="card" style="margin-bottom:14px"><div class="card-title">年份 × 题型 出题量</div>' +
        C.yearType(yt) + '</section>' +
        P.card('年度汇总', P.table(['年份', '题型 / 合计', '题数', '累计分值'], rows, { num: [2, 3] })) +
        P.card('考点趋势明细', P.table(['考点', '章节', '累计权重', '出现年份', '判定'], krows, { num: [2] }) +
          '<div class="row tight" style="margin-top:10px"><button class="btn sm" data-act="trend-export">导出趋势 CSV</button></div>');
    }
  });

  /* ------------------------------------------------------------ 7. 考点热力图 */
  P.register('heatmap', {
    title: '考点热力图',
    render: function (ctx) {
      var gate = A.gateHeatmap(ctx.qs, ctx.outline);
      var h = P.head('考点热力图', '章节 × 年份 出题数矩阵，颜色越深考查越密集；下方解读全部由数据算出。点击单元格到检索页筛选。');
      if (!gate.ok) return h + P.empty(gate);
      var matrix = A.heatMatrix(gate.chapters, gate.years, ctx.qs);
      var chart = { id: 'heatmap:main', kind: 'heatmap', title: '章节 × 年份 出题数',
        subtitle: gate.chapters.length + ' 行 × ' + gate.years.length + ' 列', value_unit: '题',
        data: { rows: gate.chapters, cols: gate.years, matrix: matrix }, why: '' };
      var ins = A.heatmapInsight(ctx.qs);
      return h + '<section class="card" style="margin-bottom:14px"><div class="card-title">' + U.esc(chart.title) +
        '</div><div class="heat-scroll">' + C.render(chart) + '</div></section>' +
        P.card('自动解读', ins.map(function (x) {
          return '<div class="note ' + (x.level === 'warn' ? 'warn' : x.level === 'good' ? 'info' : '') + '">• ' + U.esc(x.text) + '</div>';
        }).join(''));
    }
  });

  /* ------------------------------------------------------------ 8. 可视化报表 */
  P.register('report', {
    title: '可视化报表',
    render: function (ctx) {
      var plan = ctx.plan = V.plan(ctx.qs, ctx.outline, ctx.hints);
      var h = P.head('可视化报表', '字段覆盖率 → 现场选型，最多 9 张图；每张可换画法、单独导出。改规则只改 viz.js。') +
        P.kpiRow(plan.kpis) +
        '<div class="row" style="margin:14px 0 10px"><b>自动选出的图表</b><span class="tag">' + plan.charts.length + ' 张</span>' +
        '<button class="btn sm primary right" data-act="report-export-all">导出全部</button></div>';
      if (!plan.charts.length) h += '<div class="empty"><div class="e-icon">▧</div><h3>当前数据还没法出图</h3><p>至少要有 2 种可比较的取值，且字段覆盖率达到 55%。看看下面的维度说明。</p></div>';
      else h += '<div class="grid charts">' + plan.charts.map(function (c) { return P.chartCard(c, ctx); }).join('') + '</div>';
      if (plan.skipped.length) h += P.card('没有出图的维度 <span class="sub">写明缺什么、补了会怎样</span>',
        P.table(['维度', '原因', '怎么补'], plan.skipped.map(function (x) { return [x.label, x.reason, x.fix || '—']; })));
      return h;
    }
  });

  /* ------------------------------------------------------------ 分析页动作 */
  /* 三角只管展开/收起，不改筛选；节点文字只管筛选并顺带展开（不会强行收起） */
  JX.on('tree-toggle', function (p, el) {
    var key = el.getAttribute('data-key');
    if (!key) return;
    S.s.treeOpen[key] = !treeIsOpen(JX.app.ctx, S.s.browse || {}, key);
    S.save(); JX.app.rerender();
  });
  JX.on('browse-pick', function (p, el) {
    var book = el.getAttribute('data-book') || '', chapter = el.getAttribute('data-chapter') || '', kp = el.getAttribute('data-kp') || '';
    if (!book) S.s.treeOpen = {};                       // 「显示全部」→ 树回到默认
    else if (!kp) {
      var key = chapter ? treeKey(book, chapter) : treeKey(book);
      var next = { book: book, chapter: chapter, kp: kp };
      if (!treeIsOpen(JX.app.ctx, next, key)) S.s.treeOpen[key] = true;
    }
    S.s.browse = { book: book, chapter: chapter, kp: kp };
    S.s.params.browsePage = 0; S.save(); JX.app.rerender();
  });
  JX.on('browse-page', function (p) { S.s.params.browsePage = Number(p.p); S.save(); JX.app.rerender(); });
  JX.on('year-pick', function (p) { S.s.params.year = Number(p.y); S.save(); JX.app.rerender(); });
  JX.on('year-mode', function (p) { S.s.params.yearMode = p.m; S.save(); JX.app.rerender(); });
  JX.on('search-filter', function (p, el) { S.s.filters[p.k] = el.value; S.s.params.searchPage = 0; S.save(); JX.app.rerender(); });
  JX.on('search-clear', function () { S.s.filters = {}; S.s.params.searchPage = 0; S.save(); JX.app.rerender(); });
  JX.on('search-page', function (p) { S.s.params.searchPage = Number(p.p); S.save(); JX.app.rerender(); });
  JX.on('search-export', function () {
    var ctx = JX.app.ctx, idx = applyFilters(ctx);
    U.download('鲸析-检索结果.csv', U.toCSV(idx.map(function (i) {
      var q = ctx.qs[i], o = {};
      Object.keys(q).forEach(function (k) { if (['blocks', 'ablocks', 'kps'].indexOf(k) < 0) o[k] = q[k]; });
      o.text = D.blocksText(q.blocks, 3000) || q.text; o.answer = D.blocksText(q.ablocks, 3000) || q.answer; return o;
    })), 'text/csv;charset=utf-8');
    U.toast('已导出 ' + idx.length + ' 条');
  });
  JX.on('search-kp', function (p) { JX.app.go('search', { kp: p.v }); });
  JX.on('related-seed', function (p, el) { S.s.params.relatedQi = Number(el.value); S.save(); JX.app.rerender(); });
  JX.on('related-n', function (p, el) { S.s.params.relatedN = Number(el.value); S.save(); JX.app.rerender(); });
  JX.on('related-export', function () {
    var ctx = JX.app.ctx, qi = Number(S.s.params.relatedQi || 0), sims = A.localSimilar(ctx.qs, qi, Number(S.s.params.relatedN || 12));
    U.download('鲸析-相似题.csv', U.toCSV(sims.map(function (x) {
      var q = ctx.qs[x.index];
      return { 序号: x.index + 1, 相似度: Math.round(x.score * 100) + '%', 年份: q.year, 题型: q.type, 考点: q.kp, 题干: B.summary(q, 200) };
    })), 'text/csv;charset=utf-8');
  });
  JX.on('freq-export', function () {
    var ctx = JX.app.ctx, wk = A.weightedKp(ctx.qs), g = A.gradeClassification(wk);
    U.download('鲸析-考点清单.csv', U.toCSV(wk.map(function (x) {
      return { 考点: x.kp, 章节: x.chapter, 教材: x.book, 次数: x.count, 累计分值: x.weight, 分级: g[x.key], 年份: x.years.join('、') };
    })), 'text/csv;charset=utf-8');
  });
  JX.on('trend-export', function () {
    var ctx = JX.app.ctx;
    U.download('鲸析-命题趋势.csv', U.toCSV(A.trendByKp(ctx.qs).map(function (x) {
      return { 考点: x.kp, 章节: x.chapter, 累计权重: x.weight, 首次年份: x.first_year, 末次年份: x.last_year, 判定: x.status };
    })), 'text/csv;charset=utf-8');
  });
  JX.on('chart-kind', function (p, el) { S.s.chartKinds[p.id] = el.value; S.save(); JX.app.rerender(); });
  JX.on('chart-png', function (p) { var c = P.findChart(JX.app.ctx, p.id); if (c) C.exportPNG(Object.assign({}, c, S.s.chartKinds[c.id] ? { kind: S.s.chartKinds[c.id] } : {}), c.title); });
  JX.on('chart-svg', function (p) { var c = P.findChart(JX.app.ctx, p.id); if (c) C.exportSVG(Object.assign({}, c, S.s.chartKinds[c.id] ? { kind: S.s.chartKinds[c.id] } : {}), c.title); });
  JX.on('chart-click', function (p, el) {
    var holder = el && el.closest ? el.closest('.chart-svg') : null;
    var id = holder ? holder.getAttribute('data-chart-id') : '';
    var c = id ? P.chartMap[id] : null, f = {};
    if (id === 'freq:rank' || (c && c.dim === 'kp')) f.kp = String(p.label).split(' / ')[0];
    else if (c && c.dim && c.dim !== 'year') f[c.dim] = p.label;
    else if (/^\d{4}$/.test(p.label)) f.year = p.label;
    else f._kw = p.label;
    JX.app.go('search', f);
  });
  JX.on('heat-click', function (p) { JX.app.go('search', { chapter: p.row, year: p.col }); });
  JX.on('report-export-all', function () { P.downloadReport(JX.app.ctx); });
})(window.JX = window.JX || {});
