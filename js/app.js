/* 应用外壳：两级导航、hash 路由、科目切换、主题、事件委托、PWA。 */
(function (JX) {
  'use strict';
  var U = JX.util, D = JX.data, S = JX.store, P = JX.pages, B = JX.blocks;
  var App = JX.app = {};

  var BOARDS = [
    { id: 'analysis', title: '真题分析', icon: '▦', pages: [['browse', '章节浏览'], ['year', '年份真题'], ['search', '检索筛选'], ['related', '相似题拓展']] },
    { id: 'study', title: '学习', icon: '✎', pages: [['review', '复习计划'], ['practice', '练习模式']] },
    { id: 'insight', title: '命题分析', icon: '◨', pages: [['freq', '出题频率'], ['trend', '命题趋势'], ['heatmap', '考点热力图'], ['report', '可视化报表']] },
    { id: 'data', title: '数据管理', icon: '▤', pages: [['outline', '科目大纲管理'], ['importdata', '资料数据导入'], ['templates', '模板与规范'], ['validate', '数据校验日志'], ['editlog', '修改记录'], ['export', '考点清单导出']] },
    { id: 'store', title: '社区', icon: '◈', pages: [['community', '题库与扩展市场']] },
    { id: 'ai', title: 'AI 助手', icon: '✦', pages: [['aicenter', 'AI 中心']] },
    { id: 'settings', title: '设置', icon: '⚙', pages: [['settings', '设置']] }
  ];
  App.BOARDS = BOARDS;
  App.boardOf = function (pid) {
    for (var i = 0; i < BOARDS.length; i++) for (var j = 0; j < BOARDS[i].pages.length; j++)
      if (BOARDS[i].pages[j][0] === pid) return BOARDS[i].id;
    return '';
  };
  App.pagesOf = function (bid) {
    var b = BOARDS.filter(function (x) { return x.id === bid; })[0];
    return b ? b.pages : [];
  };
  App.ctx = { sub: null, qs: [], outline: { books: [] }, hints: {} };
  App.pageId = function () { return S.s.page; };

  /* ------------------------------------------------------------ 主题 / 偏好 */
  App.setTheme = function (v) {
    S.set('theme', v); App.applyPrefs();
  };
  App.applyPrefs = function () {
    var t = S.s.theme;
    if (t === 'auto') t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.body.setAttribute('data-theme', t);
    var sizes = ['14px', '15px', '16.5px'];
    // 只调阅读字号令牌，不动根字号，避免把整套布局一起放大导致溢出
    document.body.style.setProperty('--fs', sizes[U.clamp(Number(S.s.fontScale) || 0, 0, 2)]);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#111725' : '#f6f8fc');
  };

  /* ------------------------------------------------------------ 导航渲染 */
  function renderNav() {
    var bid = App.boardOf(S.s.page), pages = App.pagesOf(bid);
    U.el('#sidebar').innerHTML = '<div class="side-label">板块导航</div>' + BOARDS.map(function (b) {
      return '<button class="board-btn' + (b.id === bid ? ' active' : '') + '" data-act="nav-board" data-b="' + b.id + '" title="' + U.attr(b.title) + '">' +
        '<span class="bi">' + b.icon + '</span><span class="bt">' + U.esc(b.title) + '</span></button>';
    }).join('') + '<div class="side-foot">' + BOARDS.length + ' 板块 · ' +
      BOARDS.reduce(function (a, b) { return a + b.pages.length; }, 0) + ' 页<br>纯前端 · 数据本地计算</div>';
    U.el('#tabbar').innerHTML = BOARDS.map(function (b) {
      return '<button data-act="nav-board" data-b="' + b.id + '"' + (b.id === bid ? ' class="active"' : '') + '>' +
        '<span class="ti">' + b.icon + '</span><span>' + U.esc(b.title) + '</span></button>';
    }).join('');
    U.el('#subnav').innerHTML = pages.map(function (p) {
      return '<button class="page-chip' + (p[0] === S.s.page ? ' active' : '') + '" data-act="nav-page" data-pid="' + p[0] + '">' + U.esc(p[1]) + '</button>';
    }).join('') + '<span class="subnav-right">' + U.esc((BOARDS.filter(function (b) { return b.id === bid; })[0] || {}).title || '') + '</span>';
    var sel = U.el('#subject-select');
    if (sel && !sel.options.length) {
      sel.innerHTML = D.subjects().map(function (x) {
        return '<option value="' + U.attr(x.id) + '"' + (x.id === S.s.subject ? ' selected' : '') + '>' + U.esc(x.name) + (x.custom ? '（本机）' : '') + '</option>';
      }).join('');
    }
    if (sel) sel.value = S.s.subject;
  }
  App.refreshSubjects = function () {
    var sel = U.el('#subject-select'); if (!sel) return;
    sel.innerHTML = D.subjects().map(function (x) {
      return '<option value="' + U.attr(x.id) + '"' + (x.id === S.s.subject ? ' selected' : '') + '>' + U.esc(x.name) + (x.custom ? '（本机）' : '') + '</option>';
    }).join('');
  };

  /* ------------------------------------------------------------ 页面渲染 */
  App.render = function (keepScroll) {
    var y = keepScroll ? window.scrollY : 0;
    var pid = S.s.page, def = P.defs[pid] || P.defs.browse;
    renderNav();
    var content = U.el('#content');
    try { content.innerHTML = def.render(App.ctx); }
    catch (e) {
      content.innerHTML = '<div class="empty"><h3>页面渲染出错</h3><p>' + U.esc(e.message) + '</p></div>';
      console.error(e);
    }
    if (def.mount) { try { def.mount(content, App.ctx); } catch (e) { console.error(e); } }
    document.title = (P.defs[pid] ? P.defs[pid].title : '鲸析') + ' · 鲸析网页版';
    window.scrollTo(0, y);
    // 体验：手机二级导航很长，切换页面后把当前页标签滚到可见中间位置（只动横向，不动页面）
    var bar = U.el('#subnav'), chip = U.el('#subnav .page-chip.active');
    if (bar && chip) bar.scrollLeft = Math.max(0, chip.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2);
    // 键盘 / 读屏用户：切页后焦点落到主内容区，且保持当前滚动位置
    if (!keepScroll) { try { content.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ } }
  };
  App.rerender = function (keepScroll) { App.render(keepScroll !== false); };

  App.go = function (pid, params) {
    if (!P.defs[pid]) pid = 'browse';
    params = params || {};
    if (pid === 'search') { S.s.filters = Object.assign({}, params); S.s.params.searchPage = 0; }
    else {
      Object.keys(params).forEach(function (k) {
        if (k === 'qi') S.s.params.relatedQi = Number(params[k]);
        else S.s.params[k] = params[k];
      });
    }
    S.set('page', pid);
    if (location.hash !== '#/' + pid) { location.hash = '#/' + pid; }
    B.close();
    window.scrollTo(0, 0);
    App.render(false);
  };
  App.switchSubject = function (sid) {
    return D.load(sid).then(function (sub) {
      S.set('subject', sid);
      S.s.browse = { book: '', chapter: '', kp: '' };
      S.s.treeOpen = {};                 // 换科目后树回到默认展开，不残留上一科的状态
      S.s.filters = {}; S.s.params = {}; S.save();
      App.ctx = { sub: sub, qs: sub.effective, outline: sub.outline, hints: sub.hints };
      App.refreshSubjects(); App.render(false);
    }).catch(function (e) { U.toast('科目加载失败：' + e.message); });
  };

  /* ------------------------------------------------------------ 事件委托 */
  function payloadOf(el) {
    var p = {};
    Array.prototype.forEach.call(el.attributes, function (a) {
      if (a.name.indexOf('data-') === 0 && a.name !== 'data-act') p[a.name.slice(5)] = a.value;
    });
    return p;
  }
  function dispatch(el, ev) {
    var node = el.closest ? el.closest('[data-act]') : null;
    if (!node) return;
    var name = node.getAttribute('data-act'), fn = JX.act[name];
    if (!fn) return;
    if (ev.type === 'click' && /^(SELECT|INPUT|TEXTAREA|OPTION)$/.test(node.tagName)) return;
    fn(payloadOf(node), node, ev);
  }
  JX.on('nav-board', function (p) {
    var first = App.pagesOf(p.b)[0];
    if (first) App.go(first[0]);
    U.el('#sidebar').classList.remove('mobile-open');
  });
  JX.on('nav-page', function (p) { App.go(p.pid); });
  JX.on('go-page', function (p) { App.go(p.pid); });
  JX.on('go-home', function () { App.go('browse'); });
  JX.on('go-search', function () { App.go('search'); });
  JX.on('toggle-sidebar', function () { U.el('#sidebar').classList.toggle('mobile-open'); });
  JX.on('toggle-theme', function () { App.setTheme(S.s.theme === 'dark' ? 'light' : 'dark'); });
  JX.on('open-q', function (p) { B.open(Number(p.i)); });
  JX.on('close-detail', function () { B.close(); U.el('#sidebar').classList.remove('mobile-open'); });
  JX.on('change-subject', function (p, el) { App.switchSubject(el.value); });

  /* ------------------------------------------------------------ 启动 */
  App.start = function () {
    if (JX.backup) {
      JX.backup.install().then(function (recovered) {
        if (recovered) { App.applyPrefs(); U.toast('已从本地镜像找回数据'); }
      });
    }
    App.applyPrefs();
    document.addEventListener('click', function (e) { dispatch(e.target, e); });
    document.addEventListener('change', function (e) { dispatch(e.target, e); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { B.close(); U.el('#sidebar').classList.remove('mobile-open'); }
      if (e.key === 'Enter' && e.target && e.target.classList && e.target.classList.contains('q-item')) e.target.click();
      var tag = e.target && e.target.tagName;
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable);
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      function fire(name, p) { var fn = JX.act[name]; if (fn) fn(p || {}, null, e); }
      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList &&
          e.target.classList.contains('caret')) {
        e.preventDefault();
        var tg = JX.act['tree-toggle']; if (tg) tg({}, e.target, e);
        return;
      }
      var pid = S.s.page, space = (e.key === ' ' || e.key === 'Spacebar');
      if (e.key === '/') { e.preventDefault(); App.go('search'); setTimeout(function () { var el = U.el('#search-kw'); if (el) el.focus(); }, 60); return; }
      if (e.key === '?') { S.s.params.settingsTab = 'help'; S.save(); App.go('settings'); return; }
      if (pid === 'review') {
        var revealed = !!S.s.params.reviewRevealed;
        if (space) { e.preventDefault(); fire(revealed ? 'review-skip' : 'review-reveal'); }
        else if (revealed && /^[123]$/.test(e.key)) fire('review-grade', { g: String(Number(e.key) - 1) });
        else if (e.key === 'ArrowRight') fire('review-skip');
      } else if (pid === 'practice') {
        var cur = JX.practice && JX.practice.current(App.ctx);
        if (space) { e.preventDefault(); fire(cur && cur.revealed ? 'practice-skip' : 'practice-reveal'); }
        else if (cur && cur.revealed && e.key === '1') fire('practice-answer', { ok: '0' });
        else if (cur && cur.revealed && e.key === '3') fire('practice-answer', { ok: '1' });
        else if (e.key === 'ArrowRight') fire('practice-skip');
      }
    });
    window.addEventListener('hashchange', function () {
      var pid = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
      if (pid && P.defs[pid] && pid !== S.s.page) { S.set('page', pid); App.render(false); }
    });
    U.el('#subject-select').addEventListener('change', function (e) { App.switchSubject(e.target.value); });
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function () { if (S.s.theme === 'auto') App.applyPrefs(); };
      mq.addEventListener ? mq.addEventListener('change', onChange) : mq.addListener(onChange);
    }

    D.init().then(function () {
      var hashPid = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
      if (hashPid && P.defs[hashPid]) S.s.page = hashPid;
      if (!D.subjects().some(function (x) { return x.id === S.s.subject; })) S.s.subject = (D.builtin[0] || { id: '_812' }).id;
      return D.load(S.s.subject);
    }).then(function (sub) {
      App.ctx = { sub: sub, qs: sub.effective, outline: sub.outline, hints: sub.hints };
      App.refreshSubjects(); App.render(false);
      if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
        navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () { /* 离线缓存失败不影响使用 */ });
      }
    }).catch(function (e) {
      U.el('#content').innerHTML = '<div class="empty"><div class="e-icon">⚠</div><h3>数据加载失败</h3><p>' +
        U.esc(e.message) + '</p><p class="small">请确认通过 GitHub Pages 的 https 网址访问；' +
        '本地预览可在 jingxi-web 目录运行 <code>python -m http.server 8000</code> 后打开 http://localhost:8000。</p></div>';
      console.error(e);
    });
  };
})(window.JX = window.JX || {});
