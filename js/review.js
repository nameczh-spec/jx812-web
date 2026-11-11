/* 轻量间隔重复复习：借鉴 Anki / FSRS 的「按遗忘曲线排下次复习」思路。
   用「阶梯间隔 + 难度系数」而不是 FSRS 的机器学习参数——单科目题库不需要上千次
   复习才能个性化，且完全离线、无第三方库。题目、考点、字段全部运行时发现。 */
(function (JX) {
  'use strict';
  var U = JX.util, S = JX.store, D = JX.data, R = JX.review = {};
  var DAY = 86400000;
  var LADDER = [1, 2, 4, 7, 15, 30, 60, 120, 240];
  var GRADE_TEXT = ['忘记', '模糊', '记得'];

  function st() {
    var r = S.s.review;
    if (!r || typeof r !== 'object' || Array.isArray(r)) r = S.s.review = {};
    if (!r.cards || typeof r.cards !== 'object') r.cards = {};
    if (!Array.isArray(r.log)) r.log = [];
    if (!r.streak || typeof r.streak !== 'object') r.streak = { last: 0, days: 0 };
    return r;
  }
  R.state = st;
  R.gradeText = GRADE_TEXT;

  function dayOf(t) { var d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function indexOfKey(ctx, key) {
    var prefix = ctx.sub.id + ':';
    if (key.indexOf(prefix) !== 0) return -1;
    var i = Number(key.slice(prefix.length));
    return (isFinite(i) && i >= 0 && i < ctx.qs.length) ? i : -1;
  }

  /* 候选卡片来源：收藏 / 错题 / 笔记 / 练习里答错的题，全部动态收集，不写死科目 */
  R.candidates = function (ctx) {
    var prefix = ctx.sub.id + ':', set = {};
    ['favorites', 'wrongs', 'notes'].forEach(function (f) {
      Object.keys(S.s[f] || {}).forEach(function (k) { if (k.indexOf(prefix) === 0) set[k] = 1; });
    });
    ((S.s.practice && S.s.practice.records) || []).forEach(function (r) {
      if (!r.ok && String(r.key).indexOf(prefix) === 0) set[r.key] = 1;
    });
    return Object.keys(set).filter(function (k) { return indexOfKey(ctx, k) >= 0; })
      .sort(function (a, b) { return Number(a.slice(prefix.length)) - Number(b.slice(prefix.length)); });
  };

  /* 把新出现的候选加入卡组，并清理已不存在的孤儿卡 */
  R.sync = function (ctx, now) {
    var r = st(), keys = R.candidates(ctx), t = now || Date.now(), n = 0;
    keys.forEach(function (k) {
      if (!r.cards[k]) {
        r.cards[k] = { ease: 2.5, reps: 0, lapses: 0, interval: 0, dueAt: t, last: 0 };
        n++;
      }
    });
    Object.keys(r.cards).forEach(function (k) { if (keys.indexOf(k) < 0) delete r.cards[k]; });
    if (n) S.save();
    return n;
  };

  R.due = function (ctx, now) {
    R.sync(ctx, now);
    var t = now || Date.now(), cards = st().cards;
    return Object.keys(cards).filter(function (k) { return cards[k].dueAt <= t; })
      .sort(function (a, b) { return cards[a].dueAt - cards[b].dueAt || U.cmp(a, b); });
  };

  /* 未来 days 天的到期分布（含今天） */
  R.upcoming = function (ctx, days, now) {
    R.sync(ctx, now);
    var t = now || Date.now(), cards = st().cards, out = [];
    var base = dayOf(t);
    for (var i = 0; i < (days || 7); i++) out.push({ day: base + i * DAY, count: 0 });
    Object.keys(cards).forEach(function (k) {
      var d = dayOf(cards[k].dueAt);
      if (d < base) { if (out.length) out[0].count++; return; }
      var off = Math.round((d - base) / DAY);
      if (off >= 0 && off < out.length) out[off].count++;
    });
    return out;
  };

  /* 自评：0 忘记 / 1 模糊 / 2 记得 */
  R.grade = function (key, g, now) {
    var r = st(), c = r.cards[key];
    if (!c) return null;
    g = U.clamp(Number(g), 0, 2);
    var t = now || Date.now();
    if (g === 0) {
      c.lapses++; c.reps = 0;
      c.ease = Math.max(1.3, c.ease - 0.2);
      c.interval = 1;
    } else if (g === 1) {
      c.ease = Math.max(1.3, c.ease - 0.05);
      c.reps++;
      c.interval = Math.max(1, Math.round((c.interval || 1) * 1.2));
    } else {
      c.ease = Math.min(3.2, c.ease + 0.08);
      c.reps++;
      var lv = Math.min(LADDER.length - 1, c.reps);
      c.interval = Math.max(1, Math.round(LADDER[lv] * c.ease / 2.5));
    }
    c.last = t;
    c.dueAt = t + c.interval * DAY;
    var d = dayOf(t), sk = r.streak;
    if (sk.last !== d) { sk.days = (d - sk.last === DAY ? (sk.days || 0) + 1 : 1); sk.last = d; }
    r.log.push({ t: t, key: key, g: g, interval: c.interval });
    if (r.log.length > 2000) r.log = r.log.slice(-2000);
    S.save();
    return c;
  };

  R.drop = function (key) { delete st().cards[key]; S.save(); };
  R.reset = function () { S.s.review = { cards: {}, log: [], streak: { last: 0, days: 0 } }; S.save(); };

  R.stats = function (ctx, now) {
    R.sync(ctx, now);
    var r = st(), t = now || Date.now(), keys = Object.keys(r.cards);
    var due = 0, mastered = 0, lapses = 0;
    keys.forEach(function (k) {
      var c = r.cards[k];
      if (c.dueAt <= t) due++;
      if (c.reps >= 3 && c.interval >= 15) mastered++;
      lapses += c.lapses || 0;
    });
    var sk = r.streak, stillToday = (dayOf(t) - sk.last) <= DAY;
    return {
      total: keys.length, due: due, mastered: mastered,
      learning: keys.length - mastered, lapses: lapses,
      reviewed: r.log.length, streak: stillToday ? (sk.days || 0) : 0,
      upcoming: R.upcoming(ctx, 7, t)
    };
  };

  /* 导出：给「数据保险」一键备份用，也可单独下载复习记录 */
  R.exportRows = function (ctx) {
    var r = st(), rows = [];
    Object.keys(r.cards).forEach(function (k) {
      var c = r.cards[k], i = indexOfKey(ctx, k), q = i >= 0 ? ctx.qs[i] : null;
      rows.push({
        条目: k, 摘要: q ? U.trunc(U.text(D.fullText(q, false)).replace(/\s+/g, ' '), 60) : '',
        复习次数: c.reps, 遗忘次数: c.lapses, 当前间隔天: c.interval,
        难度系数: Number((c.ease || 2.5).toFixed(2)),
        下次复习: new Date(c.dueAt).toLocaleString('zh-CN')
      });
    });
    return rows.sort(function (a, b) { return U.cmp(a.条目, b.条目); });
  };
})(window.JX = window.JX || {});
