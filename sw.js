/* 离线缓存：首屏资源预缓存，其余同源 GET 走「缓存优先 + 后台更新」。
   scope 用相对路径，兼容 GitHub Pages 的项目子路径。 */
var CACHE = 'jingxi-web-v5';
var CORE = [
  './', './index.html', './manifest.webmanifest', './robots.txt',
  './css/app.css',
  './js/util.js', './js/store.js', './js/data.js', './js/analytics.js', './js/viz.js',
  './js/charts.js', './js/blocks.js', './js/pages_analysis.js', './js/pages_data.js',
  './js/review.js', './js/practice.js', './js/backup.js', './js/pages_study.js', './js/app.js',
  './data/subjects.json', './data/subjects/_812/questions.json', './data/subjects/_812/outline.json',
  './data/subjects/_812/viz.json',
  './data/extensions.json', './data/symbols.json', './data/community-index.json',
  './data/templates/question.template.json', './data/templates/question.template.csv',
  './data/templates/outline.template.json', './data/templates/outline.template.csv',
  './docs/题目数据导入规范.md', './docs/插件开发规范.md', './docs/脚本开发规范.md',
  './docs/符号库规范.md', './docs/可视化规范.md', './docs/模块划分规范.md',
  './docs/社区与分发规范.md', './docs/网页版使用说明.md', './docs/2022-2026真题核对报告.md',
  './assets/icon.svg'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(CORE.map(function (url) {
      return c.add(new Request(url, { cache: 'reload' })).catch(function () { /* 单个文件失败不阻断安装 */ });
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
      return res;
    }).catch(function () { return caches.match('./index.html'); }));
    return;
  }
  // JSON 数据优先走网络，保证题库更新后立即可见；离线时回落到缓存
  if (url.pathname.indexOf('/data/') >= 0 && /\.json($|\?)/.test(url.pathname + url.search)) {
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return caches.match(req); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    var net = fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});
