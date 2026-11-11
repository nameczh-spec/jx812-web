/* 练习模式与掌握度：把「看题」变成「答题」，记录只存本机浏览器。
   筛选项、章节/考点/题型等维度全部由 V.profile() 现场发现，不写死任何科目。 */
(function (JX) {
  'use strict';
  var U = JX.util, S = JX.store, D = JX.data, V = JX.viz, PR = JX.practice = {};
  var DAY = 86400000;
  var DIM_ORDER = ['chapter', 'type', 'year', 'kp', 'book', 'difficulty', 'method', 'form', 'topic', 'sec', 'paper'];

  function st() {
    var p = S.s.practice;
    if (!p || typeof p !== 'object' || Array.isArray(p)) p = S.s.practice = {};
    if (!Array.isArray(p.records)) p.records = [];
    if (!p.session || typeof p.session !== 'object') p.session = null;
    return p;
  }
  PR.state = st;

  function dayOf(t) { var d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function prefixOf(sid) { return sid + ':'; }
  function indexOf(ctx, key) {
    var prefix = prefixOf(ctx.sub.id);
    if (key.indexOf(prefix) !== 0) return -1;
    var i = Number(key.slice(prefix.length));
    return (isFinite(i) && i >= 0 && i < ctx.qs.length) ? i : -1;
  }

  /* 可用于筛选的维度：类别 / 有序类别 / 多值标签，基数 2~40，最多 6 个 */
  PR.dimensions = function (ctx) {
    var prof = V.profile(ctx.qs, ctx.hints), dims = prof.dims || {};
    return Object.keys(dims).filter(function (k) {
      var d = dims[k];
      return d.kind !== 'num' && d.kind !== 'time' && d.unique >= 2 && d.unique <= 40;
    }).sort(function (a, b) {
      var ia = DIM_ORDER.indexOf(a), ib = DIM_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || U.cmp(dims[a].label, dims[b].label);
    }).slice(0, 6).map(function (k) {
      return { key: k, label: dims[k].label, values: (dims[k].values || []).slice(0, 60) };
    });
  };

  function valueOf(q, k) {
    var v = q[k];
    if (Array.isArray(v)) return v.map(U.text).join('、');
    return U.text(v);
  }
  PR.filtered = function (ctx, filters) {
    var keys = Object.keys(filters || {}).filter(function (k) { return filters[k]; });
    var out = [];
    ctx.qs.forEach(function (q, i) {
      var ok = true;
      keys.forEach(function (k) { if (valueOf(q, k) !== String(filters[k])) ok = false; });
      if (ok) out.push({ key: prefixOf(ctx.sub.id) + i, i: i });
    });
    return out;
  };

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  PR.start = function (ctx, filters, limit, now) {
    var pool = PR.filtered(ctx, filters);
    if (!pool.length) return 0;
    // 练过的题排后面，优先补没练过的；同类内部随机
    var seen = {};
    (st().records || []).forEach(function (r) { seen[r.key] = 1; });
    var fresh = shuffle(pool.filter(function (x) { return !seen[x.key]; }));
    var again = shuffle(pool.filter(function (x) { return seen[x.key]; }));
    var chosen = fresh.concat(again).slice(0, U.clamp(Number(limit) || 10, 1, 200));
    st().session = {
      sid: ctx.sub.id, keys: chosen.map(function (x) { return x.key; }), idx: 0,
      startedAt: now || Date.now(), filters: Object.assign({}, filters || {}), revealed: false
    };
    S.save();
    return chosen.length;
  };
  PR.session = function (ctx) {
    var s = st().session;
    if (!s || s.sid !== ctx.sub.id || !Array.isArray(s.keys) || !s.keys.length) return null;
    return s;
  };
  PR.current = function (ctx) {
    var s = PR.session(ctx);
    if (!s || s.idx >= s.keys.length) return null;
    var i = indexOf(ctx, s.keys[s.idx]);
    if (i < 0) return null;
    return { key: s.keys[s.idx], i: i, q: ctx.qs[i], idx: s.idx, total: s.keys.length, revealed: !!s.revealed };
  };
  PR.reveal = function () { var s = st().session; if (s) { s.revealed = true; S.save(); } };

  /* ok: true 会 / false 不会 */
  PR.answer = function (key, ok, now) {
    var p = st(), t = now || Date.now();
    p.records.push({ t: t, key: key, ok: !!ok, sid: String(key).split(':')[0] });
    if (p.records.length > 5000) p.records = p.records.slice(-5000);
    if (p.session) { p.session.idx++; p.session.revealed = false; }
    S.save();
    return p.session ? p.session.idx : 0;
  };
  PR.skip = function () {
    var p = st();
    if (p.session) { p.session.idx++; p.session.revealed = false; S.save(); }
  };
  PR.finish = function () { st().session = null; S.save(); };

  /* 掌握度：按任意维度聚合当前科目的答题记录 */
  PR.mastery = function (ctx, dim) {
    var p = st(), bucket = {}, prefix = prefixOf(ctx.sub.id);
    p.records.forEach(function (r) {
      if (String(r.key).indexOf(prefix) !== 0) return;
      var i = indexOf(ctx, r.key); if (i < 0) return;
      var vals = [valueOf(ctx.qs[i], dim) || '（未标注）'];
      vals.forEach(function (v) {
        if (!bucket[v]) bucket[v] = { name: v, total: 0, ok: 0 };
        bucket[v].total++; if (r.ok) bucket[v].ok++;
      });
    });
    return Object.keys(bucket).map(function (v) {
      var b = bucket[v], rate = b.total ? Math.round(b.ok / b.total * 100) : 0;
      var level = b.total >= 3 && rate >= 80 ? '掌握' : (rate >= 50 ? '巩固' : '薄弱');
      return { name: v, total: b.total, ok: b.ok, rate: rate, level: level };
    }).sort(function (a, b) { return a.rate - b.rate || b.total - a.total || U.cmp(a.name, b.name); });
  };

  /* 最近 N 天正确率趋势 */
  PR.trend = function (days, now) {
    var p = st(), n = days || 14, t = now || Date.now(), base = dayOf(t), out = [];
    for (var i = n - 1; i >= 0; i--) out.push({ day: base - i * DAY, total: 0, ok: 0, rate: 0 });
    var pos = {}; out.forEach(function (x, i) { pos[x.day] = i; });
    p.records.forEach(function (r) {
      var d = dayOf(r.t), i = pos[d];
      if (i === undefined) return;
      out[i].total++; if (r.ok) out[i].ok++;
    });
    out.forEach(function (x) { x.rate = x.total ? Math.round(x.ok / x.total * 100) : 0; });
    return out;
  };

  PR.stats = function (ctx) {
    var p = st(), prefix = prefixOf(ctx.sub.id);
    var mine = p.records.filter(function (r) { return String(r.key).indexOf(prefix) === 0; });
    var ok = mine.filter(function (r) { return r.ok; }).length;
    return {
      total: mine.length, ok: ok, rate: mine.length ? Math.round(ok / mine.length * 100) : 0,
      touched: U.uniq(mine.map(function (r) { return r.key; })).length,
      poolSize: ctx.qs.length, active: !!PR.session(ctx)
    };
  };
  PR.reset = function () { S.s.practice = { records: [], session: null }; S.save(); };

  PR.exportRows = function (ctx) {
    var p = st();
    return p.records.map(function (r) {
      var i = indexOf(ctx, r.key), q = i >= 0 ? ctx.qs[i] : null;
      return {
        时间: new Date(r.t).toLocaleString('zh-CN'), 条目: r.key,
        结果: r.ok ? '会' : '不会',
        摘要: q ? U.trunc(U.text(D.fullText(q, false)).replace(/\s+/g, ' '), 60) : ''
      };
    });
  };
})(window.JX = window.JX || {});
