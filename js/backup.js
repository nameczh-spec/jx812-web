/* 数据保险：local-first 应用的三件套——导出/恢复、持久化申请、多标签同步。
   主存储仍是 localStorage（同步、简单），另用 IndexedDB 做一层镜像：
   浏览器清掉 localStorage 但没清 IndexedDB 时，下次打开可自动找回。
   借鉴 CachePad / StackEdit++ / pain-tracker 的 2026 local-first 实践。 */
(function (JX) {
  'use strict';
  var U = JX.util, S = JX.store, BK = JX.backup = {};
  var DB_NAME = 'jingxi-web', STORE = 'state', REC = 'main', CHANNEL = 'jingxi-web-sync';
  BK.VERSION = 1;
  var suppress = false, bc = null;

  /* ------------------------------------------------------------ 备份 / 恢复 */
  BK.snapshot = function () {
    return {
      app: 'jingxi-web', version: BK.VERSION,
      exportedAt: new Date().toISOString(),
      state: JSON.parse(JSON.stringify(S.s))
    };
  };
  BK.download = function () {
    var d = new Date().toISOString().slice(0, 10);
    U.download('鲸析-本地数据备份-' + d + '.json', JSON.stringify(BK.snapshot(), null, 2), 'application/json;charset=utf-8');
  };
  BK.validate = function (obj) {
    if (!obj || obj.app !== 'jingxi-web') throw new Error('不是鲸析网页版的备份文件');
    if (!obj.state || typeof obj.state !== 'object') throw new Error('备份缺少 state 字段');
    if (Number(obj.version || 0) > BK.VERSION) throw new Error('备份版本比当前程序新，请先升级网页版');
    return obj;
  };
  /* mode: replace 覆盖 / merge 合并（集合取并集，保留本机新增内容） */
  BK.restore = function (obj, mode) {
    BK.validate(obj);
    var incoming = obj.state;
    if (mode !== 'merge' || !S.replace) { S.replace ? S.replace(incoming) : Object.assign(S.s, incoming); S.save(); return; }
    var cur = S.s, merged = Object.assign({}, cur);
    ['favorites', 'wrongs', 'notes', 'edits'].forEach(function (k) {
      merged[k] = Object.assign({}, incoming[k] || {}, cur[k] || {});
    });
    // 复习卡：本机较新的记录优先
    var cards = Object.assign({}, (incoming.review || {}).cards || {}, ((cur.review || {}).cards) || {});
    merged.review = Object.assign({}, incoming.review || {}, cur.review || {}, { cards: cards });
    // 练习记录：按 时间+条目 去重
    var seen = {}, recs = [];
    ((incoming.practice || {}).records || []).concat(((cur.practice || {}).records || [])).forEach(function (r) {
      var k = r.t + '|' + r.key; if (seen[k]) return; seen[k] = 1; recs.push(r);
    });
    recs.sort(function (a, b) { return a.t - b.t; });
    merged.practice = Object.assign({}, incoming.practice || {}, cur.practice || {}, { records: recs });
    S.replace(merged); S.save();
  };
  BK.importFile = function (file, mode) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('没有选择文件'));
      var fr = new FileReader();
      fr.onload = function () {
        try { var obj = JSON.parse(String(fr.result)); BK.restore(obj, mode); resolve(obj); }
        catch (e) { reject(e); }
      };
      fr.onerror = function () { reject(new Error('文件读取失败')); };
      fr.readAsText(file, 'utf-8');
    });
  };

  /* ------------------------------------------------------------ IndexedDB 镜像 */
  function openDB() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('当前浏览器不支持 IndexedDB'));
      var req;
      try { req = indexedDB.open(DB_NAME, 1); } catch (e) { return reject(e); }
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB 打开失败')); };
    });
  }
  function idbPut(db, value) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, REC);
      tx.oncomplete = function () { resolve(true); };
      tx.onerror = function () { reject(tx.error); };
    });
  }
  function idbGet(db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, 'readonly'), r = tx.objectStore(STORE).get(REC);
      r.onsuccess = function () { resolve(r.result || null); };
      r.onerror = function () { reject(r.error); };
    });
  }
  BK.mirror = function () {
    if (BK.disabled) return Promise.resolve(false);
    return openDB().then(function (db) {
      return idbPut(db, BK.snapshot()).then(function (v) { db.close(); return v; },
        function (e) { db.close(); throw e; });
    }).catch(function () { return false; });
  };
  /* localStorage 被清空但镜像还在时，自动找回；返回是否恢复成功 */
  BK.boot = function () {
    if (localStorage.getItem(S.KEY)) return Promise.resolve(false);
    return openDB().then(function (db) {
      return idbGet(db).then(function (obj) { db.close(); return obj; }, function (e) { db.close(); throw e; });
    }).then(function (obj) {
      if (!obj || !obj.state) return false;
      localStorage.setItem(S.KEY, JSON.stringify(obj.state));
      if (S.replace) S.replace(obj.state, true);
      return true;
    }).catch(function () { return false; });
  };
  BK.clearMirror = function () {
    return openDB().then(function (db) {
      var tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(REC);
      return new Promise(function (res) { tx.oncomplete = function () { db.close(); res(true); }; tx.onerror = function () { db.close(); res(false); }; });
    }).catch(function () { return false; });
  };

  /* ------------------------------------------------------------ 持久化 / 配额 */
  BK.persist = function () {
    if (navigator.storage && navigator.storage.persist) return navigator.storage.persist();
    return Promise.resolve(false);
  };
  BK.quota = function () {
    if (navigator.storage && navigator.storage.estimate) return navigator.storage.estimate();
    return Promise.resolve(null);
  };
  BK.status = function () {
    var persisted = (navigator.storage && navigator.storage.persisted) ? navigator.storage.persisted() : Promise.resolve(false);
    return Promise.all([persisted, BK.quota()]).then(function (r) {
      var q = r[1] || {}, used = q.usage || 0, total = q.quota || 0;
      var local = 0;
      try { local = new Blob([localStorage.getItem(S.KEY) || '']).size; } catch (e) { /* 忽略 */ }
      return {
        persisted: !!r[0], used: used, quota: total, localBytes: local,
        idb: !!window.indexedDB, channel: !!bc,
        keys: Object.keys(S.s).length
      };
    });
  };

  /* ------------------------------------------------------------ 安装钩子 */
  BK.install = function () {
    var post = U.debounce(function () {
      if (suppress || BK.disabled) return;
      BK.mirror();
      if (bc) { try { bc.postMessage({ t: Date.now(), state: BK.snapshot().state }); } catch (e) { /* 忽略 */ } }
    }, 450);
    if (S.on) S.on('saved', function () { post(); });
    // beforeunload 在移动端不可靠，visibilitychange → hidden 才是可靠的落盘时机
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { S.save(); BK.mirror(); }
    });
    window.addEventListener('pagehide', function () { S.save(); BK.mirror(); });
    if (window.BroadcastChannel) {
      try {
        bc = new BroadcastChannel(CHANNEL);
        bc.onmessage = function (e) {
          if (!e.data || !e.data.state || !S.replace) return;
          suppress = true;
          try { S.replace(e.data.state, true); } finally { suppress = false; }
          if (JX.app && JX.app.rerender) {
            JX.app.rerender();
            if (document.visibilityState === 'visible') U.toast('已同步另一个标签页的改动');
          }
        };
      } catch (e) { bc = null; }
    }
    return BK.boot().then(function (recovered) {
      BK.mirror();
      return recovered;
    });
  };
})(window.JX = window.JX || {});
