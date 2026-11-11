/* 浏览器本地状态：设置、收藏、错题、笔记、编辑层、导入的自定义科目。 */
(function (JX) {
  'use strict';
  var KEY = 'jingxi.web.v1';
  var S = JX.store = {};
  var listeners = {};

  var defaults = {
    subject: '_812', page: 'browse', theme: 'light', fontScale: 1,
    answerMode: 'show', topN: 15,
    favorites: {}, wrongs: {}, notes: {}, edits: {}, chaptersOpen: {}, treeOpen: {},
    customSubjects: [], importLogs: [], chartKinds: {}, docKey: 'data',
    browse: { book: '', chapter: '', kp: '' }, filters: {}, params: {},
    recentSymbols: [],
    review: { cards: {}, log: [], streak: { last: 0, days: 0 } },
    practice: { records: [], session: null }
  };

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function normalize(obj) {
    var o = Object.assign({}, defaults, obj || {});
    // 嵌套对象补齐，避免旧数据缺字段
    Object.keys(defaults).forEach(function (k) {
      if (defaults[k] && typeof defaults[k] === 'object' && !Array.isArray(defaults[k]) &&
          (!o[k] || typeof o[k] !== 'object') ) o[k] = {};
    });
    return o;
  }
  var s = normalize(read());
  S.s = s;
  S.KEY = KEY;

  /* 整体替换（备份恢复 / IndexedDB 找回 / 多标签同步）；silent 时不回写、不广播，避免循环 */
  S.replace = function (obj, silent) {
    var fresh = normalize(obj);
    Object.keys(s).forEach(function (k) { delete s[k]; });
    Object.assign(s, fresh);
    if (!silent) { S.save(); S.emit('change', 'all'); }
    return s;
  };

  S.save = function () {
    if (S._resetting) return;           // 正在清空数据时不再回写
    try { localStorage.setItem(KEY, JSON.stringify(s)); }
    catch (e) { JX.util.toast('本地存储空间不足，部分修改可能未保存'); }
    S.emit('saved', s);
  };
  S.set = function (k, v) { s[k] = v; S.save(); S.emit('change', k); return v; };
  S.patch = function (o) { Object.assign(s, o); S.save(); S.emit('change', o); };
  S.on = function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); };
  S.emit = function (name, data) { (listeners[name] || []).forEach(function (f) { try { f(data); } catch (e) { console.error(e); } }); };

  S.qkey = function (sid, i) { return (sid || s.subject) + ':' + i; };
  S.toggleSet = function (field, key) {
    var m = s[field]; if (m[key]) delete m[key]; else m[key] = 1;
    S.save(); S.emit('change', field); return !!m[key];
  };
  S.inSet = function (field, key) { return !!s[field][key]; };
  S.fav = function (key) { return S.toggleSet('favorites', key); };
  S.wrong = function (key) { return S.toggleSet('wrongs', key); };
  S.note = function (key, val) {
    if (val === undefined) return s.notes[key] || '';
    if (val) s.notes[key] = val; else delete s.notes[key];
    S.save(); S.emit('change', 'notes');
  };

  /* 编辑层：题目原始 JSON 只读，用户修改单独存一层（与桌面版 edits.json 同构） */
  S.edit = function (key, values) {
    if (values === undefined) return s.edits[key] || null;
    if (values === null) delete s.edits[key]; else s.edits[key] = { values: values, at: Date.now(), before: (s.edits[key] || {}).before || null };
    S.save(); S.emit('change', 'edits');
  };
  S.editList = function (sid) {
    var prefix = (sid || s.subject) + ':';
    return Object.keys(s.edits).filter(function (k) { return k.indexOf(prefix) === 0; })
      .map(function (k) { return { key: k, index: Number(k.slice(prefix.length)), data: s.edits[k] }; })
      .sort(function (a, b) { return b.data.at - a.data.at; });
  };
  S.resetEdit = function (key) { delete s.edits[key]; S.save(); S.emit('change', 'edits'); };
  S.clearEdits = function (sid) {
    var prefix = (sid || s.subject) + ':';
    Object.keys(s.edits).forEach(function (k) { if (k.indexOf(prefix) === 0) delete s.edits[k]; });
    S.save(); S.emit('change', 'edits');
  };

  /* 自定义科目（导入页创建，存浏览器本地） */
  S.customSubjects = function () { return s.customSubjects || []; };
  S.addCustom = function (sub) {
    s.customSubjects = (s.customSubjects || []).filter(function (x) { return x.id !== sub.id; });
    s.customSubjects.push(sub); S.save(); S.emit('change', 'subjects');
  };
  S.removeCustom = function (id) {
    s.customSubjects = (s.customSubjects || []).filter(function (x) { return x.id !== id; });
    if (s.subject === id) s.subject = '_812';
    S.save(); S.emit('change', 'subjects');
  };
  S.logImport = function (entry) {
    s.importLogs = [entry].concat(s.importLogs || []).slice(0, 30);
    S.save(); S.emit('change', 'importLogs');
  };
  S.resetAll = function () {
    S._resetting = true;
    if (JX.backup) { JX.backup.disabled = true; }
    try { localStorage.removeItem(KEY); } catch (e) {}
    // 先删 IndexedDB 镜像再刷新，否则下次启动会自动把「清空」的数据找回来
    var job = (JX.backup && JX.backup.clearMirror) ? JX.backup.clearMirror() : Promise.resolve(true);
    Promise.resolve(job).then(function () { location.reload(); }, function () { location.reload(); });
  };
})(window.JX = window.JX || {});
