/* 页面（3/3）：学习板块——复习计划、练习模式与掌握度。
   全部状态存本机浏览器；题目与筛选维度运行时发现，不写死任何科目或字段。 */
(function (JX) {
  'use strict';
  var U = JX.util, D = JX.data, S = JX.store, B = JX.blocks, P = JX.pages;
  var R = JX.review, PR = JX.practice, BK = JX.backup;
  var DAY = 86400000;

  function idxOf(ctx, key) {
    var prefix = ctx.sub.id + ':';
    if (key.indexOf(prefix) !== 0) return -1;
    var i = Number(key.slice(prefix.length));
    return (isFinite(i) && i >= 0 && i < ctx.qs.length) ? i : -1;
  }
  function qHTML(ctx, q) {
    if (!q) return '<div class="note">条目已不存在，可跳过。</div>';
    return '<div class="row tight" style="margin-bottom:10px">' + B.meta(q) + '</div>' +
      B.render(q.blocks, 'data/subjects/' + ctx.sub.id + '/', q.text);
  }
  function aHTML(ctx, q) {
    if (!q) return '';
    return B.render(q.ablocks, 'data/subjects/' + ctx.sub.id + '/', q.answer) ||
      '<div class="note">这条数据没有参考答案，按自己的掌握程度自评即可。</div>';
  }
  function mdLabel(ts) {
    var d = new Date(ts);
    return (d.getUTCMonth() + 1) + '/' + d.getUTCDate();
  }
  function miniBars(items, labelOf, valueOf, hintOf) {
    var max = Math.max.apply(null, items.map(function (x) { return Number(valueOf(x)) || 0; }).concat([1]));
    return '<div class="mini-bars">' + items.map(function (x) {
      var v = Number(valueOf(x)) || 0, pct = Math.round(v / max * 100);
      return '<div class="mini-bar" title="' + U.attr(hintOf ? hintOf(x) : (labelOf(x) + '：' + v)) + '">' +
        '<div class="mb-track"><div class="mb-fill" style="height:' + U.clamp(pct, 0, 100) + '%"></div></div>' +
        '<div class="mb-label">' + U.esc(labelOf(x)) + '</div>' +
        '<div class="mb-value">' + U.esc(v) + '</div></div>';
    }).join('') + '</div>';
  }
  function levelTag(level) {
    var cls = level === '掌握' ? 'good' : (level === '巩固' ? 'warn' : 'bad');
    return '<span class="tag ' + cls + '">' + U.esc(level) + '</span>';
  }

  /* ================================================================ 复习计划 */
  P.register('review', {
    title: '复习计划',
    render: function (ctx) {
      var stt = R.stats(ctx), p = S.s.params;
      var queue = Array.isArray(p.reviewQueue) ? p.reviewQueue : [];
      var idx = U.clamp(Number(p.reviewIdx) || 0, 0, queue.length);
      var h = P.head('复习计划',
        '按遗忘曲线安排「下次复习」：收藏、错题、笔记和练习里答错的题会自动进入卡组。自评三档后自动排期，全部离线计算。');

      h += P.kpiRow([
        { label: '待复习', value: stt.due, unit: '张', hint: '今天到期' },
        { label: '卡组总量', value: stt.total, unit: '张', hint: '来自本机学习痕迹' },
        { label: '已掌握', value: stt.mastered, unit: '张', hint: '连续答对且间隔 ≥15 天' },
        { label: '累计复习', value: stt.reviewed, unit: '次', hint: '连续 ' + stt.streak + ' 天' }
      ]);

      if (!stt.total) {
        h += P.empty({
          title: '还没有可复习的条目',
          desc: '先到「章节浏览」「年份真题」收藏几道题或标记错题，也可以去「练习模式」答题；这些痕迹会自动生成复习卡。',
          action: '去章节浏览', pid: 'browse'
        });
      } else if (queue.length && idx < queue.length) {
        /* ---------------- 复习会话 ---------------- */
        var key = queue[idx], i = idxOf(ctx, key), q = i >= 0 ? ctx.qs[i] : null;
        var c = R.state().cards[key] || {};
        h += '<section class="card study-card">' +
          '<div class="card-title">第 ' + (idx + 1) + ' / ' + queue.length + ' 张' +
          '<span class="sub">上次间隔 ' + (c.interval || 0) + ' 天 · 已复习 ' + (c.reps || 0) + ' 次' +
          (c.lapses ? ' · 遗忘 ' + c.lapses + ' 次' : '') + '</span>' +
          '<span class="badge-dot"></span><span class="tiny muted">空格揭晓 · 1/2/3 自评</span></div>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' +
          Math.round(idx / queue.length * 100) + '%"></div></div>' +
          qHTML(ctx, q) +
          (p.reviewRevealed ? '<div class="answer-body">' + aHTML(ctx, q) + '</div>' :
            '<div class="note">先自己回忆，再揭晓参考答案。主观题没有标准判分，按真实掌握程度自评最有效。</div>') +
          '<div class="divider"></div>';
        if (!p.reviewRevealed) {
          h += '<div class="row tight"><button class="btn primary" data-act="review-reveal">揭晓答案 <span class="kbd">空格</span></button>' +
            '<button class="btn" data-act="review-skip">跳过</button>' +
            '<button class="btn ghost right" data-act="review-end">结束本轮</button></div>';
        } else {
          h += '<div class="card-title tiny muted">这一张掌握得怎么样？</div><div class="grade-buttons">' +
            '<button class="grade-btn g0" data-act="review-grade" data-g="0"><b>忘记</b><small>1 天后再见 · 1</small></button>' +
            '<button class="grade-btn g1" data-act="review-grade" data-g="1"><b>模糊</b><small>小幅延长 · 2</small></button>' +
            '<button class="grade-btn g2" data-act="review-grade" data-g="2"><b>记得</b><small>拉长间隔 · 3</small></button>' +
            '</div><div class="row tight" style="margin-top:10px">' +
            '<button class="btn sm" data-act="review-skip">跳过</button>' +
            '<button class="btn sm" data-act="review-drop">移出卡组</button>' +
            '<button class="btn sm ghost right" data-act="review-end">结束本轮</button></div>';
        }
        h += '</section>';
      } else if (queue.length) {
        /* ---------------- 本轮完成 ---------------- */
        h += P.card('本轮完成 🎉',
          '<div class="note info">已完成 ' + queue.length + ' 张复习卡。累计复习 ' + stt.reviewed +
          ' 次，待复习还有 ' + stt.due + ' 张。</div>' +
          '<div class="row tight"><button class="btn primary" data-act="review-start">再来一轮</button>' +
          '<button class="btn" data-act="review-end">回到总览</button></div>');
      } else {
        /* ---------------- 总览 ---------------- */
        h += P.card('开始复习 <span class="sub">到期优先，同类按条目顺序</span>',
          '<div class="row tight"><button class="btn primary" data-act="review-start"' +
          (stt.due ? '' : ' disabled') + '>开始复习（' + stt.due + ' 张）</button>' +
          '<button class="btn" data-act="review-export">导出复习卡 CSV</button>' +
          '<button class="btn danger" data-act="review-reset">清空复习进度</button></div>' +
          (stt.due ? '' : '<div class="note small">今天没有到期的卡片。下次到期：' +
            (function () { var n = stt.upcoming.slice(1).filter(function (x) { return x.count; })[0]; return n ? mdLabel(n.day) : '—'; })() + '</div>'));
      }

      /* 到期分布 + 复习日志（总览或会话中都展示，便于随时看节奏） */
      h += '<div class="grid two" style="margin-top:14px">' +
        P.card('未来 7 天到期分布', miniBars(stt.upcoming, mdLabel, function (x) { return x.count; },
          function (x) { return mdLabel(x.day) + '：' + x.count + ' 张'; }));
      var log = (R.state().log || []).slice(-8).reverse();
      h += P.card('最近复习记录 <span class="sub">' + (R.state().log || []).length + ' 条</span>',
        log.length ? P.table(['时间', '条目', '自评', '下次间隔'], log.map(function (x) {
          return [new Date(x.t).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
            U.trunc(x.key, 22), R.gradeText[x.g] || '—', x.interval + ' 天'];
        })) : '<div class="note">还没有复习记录。</div>') + '</div>';
      return h;
    }
  });

  JX.on('review-start', function () {
    var ctx = JX.app.ctx, due = R.due(ctx);
    if (!due.length) { U.toast('今天没有到期的卡片'); return; }
    S.s.params.reviewQueue = due.slice(0, 50);
    S.s.params.reviewIdx = 0; S.s.params.reviewRevealed = false;
    S.save(); JX.app.rerender(); U.toast('本轮 ' + S.s.params.reviewQueue.length + ' 张');
  });
  JX.on('review-reveal', function () {
    S.s.params.reviewRevealed = true; S.save(); JX.app.rerender();
  });
  JX.on('review-grade', function (p) {
    var pr = S.s.params, queue = pr.reviewQueue || [], key = queue[pr.reviewIdx || 0];
    if (!key) return;
    R.grade(key, p.g);
    pr.reviewIdx = (Number(pr.reviewIdx) || 0) + 1;
    pr.reviewRevealed = false;
    S.save(); JX.app.rerender();
    if (pr.reviewIdx >= queue.length) U.toast('本轮完成，可以再来一轮');
  });
  JX.on('review-skip', function () {
    var pr = S.s.params;
    pr.reviewIdx = (Number(pr.reviewIdx) || 0) + 1; pr.reviewRevealed = false;
    S.save(); JX.app.rerender();
  });
  JX.on('review-drop', function () {
    var pr = S.s.params, queue = pr.reviewQueue || [], key = queue[pr.reviewIdx || 0];
    if (key) R.drop(key);
    pr.reviewIdx = (Number(pr.reviewIdx) || 0) + 1; pr.reviewRevealed = false;
    S.save(); JX.app.rerender(); U.toast('已移出卡组');
  });
  JX.on('review-end', function () {
    S.s.params.reviewQueue = []; S.s.params.reviewIdx = 0; S.s.params.reviewRevealed = false;
    S.save(); JX.app.rerender();
  });
  JX.on('review-export', function () {
    U.download('鲸析-复习卡.csv', U.toCSV(R.exportRows(JX.app.ctx)), 'text/csv;charset=utf-8');
  });
  JX.on('review-reset', function () {
    if (!confirm('清空全部复习进度与复习记录？收藏、错题、笔记不受影响。')) return;
    R.reset(); S.s.params.reviewQueue = []; S.s.params.reviewIdx = 0;
    S.save(); JX.app.rerender(); U.toast('复习进度已清空');
  });

  /* ================================================================ 练习模式 */
  P.register('practice', {
    title: '练习模式',
    render: function (ctx) {
      var dims = PR.dimensions(ctx), p = S.s.params;
      var filters = p.practiceFilters || {}, limit = Number(p.practiceLimit) || 10;
      var cur = PR.current(ctx), stt = PR.stats(ctx);
      var dim = p.practiceDim || (dims[0] && dims[0].key) || 'chapter';
      if (!dims.some(function (d) { return d.key === dim; })) dim = (dims[0] && dims[0].key) || '';
      var poolCount = PR.filtered(ctx, filters).length;

      var h = P.head('练习模式',
        '自己限定范围逐题作答，自评「会 / 不会」；答题记录会喂给复习卡组，并按任意维度算出掌握度与正确率趋势。');
      h += P.kpiRow([
        { label: '累计作答', value: stt.total, unit: '次', hint: '只存当前浏览器' },
        { label: '正确率', value: stt.rate, unit: '%', hint: '自评「会」占比' },
        { label: '练过的题', value: stt.touched, unit: '条', hint: '题库共 ' + stt.poolSize + ' 条' },
        { label: '当前范围', value: poolCount, unit: '条', hint: '下方筛选结果' }
      ]);

      if (cur) {
        /* ---------------- 答题会话 ---------------- */
        h += '<section class="card study-card">' +
          '<div class="card-title">第 ' + (cur.idx + 1) + ' / ' + cur.total + ' 题' +
          '<span class="sub">按范围随机抽题 · 未练过的优先</span>' +
          '<span class="tiny muted">空格揭晓 · 1 不会 / 3 会</span></div>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' +
          Math.round(cur.idx / cur.total * 100) + '%"></div></div>' +
          qHTML(ctx, cur.q) +
          (cur.revealed ? '<div class="answer-body">' + aHTML(ctx, cur.q) + '</div>' :
            '<div class="note">先自己作答或口述思路，再揭晓参考答案对照。</div>') +
          '<div class="divider"></div>';
        if (!cur.revealed) {
          h += '<div class="row tight"><button class="btn primary" data-act="practice-reveal">揭晓参考答案 <span class="kbd">空格</span></button>' +
            '<button class="btn" data-act="practice-skip">跳过</button>' +
            '<button class="btn ghost right" data-act="practice-finish">结束练习</button></div>';
        } else {
          h += '<div class="grade-buttons two">' +
            '<button class="grade-btn g0" data-act="practice-answer" data-ok="0"><b>不会</b><small>加入复习卡组 · 1</small></button>' +
            '<button class="grade-btn g2" data-act="practice-answer" data-ok="1"><b>会</b><small>记录掌握 · 3</small></button></div>' +
            '<div class="row tight" style="margin-top:10px"><button class="btn sm" data-act="practice-skip">跳过</button>' +
            '<button class="btn sm ghost right" data-act="practice-finish">结束练习</button></div>';
        }
        h += '</section>';
      } else {
        /* ---------------- 筛选 / 开始 ---------------- */
        var sels = dims.map(function (d) {
          return '<label class="field">' + U.esc(d.label) +
            '<select data-act="practice-filter" data-k="' + U.attr(d.key) + '"><option value="">全部</option>' +
            d.values.map(function (v) {
              return '<option value="' + U.attr(v) + '"' + (String(filters[d.key] || '') === String(v) ? ' selected' : '') + '>' + U.esc(v) + '</option>';
            }).join('') + '</select></label>';
        }).join('');
        h += P.card('设定练习范围 <span class="sub">筛选项由当前科目数据自动发现</span>',
          '<div class="filter-bar">' + sels +
          '<label class="field">题量<select data-act="practice-limit">' +
          [5, 10, 20, 30, 50].map(function (n) {
            return '<option value="' + n + '"' + (n === limit ? ' selected' : '') + '>' + n + ' 题</option>';
          }).join('') + '</select></label></div>' +
          '<div class="row tight"><button class="btn primary" data-act="practice-start"' +
          (poolCount ? '' : ' disabled') + '>开始练习（' + poolCount + ' 条可选）</button>' +
          '<button class="btn" data-act="go-page" data-pid="review">去复习计划</button>' +
          '<button class="btn danger" data-act="practice-clear">清空练习记录</button></div>' +
          (dims.length ? '' : '<div class="note warn">当前科目没有可用于筛选的类别维度，将直接抽取全部条目。</div>'));
      }

      /* ---------------- 掌握度 + 趋势 ---------------- */
      var mastery = PR.mastery(ctx, dim);
      var trend = PR.trend(14);
      h += '<div class="grid two" style="margin-top:14px">' +
        P.card('掌握度 <span class="sub">按维度聚合自评结果</span>',
          '<div class="row tight" style="margin-bottom:10px"><label class="field">统计维度<select data-act="practice-dim">' +
          dims.map(function (d) {
            return '<option value="' + U.attr(d.key) + '"' + (d.key === dim ? ' selected' : '') + '>' + U.esc(d.label) + '</option>';
          }).join('') + '</select></label></div>' +
          (mastery.length ? P.table(['维度值', '作答', '会', '正确率', '状态'], mastery.slice(0, 20).map(function (x) {
            return [x.name, x.total, x.ok, x.rate + '%', { html: levelTag(x.level) }];
          })) : '<div class="note">还没有练习记录。开始一轮后这里会按' +
            U.esc((dims.filter(function (d) { return d.key === dim; })[0] || {}).label || '维度') + '给出掌握度。</div>'));
      h += P.card('近 14 天正确率趋势 <span class="sub">柱高 = 当天作答数</span>',
        miniBars(trend, function (x) { return mdLabel(x.day); }, function (x) { return x.total; },
          function (x) { return mdLabel(x.day) + '：' + x.total + ' 题 / 正确率 ' + x.rate + '%'; }) +
        '<div class="tiny muted" style="margin-top:8px">悬停（或长按）柱子可看当天正确率；没有作答的日子为空柱。</div>') +
        '</div>';

      var recs = (PR.state().records || []).slice(-12).reverse();
      h += P.card('最近练习记录 <span class="sub">' + (PR.state().records || []).length + ' 条</span>',
        (recs.length ? P.table(['时间', '条目', '结果', '摘要'], recs.map(function (r) {
          return [new Date(r.t).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
            U.trunc(r.key, 20), r.ok ? '会' : '不会',
            (function () { var i = idxOf(ctx, r.key); return i >= 0 ? U.trunc(B.summary(ctx.qs[i], 44), 44) : '—'; })()];
        })) : '<div class="note">还没有练习记录。</div>') +
        '<div class="row tight" style="margin-top:10px"><button class="btn sm" data-act="practice-export">导出练习记录 CSV</button>' +
        '<button class="btn sm" data-act="go-page" data-pid="review">查看复习卡组</button></div>');
      return h;
    }
  });

  JX.on('practice-filter', function (p, node) {
    var f = S.s.params.practiceFilters || (S.s.params.practiceFilters = {});
    f[p.k] = node ? node.value : '';
    S.save(); JX.app.rerender();
  });
  JX.on('practice-limit', function (p, node) { S.s.params.practiceLimit = Number(node ? node.value : 10); S.save(); JX.app.rerender(); });
  JX.on('practice-dim', function (p, node) { S.s.params.practiceDim = node ? node.value : ''; S.save(); JX.app.rerender(); });
  JX.on('practice-start', function () {
    var ctx = JX.app.ctx, p = S.s.params;
    var n = PR.start(ctx, p.practiceFilters || {}, p.practiceLimit || 10);
    if (!n) { U.toast('当前范围没有题目'); return; }
    JX.app.rerender(); U.toast('开始练习，共 ' + n + ' 题');
  });
  JX.on('practice-reveal', function () { PR.reveal(); JX.app.rerender(); });
  JX.on('practice-answer', function (p) {
    var ctx = JX.app.ctx, cur = PR.current(ctx);
    if (!cur) return;
    PR.answer(cur.key, p.ok === '1' || p.ok === 1 || p.ok === true);
    JX.app.rerender();
    if (!PR.current(ctx)) U.toast('本轮完成，看看下面的掌握度');
  });
  JX.on('practice-skip', function () { PR.skip(); JX.app.rerender(); });
  JX.on('practice-finish', function () { PR.finish(); JX.app.rerender(); U.toast('已结束本轮练习'); });
  JX.on('practice-export', function () {
    U.download('鲸析-练习记录.csv', U.toCSV(PR.exportRows(JX.app.ctx)), 'text/csv;charset=utf-8');
  });
  JX.on('practice-clear', function () {
    if (!confirm('清空全部练习记录？复习卡组中来自「答错」的卡片会保留。')) return;
    PR.reset(); JX.app.rerender(); U.toast('练习记录已清空');
  });

  /* ================================================================ 数据保险动作 */
  JX.on('backup-download', function () { BK.download(); U.toast('备份已下载，请妥善保存'); });
  JX.on('backup-pick', function () { var el = document.getElementById('backup-file'); if (el) el.click(); });
  JX.on('backup-import', function (p, node) {
    var file = node && node.files && node.files[0];
    if (!file) return;
    var mode = (document.getElementById('backup-mode') || {}).value || 'merge';
    BK.importFile(file, mode).then(function (obj) {
      U.toast('已恢复备份（' + (obj.exportedAt || '').slice(0, 10) + '）');
      JX.app.rerender();
    }).catch(function (e) { U.toast('恢复失败：' + e.message); });
    node.value = '';
  });
  JX.on('backup-persist', function () {
    BK.persist().then(function (ok) {
      U.toast(ok ? '已获得持久化存储授权' : '浏览器未授予持久化，请定期导出备份');
      JX.app.rerender();
    });
  });
  JX.on('backup-mirror', function () {
    BK.mirror().then(function () { U.toast('已写入 IndexedDB 镜像'); JX.app.rerender(); });
  });
})(window.JX = window.JX || {});
