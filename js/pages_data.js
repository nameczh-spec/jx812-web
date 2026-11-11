/* 页面（2/2）：数据管理 6 页 + 社区 + AI 中心 + 设置（含帮助/插件/脚本/符号库/诊断）。 */
(function (JX) {
  'use strict';
  var U = JX.util, D = JX.data, S = JX.store, A = JX.analytics, V = JX.viz, B = JX.blocks, P = JX.pages;

  var DOCS = [
    { key: 'data', title: '题目数据导入规范', file: '题目数据导入规范.md', desc: '条目字段、blocks 结构、大纲、校验规则' },
    { key: 'plugin', title: '插件开发规范', file: '插件开发规范.md', desc: 'PLUGIN 清单、权限、ctx 接口、安全审核' },
    { key: 'script', title: '脚本开发规范', file: '脚本开发规范.md', desc: 'SCRIPT 清单、run 契约、参数、中断' },
    { key: 'symbols', title: '符号库规范', file: '符号库规范.md', desc: '分组 / 符号结构、render 类型、校验' },
    { key: 'viz', title: '可视化规范', file: '可视化规范.md', desc: '字段怎么影响选图、viz.json 写法' },
    { key: 'board', title: '模块划分规范', file: '模块划分规范.md', desc: '新功能该放哪个板块、设置项归属' },
    { key: 'community', title: '社区与分发规范', file: '社区与分发规范.md', desc: 'index.json 字段、包结构与安全检查' },
    { key: 'web', title: '网页版使用说明', file: '网页版使用说明.md', desc: '快速上手、能力边界、隐私与排障' },
    { key: 'verify', title: '2022-2026 真题核对报告', file: '2022-2026真题核对报告.md', desc: '题目/答案配对、答案复核、2006 错题修正' }
  ];
  var TEMPLATES = [
    { file: 'question.template.json', title: '题目模板（JSON）' },
    { file: 'question.template.csv', title: '题目模板（CSV）' },
    { file: 'outline.template.json', title: '大纲模板（JSON）' },
    { file: 'outline.template.csv', title: '大纲模板（CSV）' }
  ];
  var SETTINGS_TABS = [
    ['general', '通用'], ['subject', '科目与数据'], ['backup', '数据保险'], ['plugins', '模块与插件'], ['scripts', '脚本工具'],
    ['symbols', '符号库'], ['help', '帮助中心'], ['diag', '帮助与诊断'], ['about', '关于']
  ];

  /* ------------------------------------------------------------ 9. 科目大纲管理 */
  P.register('outline', {
    title: '科目大纲管理',
    render: function (ctx) {
      var tree = D.treeOf(ctx.outline, ctx.qs), stats = A.chapterStats(ctx.qs, ctx.outline);
      var books = Object.keys(tree), kpCount = 0;
      books.forEach(function (b) { Object.keys(tree[b]).forEach(function (c) { kpCount += tree[b][c].length; }); });
      var treeHTML = books.map(function (b) {
        var chapters = tree[b];
        return '<div class="card-title" style="margin-top:10px">' + U.esc(b) + ' <span class="sub">' + Object.keys(chapters).length + ' 章</span></div>' +
          Object.keys(chapters).map(function (c) {
            return '<div class="note small"><b>' + U.esc(c) + '</b> · ' + chapters[c].length + ' 个考点' +
              (chapters[c].length ? '<div class="tiny muted">' + U.esc(chapters[c].slice(0, 12).join('、')) +
                (chapters[c].length > 12 ? '…' : '') + '</div>' : '') + '</div>';
          }).join('');
      }).join('');
      var rows = stats.map(function (x) {
        return [x.chapter, x.count, Object.keys(x.types).map(function (k) { return k + ' ' + x.types[k]; }).join('、'),
          x.difficulty, x.core, x.sample];
      });
      return P.head('科目大纲管理', '教材 / 章节 / 考点三级结构 + 每章题量、题型、难度均值与核心考点数；章节顺序跟大纲。') +
        '<div class="grid kpis" style="margin-bottom:14px">' +
        [['教材', books.length, '本'], ['章节', stats.length, '章'], ['考点', kpCount, '个'], ['绑定条目', ctx.qs.length, '条']].map(function (x) {
          return '<div class="kpi"><div class="k-label">' + x[0] + '</div><div class="k-value">' + x[1] + '<small>' + x[2] + '</small></div></div>';
        }).join('') + '</div>' +
        '<div class="grid two"><section class="card"><div class="card-title">大纲结构 <span class="sub">大纲外的章节/考点由数据补入</span></div>' +
        (books.length ? treeHTML : '<div class="note">当前科目没有大纲，下面的章节统计来自条目自身的 chapter 字段。</div>') + '</section>' +
        '<section class="card"><div class="card-title">章节统计</div>' +
        P.table(['章节', '题量', '题型分布', '平均难度', '核心考点', '代表题'], rows, { num: [1, 3, 4] }) + '</section></div>' +
        P.card('导出', '<div class="row tight"><button class="btn sm" data-act="outline-export" data-fmt="csv">章节统计 CSV</button>' +
          '<button class="btn sm" data-act="outline-export" data-fmt="json">科目大纲 JSON</button>' +
          '<button class="btn sm" data-act="go-page" data-pid="importdata">导入新科目</button></div>' +
          '<div class="note small">网页版不写仓库文件；大纲的编辑在桌面版进行，或导入一份带 outline 的 JSON 新建本地科目。</div>');
    }
  });

  /* ------------------------------------------------------------ 10. 资料数据导入 */
  P._import = null;
  function importPreview(ctx) {
    var d = P._import;
    if (!d) return '<div class="note">还没有解析任何文件。可选择一个 <code>questions.json</code> / <code>.csv</code>，或把内容粘贴到下面的文本框。</div>';
    var issues = D.validate(d.questions, d.outline || { books: [] });
    var errs = issues.filter(function (x) { return x.sev === 'error'; }).length;
    var war = issues.length - errs, keys = {};
    d.questions.forEach(function (q) { Object.keys(q || {}).forEach(function (k) { keys[k] = 1; }); });
    var h = '<div class="grid kpis" style="margin-bottom:12px">' +
      [['解析条目', d.questions.length, '条'], ['格式', d.format, ''], ['字段', Object.keys(keys).length, '个'],
       ['校验 error', errs, '条'], ['校验 warning', war, '条']].map(function (x) {
        return '<div class="kpi"><div class="k-label">' + x[0] + '</div><div class="k-value">' + U.esc(x[1]) + '<small>' + U.esc(x[2]) + '</small></div></div>';
      }).join('') + '</div>';
    h += '<div class="card-title">字段（运行时识别，未知字段原样保留）</div><div class="row tight">' +
      Object.keys(keys).map(function (k) { return '<span class="tag">' + U.esc(k) + '</span>'; }).join('') + '</div>';
    h += '<div class="card-title" style="margin-top:14px">前 3 条预览</div>' +
      d.questions.slice(0, 3).map(function (q, i) {
        return '<div class="note small"><b>#' + (i + 1) + '</b> ' + U.esc(U.trunc(D.blocksText(q.blocks, 200) || U.text(q.text), 150)) + '</div>';
      }).join('');
    if (issues.length) h += '<div class="card-title" style="margin-top:14px">校验前 8 条</div>' + P.table(['行', '字段', '类型', '说明', '级别'],
      issues.slice(0, 8).map(function (x) { return [x.row, x.field, x.type, x.msg, x.sev]; }));
    h += '<div class="row" style="margin-top:14px"><label class="field">新科目名称<input type="text" id="import-name" value="' +
      U.attr(d.name || '导入科目') + '"></label><button class="btn primary" data-act="import-save">导入为本地科目并切换</button></div>' +
      '<div class="note small">导入结果保存在当前浏览器（localStorage），不会写进 GitHub 仓库；换设备不同步。想让所有设备都有，把 questions.json / outline.json 提交到仓库。</div>';
    return h;
  }
  P.register('importdata', {
    title: '资料数据导入',
    render: function (ctx) {
      var custom = S.customSubjects();
      return P.head('资料数据导入', 'JSON / CSV 导入 → 归一预览 → 按 schema 校验 → 生成浏览器本地科目；字段全部可选、未知字段原样保留。') +
        P.card('选择文件', '<div class="row"><input type="file" id="import-file" accept=".json,.csv,.txt,application/json,text/csv">' +
          '<button class="btn sm" data-act="go-page" data-pid="templates">查看模板与规范</button></div>' +
          '<div class="card-title" style="margin-top:14px">或直接粘贴内容</div>' +
          '<textarea id="import-text" rows="5" placeholder=\'[{"year":2019,"type":"简答","text":"……","kp":"……"}]\'></textarea>' +
          '<div class="row tight" style="margin-top:8px"><button class="btn primary sm" data-act="import-parse">解析并预览</button>' +
          '<button class="btn sm" data-act="import-clear">清空</button></div>') +
        P.card('预览与校验', '<div id="import-preview">' + importPreview(ctx) + '</div>') +
        P.card('本机已导入的科目', custom.length ? P.table(['科目', '条目数', '创建时间', '操作'], custom.map(function (x) {
          return [x.name, (x.questions || []).length, new Date(x.createdAt || Date.now()).toLocaleString('zh-CN'),
            { html: '<button class="btn sm" data-act="use-custom" data-id="' + U.attr(x.id) + '">切换</button> ' +
              '<button class="btn sm danger" data-act="delete-custom" data-id="' + U.attr(x.id) + '">删除</button>' }];
        })) + '<div class="row tight" style="margin-top:10px"><button class="btn sm danger" data-act="clear-custom">清空全部本地科目</button></div>'
          : '<div class="note small">还没有导入过科目。</div>') +
        P.card('导入日志', (S.s.importLogs || []).length ? P.table(['时间', '文件名', '格式', '条数'],
          S.s.importLogs.map(function (x) { return [new Date(x.at).toLocaleString('zh-CN'), x.name, x.format, x.count]; }))
          : '<div class="note small">暂无导入记录。</div>');
    },
    mount: function (root, ctx) {
      var f = U.el('#import-file', root);
      if (f) f.addEventListener('change', function () {
        var file = f.files && f.files[0]; if (!file) return;
        var r = new FileReader();
        r.onload = function () { U.el('#import-text').value = String(r.result); parse(String(r.result), file.name); };
        r.readAsText(file, 'UTF-8');
      });
    }
  });
  function parse(text, name) {
    try {
      var d = D.parseImport(text, name);
      d.name = (name || '导入科目').replace(/\.(json|csv|txt)$/i, '').slice(0, 28) || '导入科目';
      P._import = d;
      U.el('#import-preview').innerHTML = importPreview(JX.app.ctx);
      U.toast('解析成功：' + d.questions.length + ' 条');
    } catch (e) { U.toast('解析失败：' + e.message); }
  }

  /* ------------------------------------------------------------ 11. 模板与规范 */
  P.register('templates', {
    title: '模板与规范',
    render: function (ctx) {
      var key = S.s.docKey || 'data';
      var list = '<div class="doc-list"><div class="dl-label">规范文档</div>' + DOCS.map(function (d) {
        return '<button data-act="doc-open" data-kind="doc" data-key="' + d.key + '" data-file="' + U.attr(d.file) + '"' +
          (key === d.key ? ' class="active"' : '') + '>' + U.esc(d.title) + '</button>';
      }).join('') + '<div class="dl-label">模板文件</div>' + TEMPLATES.map(function (t) {
        return '<button data-act="doc-open" data-kind="tpl" data-key="tpl:' + t.file + '" data-file="' + U.attr(t.file) + '"' +
          (key === 'tpl:' + t.file ? ' class="active"' : '') + '>' + U.esc(t.title) + '</button>';
      }).join('') + '</div>';
      return P.head('模板与规范', '正文唯一来源是仓库里的 docs/*.md 与 data/templates/*，页面不复制正文；可复制全文、下载 .md、打开原文。') +
        '<div class="doc-layout"><section class="card"><div class="card-title">文档目录</div>' + list + '</section>' +
        '<section class="card"><div class="row tight" style="margin-bottom:10px"><span class="small muted" id="doc-path">docs/</span>' +
        '<button class="btn sm right" data-act="doc-copy">复制全文</button>' +
        '<button class="btn sm" data-act="doc-download">下载文件</button>' +
        '<button class="btn sm" data-act="doc-raw">打开原文</button></div>' +
        '<div class="markdown" id="doc-body"><div class="loading"><p>正在读取文档…</p></div></div></section></div>';
    },
    mount: function (root, ctx) { loadDoc(S.s.docKey || 'data', root); }
  });
  function currentDoc() {
    var key = S.s.docKey || 'data';
    if (key.indexOf('tpl:') === 0) return { file: key.slice(4), path: 'data/templates/', kind: 'tpl', title: key.slice(4) };
    var d = DOCS.filter(function (x) { return x.key === key; })[0] || DOCS[0];
    return { file: d.file, path: 'docs/', kind: 'doc', title: d.title };
  }
  function loadDoc(key, root) {
    var doc = currentDoc(), body = U.el('#doc-body', root) || U.el('#doc-body');
    if (!body) return;
    body.innerHTML = '<div class="loading"><p>正在读取文档…</p></div>';
    var path = U.el('#doc-path'); if (path) path.textContent = doc.path + doc.file;
    D.fetchText(doc.path + doc.file).then(function (txt) {
      P._docText = txt;
      body.innerHTML = doc.kind === 'doc' ? U.md(txt) : '<pre><code>' + U.esc(txt) + '</code></pre>';
    }).catch(function (e) { body.innerHTML = '<div class="note warn">读取失败：' + U.esc(e.message) + '</div>'; });
  }

  /* ------------------------------------------------------------ 12. 数据校验日志 */
  P.register('validate', {
    title: '数据校验日志',
    render: function (ctx) {
      var issues = D.validate(ctx.qs, ctx.outline);
      var errs = issues.filter(function (x) { return x.sev === 'error'; });
      var warns = issues.filter(function (x) { return x.sev === 'warning'; });
      return P.head('数据校验日志', '按 core/schema.py 的规则逐条体检：主体缺失、字段类型、受控枚举、大纲外考点、重复题号、结构化块。') +
        '<div class="grid kpis" style="margin-bottom:14px">' +
        [['检查条目', ctx.qs.length, '条'], ['error', errs.length, '条'], ['warning', warns.length, '条'], ['通过', ctx.qs.length - issues.length, '条（按涉及行数估算）']].map(function (x) {
          return '<div class="kpi"><div class="k-label">' + x[0] + '</div><div class="k-value">' + x[1] + '<small>' + U.esc(x[2]) + '</small></div></div>';
        }).join('') + '</div>' +
        P.card('逐条结果 <span class="sub">点行号打开题目详情</span>',
          (issues.length ? P.table(['行', '级别', '字段', '类型', '说明'], issues.map(function (x) {
            return [{ html: '<button class="linklike" data-act="validate-row" data-i="' + (x.row - 1) + '">#' + x.row + '</button>' },
              { html: '<span class="tag ' + (x.sev === 'error' ? 'bad' : 'warn') + '">' + x.sev + '</span>' }, x.field, x.type, x.msg];
          })) : '<div class="note info">全部条目通过校验，没有 error / warning。</div>') +
          '<div class="row tight" style="margin-top:10px"><button class="btn sm" data-act="validate-export">导出日志 CSV</button></div>');
    }
  });

  /* ------------------------------------------------------------ 13. 修改记录 */
  P.register('editlog', {
    title: '修改记录',
    render: function (ctx) {
      var list = S.editList(ctx.sub.id);
      var rows = list.map(function (e) {
        var q = ctx.qs[e.index], b = (e.data.before || {});
        return [{ html: '<button class="linklike" data-act="open-q" data-i="' + e.index + '">#' + (e.index + 1) + '</button>' },
          new Date(e.data.at).toLocaleString('zh-CN'),
          U.trunc(U.text(b.text) || B.summary(ctx.sub.questions[e.index] || {}, 40), 28),
          U.trunc(U.text((e.data.values || {}).text), 28),
          { html: '<button class="btn sm" data-act="editlog-reset" data-key="' + U.attr(e.key) + '">重置</button>' }];
      });
      return P.head('修改记录', '桌面版 edits.json 的网页等价物：源数据只读，用户改动单独存一层，可前后对照、单条重置、批量清空。') +
        '<div class="note info">这些修改只保存在当前浏览器，不会写回 GitHub 仓库的数据文件；换设备不同步。</div>' +
        P.card('本地修改 <span class="sub">' + list.length + ' 条</span>',
          P.table(['条目', '时间', '修改前（题干）', '修改后（题干）', '操作'], rows) +
          '<div class="row tight" style="margin-top:10px"><button class="btn sm danger" data-act="editlog-clear">清空当前科目的修改</button>' +
          '<button class="btn sm" data-act="editlog-export">导出修改层 JSON</button></div>');
    }
  });

  /* ------------------------------------------------------------ 14. 考点清单导出 */
  P.register('export', {
    title: '考点清单导出',
    render: function (ctx) {
      var wk = A.weightedKp(ctx.qs), grade = A.gradeClassification(wk);
      return P.head('考点清单导出', '带分级与权重的考点清单，可导出 CSV / JSON；也可导出完整条目或科目大纲。') +
        P.card('清单预览 <span class="sub">共 ' + wk.length + ' 个考点</span>',
          P.table(['考点', '章节', '次数', '累计分值', '分级', '年份'], wk.slice(0, 60).map(function (x) {
            return [x.kp, x.chapter, x.count, U.fmt(x.weight), grade[x.key], x.years.join('、')];
          }), { num: [2, 3] })) +
        P.card('导出文件', '<div class="row tight">' +
          '<button class="btn sm primary" data-act="export-kp" data-fmt="csv">考点清单 CSV</button>' +
          '<button class="btn sm" data-act="export-kp" data-fmt="json">考点清单 JSON</button>' +
          '<button class="btn sm" data-act="export-questions">全部条目 JSON</button>' +
          '<button class="btn sm" data-act="export-outline">科目大纲 JSON</button></div>' +
          '<div class="note small">导出由浏览器直接生成文件，不经过任何服务器。</div>') +
        P.card('本机学习数据 <span class="sub">收藏 / 错题 / 笔记 / 修改层 / 复习 / 练习</span>',
          '<div class="row tight"><button class="btn sm primary" data-act="backup-download">导出全部本地数据 (.json)</button>' +
          '<button class="btn sm" data-act="go-page" data-pid="settings">数据保险与恢复</button></div>' +
          '<div class="note small">这是你自己的学习痕迹，不属于仓库数据；换设备或清浏览器数据前请先导出。</div>');
    }
  });

  /* ------------------------------------------------------------ 15. 社区 */
  P.register('community', {
    title: '题库与扩展市场',
    render: function (ctx) {
      var data = P._community, type = S.s.params.communityType || '';
      if (!data) return P.head('题库与扩展市场', '本机源的题库 / 插件 / 脚本 / 工具清单（只读）。') +
        '<div class="loading"><p>正在读取社区清单…</p></div>';
      var entries = data.entries || [], types = U.uniq(entries.map(function (x) { return x.type; }));
      var shown = type ? entries.filter(function (x) { return x.type === type; }) : entries;
      var openId = S.s.params.communityId || '';
      var open = shown.filter(function (x) { return x.id === openId; })[0];
      var typeName = { plugin: '插件', script: '脚本', questions: '题库', tool: '工具', bundle: '合集' };
      return P.head('题库与扩展市场', '本机源清单：作者、声明、权限、文件指纹都能查；网页版只读，下载安装请在桌面版进行。') +
        '<div class="row tight" style="margin-bottom:12px"><button class="btn sm' + (!type ? ' primary' : '') + '" data-act="community-filter" data-t="">全部 ' + entries.length + '</button>' +
        types.map(function (t) {
          return '<button class="btn sm' + (type === t ? ' primary' : '') + '" data-act="community-filter" data-t="' + U.attr(t) + '">' +
            U.esc(typeName[t] || t) + ' ' + entries.filter(function (x) { return x.type === t; }).length + '</button>';
        }).join('') + '</div>' +
        '<div class="grid two"><section class="card"><div class="card-title">条目 <span class="sub">' + U.esc(data.name || '本机源') + '</span></div>' +
        shown.map(function (x) {
          return '<div class="q-item" data-act="community-open" data-id="' + U.attr(x.id) + '"><div class="grow">' +
            '<div class="q-meta"><span class="tag blue">' + U.esc(typeName[x.type] || x.type) + '</span>' +
            '<span class="tag">v' + U.esc(x.version) + '</span>' + (x.license ? '<span class="tag">' + U.esc(x.license) + '</span>' : '') + '</div>' +
            '<div class="q-text">' + U.esc(x.name) + '</div></div></div>';
        }).join('') + '</section>' +
        '<section class="card"><div class="card-title">详情</div>' + (open ?
          '<div class="row tight" style="margin-bottom:10px"><span class="tag blue">' + U.esc(typeName[open.type] || open.type) + '</span>' +
          '<span class="tag">' + U.esc(open.author || '未署作者') + '</span><span class="tag">' + U.esc(open.published_at || '') + '</span></div>' +
          '<p><b>' + U.esc(open.name) + '</b></p><p class="small muted">' + U.esc(open.description || '') + '</p>' +
          '<div class="note small"><b>作者声明</b><br>' + U.esc(open.declaration || '（无）') + '</div>' +
          '<div class="row tight">' + (open.permissions || []).map(function (p) { return '<span class="tag">' + U.esc(p) + '</span>'; }).join('') + '</div>' +
          '<div class="note small mono">sha256: ' + U.esc(open.sha256) + '</div>' +
          (open.notes ? '<div class="note warn small">' + U.esc(open.notes) + '</div>' : '') +
          '<div class="note small">包文件：' + U.esc(open.file) + '（' + U.fmt((open.size || 0) / 1024) + ' KB）· 静态网页不执行安装。</div>'
          : '<div class="note">点左侧条目查看作者声明、权限与哈希。</div>') + '</section></div>';
    },
    mount: function (root, ctx) {
      if (P._community) return;
      D.fetchJSON('data/community-index.json').then(function (d) {
        P._community = d; if (JX.app.pageId() === 'community') JX.app.rerender();
      }).catch(function (e) { var n = U.el('#content .loading'); if (n) n.innerHTML = '<p>读取失败：' + U.esc(e.message) + '</p>'; });
    }
  });

  /* ------------------------------------------------------------ 16. AI 中心 */
  P.register('aicenter', {
    title: 'AI 中心',
    render: function (ctx) {
      var sid = ctx.sub.id, prefix = sid + ':';
      var fav = Object.keys(S.s.favorites).filter(function (k) { return k.indexOf(prefix) === 0; }).length;
      var wrong = Object.keys(S.s.wrongs).filter(function (k) { return k.indexOf(prefix) === 0; }).length;
      var notes = Object.keys(S.s.notes).filter(function (k) { return k.indexOf(prefix) === 0; }).length;
      var edits = S.editList(sid).length;
      return P.head('AI 中心', '离线学习报告与本机学习痕迹；在线对话、联网找题、语音与截图是桌面版本机能力，网页版不提供。') +
        '<div class="note warn">静态网页没有服务端与模型密钥，无法调用在线 AI。这里保留「学习记录 / 报告 / 归档」的本地等价能力，数据不上传。</div>' +
        '<div class="grid kpis" style="margin-bottom:14px">' +
        [['收藏', fav], ['错题', wrong], ['笔记', notes], ['本地修改', edits]].map(function (x) {
          return '<div class="kpi"><div class="k-label">' + x[0] + '</div><div class="k-value">' + x[1] + '<small>条</small></div>' +
            '<div class="k-hint">只存当前浏览器</div></div>';
        }).join('') + '</div>' +
        P.card('离线学习报告 <span class="sub">规则生成，不联网、不含题目正文</span>',
          '<div class="row tight"><button class="btn sm primary" data-act="ai-report">生成报告</button>' +
          '<button class="btn sm" data-act="ai-report-download">下载 .md</button>' +
          '<button class="btn sm" data-act="go-page" data-pid="related">去找相似题</button></div>' +
          '<div class="markdown" id="ai-report-body" style="margin-top:12px"><div class="note">点「生成报告」，按收藏、错题、笔记与考点权重汇总一份可下载的 Markdown。</div></div>') +
        P.card('能力边界', P.table(['能力', '桌面版', '网页版', '原因'], [
          ['在线 AI 问答 / 流式输出', '支持', '不支持', '需要本机配置与模型密钥'],
          ['AI 生成变式题 / function calling', '支持', '不支持', '静态网页无服务端'],
          ['联网找题（本地爬虫）', '支持', '不支持', '浏览器跨域与 robots 限制'],
          ['语音听写 / 截图提问', '支持', '不支持', '依赖本机录音与屏幕捕获'],
          ['本地相似题（3-gram）', '支持（脚本）', '支持', '纯前端计算'],
          ['学习报告 / 记录归档', '支持', '支持（本地）', '规则生成，无隐私风险']
        ]));
    }
  });

  /* ------------------------------------------------------------ 17. 设置（含 8 个分节） */
  P.register('settings', {
    title: '设置',
    render: function (ctx) {
      var tab = S.s.params.settingsTab || 'general';
      var tabs = '<div class="row tight" style="margin-bottom:14px">' + SETTINGS_TABS.map(function (t) {
        return '<button class="btn sm' + (tab === t[0] ? ' primary' : '') + '" data-act="settings-tab" data-t="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div>';
      var body = '';
      if (tab === 'general') {
        var seg = function (act, items, cur) {
          return '<div class="seg">' + items.map(function (x) {
            return '<button data-act="' + act + '" data-v="' + U.attr(x[0]) + '"' + (String(cur) === String(x[0]) ? ' class="active"' : '') + '>' + U.esc(x[1]) + '</button>';
          }).join('') + '</div>';
        };
        body = P.card('外观与阅读',
          '<div class="setting-row"><div>主题<div class="sr-desc">浅色 / 深色，跟随系统</div></div>' +
          seg('set-theme', [['light', '浅色'], ['dark', '深色'], ['auto', '跟随系统']], S.s.theme) + '</div>' +
          '<div class="setting-row"><div>字号<div class="sr-desc">手机上也生效</div></div>' +
          seg('set-font', [[0, '小'], [1, '标准'], [2, '大']], S.s.fontScale) + '</div>' +
          '<div class="setting-row"><div>答案揭晓<div class="sr-desc">题目详情里的参考答案</div></div>' +
          seg('set-answer', [['show', '默认展开'], ['click', '点击揭晓']], S.s.answerMode) + '</div>' +
          '<div class="setting-row"><div>排行榜条数<div class="sr-desc">考频 / 排行显示的条数</div></div>' +
          seg('set-topn', [[10, '10'], [15, '15'], [20, '20'], [30, '30']], S.s.topN) + '</div>');
      } else if (tab === 'subject') {
        var custom = S.customSubjects();
        body = P.card('科目', '<div class="setting-row"><div>当前科目</div><b>' + U.esc(ctx.sub.name) + '</b></div>' +
          '<div class="setting-row"><div>仓库内置科目</div><span class="tag">' + (D.builtin || []).length + ' 个</span></div>' +
          '<div class="setting-row"><div>浏览器本地科目</div><span class="tag">' + custom.length + ' 个</span></div>' +
          (custom.length ? P.table(['科目', '条目', '操作'], custom.map(function (x) {
            return [x.name, (x.questions || []).length,
              { html: '<button class="btn sm danger" data-act="delete-custom" data-id="' + U.attr(x.id) + '">删除</button>' }];
          })) : '') +
          '<div class="note small">数据目录：仓库 <code>data/subjects/&lt;科目 id&gt;/</code>。网页版只读仓库数据；新增科目走「资料数据导入」，存本机浏览器。</div>') +
          P.card('本地数据', '<div class="row tight"><button class="btn sm" data-act="diag-tab">运行自检</button>' +
            '<button class="btn sm danger" data-act="reset-all">清空所有本机数据（收藏 / 笔记 / 错题 / 修改 / 导入科目）</button></div>' +
            '<div class="note small">此操作只清浏览器 localStorage，不影响 GitHub 仓库里的任何数据。</div>');
      } else if (tab === 'backup') {
        body = P.card('一键备份 / 恢复',
          '<div class="note info small">收藏、错题、笔记、修改层、复习卡与练习记录只存在这台设备的浏览器里，' +
          '不会上传到仓库或任何服务器。清理浏览器数据、换手机、或 iOS Safari 长期不访问都可能让记录消失——请定期导出备份。</div>' +
          '<div class="row tight"><button class="btn primary sm" data-act="backup-download">导出全部本地数据 (.json)</button>' +
          '<button class="btn sm" data-act="backup-pick">选择备份文件恢复</button>' +
          '<label class="field" style="min-width:170px">恢复方式<select id="backup-mode">' +
          '<option value="merge">合并（保留本机新增）</option><option value="replace">覆盖（用备份替换）</option></select></label>' +
          '<input type="file" id="backup-file" accept=".json,application/json" data-act="backup-import" style="display:none"></div>' +
          '<div class="note small">备份文件含 <code>app / version / exportedAt / state</code>；恢复时会校验来源与版本，合并模式对集合取并集、练习记录按「时间+条目」去重。</div>') +
          P.card('存储状态 <span class="sub">持久化 / 配额 / 镜像</span>',
            '<div id="backup-status" class="note small">正在读取存储状态…</div>' +
            '<div class="row tight"><button class="btn sm" data-act="backup-persist">申请持久化存储</button>' +
            '<button class="btn sm" data-act="backup-mirror">立即写入镜像</button></div>') +
          P.card('数据放在哪里', P.table(['层', '用途', '被清理时'], [
            ['localStorage', '主状态（设置、收藏、错题、笔记、编辑层、复习、练习）', '清「站点数据」会丢'],
            ['IndexedDB 镜像', 'localStorage 被清但镜像还在时，下次打开自动找回', '清站点数据通常会一起清'],
            ['Service Worker 缓存', '离线打开网页所需的代码与题目 JSON', '清缓存后首次需联网'],
            ['导出的 .json 文件', '由你自己保管的真正备份，可跨设备迁移', '只有删除文件才会丢']
          ]));
      } else if (tab === 'plugins' || tab === 'scripts') {
        var ext = P._extensions;
        if (!ext) body = '<div class="loading"><p>正在读取扩展清单…</p></div>';
        else {
          var rows = (tab === 'plugins' ? ext.plugins : ext.scripts).map(function (x) {
            return tab === 'plugins' ? [x.name, x.version, (x.permissions || []).join('、'), x.author, x.description] :
              [x.title, x.group, (x.params || []).map(function (p) { return p[0]; }).join('、'), x.description];
          });
          body = P.card((tab === 'plugins' ? '模块与插件' : '脚本工具') + ' <span class="sub">' + rows.length + ' 项 · 只读清单</span>',
            '<div class="note warn small">这些是桌面版 <code>plugins/*.py</code> 的清单。浏览器不会执行 Python 插件或脚本；这里只展示名称、权限与用途。' +
            '代码类导入在桌面版会走 AST 静态安全审核。</div>' +
            P.table(tab === 'plugins' ? ['名称', '版本', '权限', '作者', '说明'] : ['标题', '分组', '参数', '说明'], rows));
        }
      } else if (tab === 'symbols') {
        var sy = P._symbols, q = (S.s.params.symbolQuery || '').toLowerCase();
        if (!sy) body = '<div class="loading"><p>正在读取符号库…</p></div>';
        else {
          var groups = (sy.groups || []).map(function (g) {
            var list = (g.symbols || []).filter(function (x) {
              return !q || (String(x.text) + x.name + (x.aliases || []).join('') + (x.keywords || []).join('')).toLowerCase().indexOf(q) >= 0;
            });
            if (!list.length) return '';
            return '<div class="card-title" style="margin-top:12px">' + U.esc(g.name) + ' <span class="sub">' + list.length + ' 个</span></div>' +
              '<div class="symbol-grid">' + list.map(function (x) {
                return '<button data-act="symbol-copy" data-s="' + U.attr(x.text) + '" title="' + U.esc(x.name + (x.latex ? ' · ' + x.latex : '')) + '">' + U.esc(x.text) + '</button>';
              }).join('') + '</div>';
          }).join('');
          body = P.card('符号库 <span class="sub">点符号复制到剪贴板</span>',
            '<input type="search" id="symbol-search" value="' + U.attr(S.s.params.symbolQuery || '') + '" placeholder="搜索名称 / 别名 / LaTeX，例如 alpha、求和">' +
            '<div class="small muted" style="margin-top:8px">最近使用：' + (S.s.recentSymbols || []).map(function (s) {
              return '<button class="btn sm" data-act="symbol-copy" data-s="' + U.attr(s) + '">' + U.esc(s) + '</button>';
            }).join(' ') + '</div>' + (groups || '<div class="note">没有匹配的符号。</div>'));
        }
      } else if (tab === 'help') {
        body = P.card('帮助中心', '<div class="markdown" id="help-md"><div class="loading"><p>正在读取帮助文档…</p></div></div>') +
          P.card('快速入口', '<div class="row tight">' +
            '<button class="btn sm" data-act="go-page" data-pid="browse">章节浏览</button>' +
            '<button class="btn sm" data-act="go-page" data-pid="search">检索筛选</button>' +
            '<button class="btn sm" data-act="go-page" data-pid="report">可视化报表</button>' +
            '<button class="btn sm" data-act="go-page" data-pid="templates">全部规范文档</button></div>') +
          P.card('键盘快捷键 <span class="sub">桌面 / 平板外接键盘可用</span>', P.table(['按键', '作用'], [
            ['/', '打开检索筛选并聚焦关键词（按 ? 可回到本页）'],
            ['?', '打开帮助中心（本页）'],
            ['Esc', '关闭题目详情 / 侧边导航'],
            ['空格', '复习计划、练习模式里揭晓答案；已揭晓时跳到下一题'],
            ['1 / 2 / 3', '复习自评：忘记 / 模糊 / 记得'],
            ['1 / 3', '练习自评：不会 / 会'],
            ['→', '复习、练习里跳过当前题'],
            ['Enter', '聚焦在题目条目上时打开详情']
          ]));
      } else if (tab === 'diag') {
        var used = 0; try { used = (localStorage.getItem('jingxi.web.v1') || '').length; } catch (e) {}
        var prof = V.profile(ctx.qs, ctx.hints);
        body = P.card('本机状态', P.table(['项', '值'], [
          ['当前科目', ctx.sub.name], ['条目数', ctx.qs.length], ['识别维度数', Object.keys(prof.dims).length],
          ['有分值维度', prof.has_score ? '是' : '否'], ['浏览器本地数据', U.fmt(used / 1024) + ' KB'],
          ['主题 / 字号', S.s.theme + ' / ' + S.s.fontScale], ['渲染方式', '纯 SVG + 原生 JS，无外部 CDN']
        ])) + P.card('一键自检', '<div class="row tight"><button class="btn sm primary" data-act="self-check">运行自检</button></div>' +
          '<div id="self-check-out" class="note small">检查数据加载、维度发现、图表选型、导出与本地存储。</div>');
      } else {
        body = P.card('关于', '<p><b>鲸析 · 网页版</b></p>' +
          '<p class="small muted">桌面版（PySide6）的纯前端复刻，用于手机 / 平板 / 电脑浏览器。' +
          '科目、年份、题型、章节、考点全部运行时从数据生成，不绑定任何具体科目。</p>' +
          P.table(['项', '说明'], [
            ['技术栈', '原生 HTML / CSS / JavaScript，零依赖、零构建'],
            ['图表', '纯 SVG 自绘，可导出 PNG / SVG / HTML 报表'],
            ['数据与计算', '全部在浏览器本地，不上传、不请求第三方'],
            ['离线', 'Service Worker 缓存首屏资源，可添加到主屏幕'],
            ['桌面版能力', 'Python 插件 / 脚本、在线 AI、语音、截图需要本机环境，网页版只读展示']
          ]));
      }
      return P.head('设置', '设置分为 9 组：通用 / 科目与数据 / 数据保险 / 插件 / 脚本 / 符号库 / 帮助 / 诊断 / 关于。按 ? 可直接回到帮助中心。') + tabs + body;
    },
    mount: function (root, ctx) {
      var tab = S.s.params.settingsTab || 'general';
      if (tab === 'plugins' || tab === 'scripts') {
        var load = function (d) { P._extensions = d; if (JX.app.pageId() === 'settings') JX.app.rerender(); };
        if (P._extensions) return;
        D.fetchJSON('data/extensions.json').then(load).catch(function (e) { U.toast('扩展清单读取失败：' + e.message); });
      }
      if (tab === 'symbols') {
        if (!P._symbols) D.fetchJSON('data/symbols.json').then(function (d) {
          P._symbols = d; if (JX.app.pageId() === 'settings') JX.app.rerender();
        }).catch(function (e) { U.toast('符号库读取失败：' + e.message); });
        var inp = U.el('#symbol-search', root);
        if (inp) inp.addEventListener('input', U.debounce(function () {
          S.s.params.symbolQuery = inp.value; S.save(); JX.app.rerender(false);
          var n = U.el('#symbol-search'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
        }, 260));
      }
      if (tab === 'help') D.fetchText('docs/网页版使用说明.md').then(function (t) {
        var n = U.el('#help-md'); if (n) n.innerHTML = U.md(t);
      }).catch(function (e) { var n = U.el('#help-md'); if (n) n.innerHTML = '<div class="note warn">' + U.esc(e.message) + '</div>'; });
      if (tab === 'backup' && JX.backup) JX.backup.status().then(function (st) {
        var n = U.el('#backup-status', root); if (!n) return;
        n.innerHTML = [
          '持久化授权：' + (st.persisted ? '已获得（浏览器不会自动清理本站数据）' : '未获得（建议定期导出备份）'),
          '主状态占用：' + U.fmt(st.localBytes / 1024) + ' KB · 状态字段 ' + st.keys + ' 个',
          '浏览器配额：已用 ' + U.fmt(st.used / 1048576) + ' MB / 上限 ' + U.fmt(st.quota / 1048576) + ' MB',
          'IndexedDB 镜像：' + (st.idb ? '可用' : '当前浏览器不支持') + ' · 多标签同步：' + (st.channel ? '已开启' : '不支持')
        ].map(function (x) { return '<div>' + U.esc(x) + '</div>'; }).join('');
      }).catch(function (e) {
        var n = U.el('#backup-status', root); if (n) n.textContent = '读取失败：' + e.message;
      });
    }
  });

  /* ------------------------------------------------------------ 数据页动作 */
  JX.on('outline-export', function (p) {
    var ctx = JX.app.ctx, stats = A.chapterStats(ctx.qs, ctx.outline);
    if (p.fmt === 'json') U.download('鲸析-科目大纲.json', JSON.stringify(ctx.outline, null, 2), 'application/json;charset=utf-8');
    else U.download('鲸析-章节统计.csv', U.toCSV(stats.map(function (x) {
      return { 章节: x.chapter, 题量: x.count, 题型分布: Object.keys(x.types).map(function (k) { return k + ' ' + x.types[k]; }).join('、'), 平均难度: x.difficulty, 核心考点: x.core, 代表题: x.sample };
    })), 'text/csv;charset=utf-8');
    U.toast('已导出');
  });
  JX.on('import-parse', function () { parse(U.el('#import-text').value, '粘贴内容.json'); });
  JX.on('import-clear', function () { P._import = null; U.el('#import-text').value = ''; U.el('#import-preview').innerHTML = importPreview(JX.app.ctx); });
  JX.on('import-save', function () {
    var d = P._import; if (!d || !d.questions.length) { U.toast('先解析一份数据'); return; }
    var nameEl = U.el('#import-name'), name = (nameEl && nameEl.value.trim()) || d.name;
    var id = D.subjectId(name);
    try {
      S.addCustom({ id: id, name: name, questions: d.questions, outline: d.outline || { books: [] }, hints: {}, createdAt: Date.now() });
      S.logImport({ at: Date.now(), name: name + '.' + d.format.toLowerCase(), format: d.format, count: d.questions.length });
      JX.app.switchSubject(id); U.toast('已导入并切换到「' + name + '」');
    } catch (e) { U.toast('保存失败（可能是本地空间不足）：' + e.message); }
  });
  JX.on('use-custom', function (p) { JX.app.switchSubject(p.id); });
  JX.on('delete-custom', function (p) { S.removeCustom(p.id); JX.app.rerender(); U.toast('已删除本地科目'); });
  JX.on('clear-custom', function () {
    if (!confirm('确定清空全部本地导入的科目？此操作不可撤销。')) return;
    S.customSubjects().forEach(function (x) { S.removeCustom(x.id); }); JX.app.rerender(); U.toast('已清空');
  });
  JX.on('doc-open', function (p) { S.set('docKey', p.key); JX.app.rerender(); });
  JX.on('doc-copy', function () { U.copy(P._docText || ''); });
  JX.on('doc-download', function () { var d = currentDoc(); U.download(d.file, P._docText || '', 'text/plain;charset=utf-8'); });
  JX.on('doc-raw', function () { var d = currentDoc(); window.open(d.path + d.file, '_blank', 'noopener'); });
  JX.on('validate-row', function (p) { B.open(Number(p.i)); });
  JX.on('validate-export', function () {
    var ctx = JX.app.ctx, issues = D.validate(ctx.qs, ctx.outline);
    U.download('鲸析-校验日志.csv', U.toCSV(issues.map(function (x) {
      return { 行: x.row, 级别: x.sev, 字段: x.field, 类型: x.type, 说明: x.msg };
    })), 'text/csv;charset=utf-8');
  });
  JX.on('editlog-reset', function (p) { S.resetEdit(p.key); D.refreshEffective(); JX.app.rerender(); U.toast('已重置'); });
  JX.on('editlog-clear', function () {
    if (!confirm('清空当前科目的全部本地修改？')) return;
    S.clearEdits(JX.app.ctx.sub.id); D.refreshEffective(); JX.app.rerender(); U.toast('已清空');
  });
  JX.on('editlog-export', function () {
    U.download('鲸析-修改层.json', JSON.stringify(S.s.edits, null, 2), 'application/json;charset=utf-8');
  });
  JX.on('export-kp', function (p) {
    var ctx = JX.app.ctx, wk = A.weightedKp(ctx.qs), g = A.gradeClassification(wk);
    var rows = wk.map(function (x) { return { 考点: x.kp, 章节: x.chapter, 教材: x.book, 次数: x.count, 累计分值: x.weight, 分级: g[x.key], 年份: x.years.join('、') }; });
    if (p.fmt === 'json') U.download('鲸析-考点清单.json', JSON.stringify(rows, null, 2), 'application/json;charset=utf-8');
    else U.download('鲸析-考点清单.csv', U.toCSV(rows), 'text/csv;charset=utf-8');
  });
  JX.on('export-questions', function () {
    var ctx = JX.app.ctx;
    U.download('鲸析-全部条目.json', JSON.stringify(ctx.sub.questions, null, 2), 'application/json;charset=utf-8');
  });
  JX.on('export-outline', function () {
    U.download('鲸析-科目大纲.json', JSON.stringify(JX.app.ctx.outline, null, 2), 'application/json;charset=utf-8');
  });
  JX.on('community-filter', function (p) { S.s.params.communityType = p.t; S.s.params.communityId = ''; S.save(); JX.app.rerender(); });
  JX.on('community-open', function (p) { S.s.params.communityId = p.id; S.save(); JX.app.rerender(); });
  JX.on('ai-report', function () {
    var md = A.learningReport(JX.app.ctx.sub.name); P._report = md;
    var n = U.el('#ai-report-body'); if (n) n.innerHTML = U.md(md);
    U.toast('报告已生成（未联网）');
  });
  JX.on('ai-report-download', function () {
    var md = P._report || A.learningReport(JX.app.ctx.sub.name);
    U.download('鲸析-学习报告.md', md, 'text/markdown;charset=utf-8');
  });
  JX.on('settings-tab', function (p) { S.s.params.settingsTab = p.t; S.save(); JX.app.rerender(); });
  JX.on('diag-tab', function () { S.s.params.settingsTab = 'diag'; S.save(); JX.app.rerender(); });
  JX.on('set-theme', function (p) { JX.app.setTheme(p.v); JX.app.rerender(); });
  JX.on('set-font', function (p) { S.set('fontScale', Number(p.v)); JX.app.applyPrefs(); JX.app.rerender(); });
  JX.on('set-answer', function (p) { S.set('answerMode', p.v); U.toast('答案揭晓方式已更新'); JX.app.rerender(); });
  JX.on('set-topn', function (p) { S.set('topN', Number(p.v)); U.toast('排行榜条数：' + p.v); JX.app.rerender(); });
  JX.on('symbol-copy', function (p) {
    U.copy(p.s);
    S.s.recentSymbols = [p.s].concat((S.s.recentSymbols || []).filter(function (x) { return x !== p.s; })).slice(0, 10);
    S.save();
  });
  JX.on('reset-all', function () {
    if (!confirm('确定清空本机全部收藏、错题、笔记、修改与导入科目？仓库数据不受影响，但本机记录不可恢复。')) return;
    S.resetAll();
  });
  JX.on('self-check', function () {
    var ctx = JX.app.ctx, out = [], ok = function (name, cond, detail) { out.push((cond ? '✅' : '⚠️') + ' ' + name + '：' + detail); };
    ok('数据加载', !!ctx.qs.length, ctx.qs.length + ' 条 / ' + ctx.sub.name);
    var prof = V.profile(ctx.qs, ctx.hints);
    ok('维度发现', Object.keys(prof.dims).length > 0, Object.keys(prof.dims).length + ' 个可用维度');
    var plan = V.plan(ctx.qs, ctx.outline, ctx.hints);
    ok('图表选型', plan.charts.length > 0, plan.charts.length + ' 张图 / ' + plan.skipped.length + ' 条跳过说明');
    ok('图表 SVG', /<svg/.test(JX.charts.render(plan.charts[0] || { kind: 'bar_h', data: [] })), '渲染器可用');
    ok('校验器', Array.isArray(D.validate(ctx.qs, ctx.outline)), D.validate(ctx.qs, ctx.outline).length + ' 条体检结果');
    var storage = true; try { localStorage.setItem('jx.test', '1'); localStorage.removeItem('jx.test'); } catch (e) { storage = false; }
    ok('本地存储', storage, storage ? '可写' : '被浏览器禁用');
    ok('离线缓存', 'serviceWorker' in navigator, 'serviceWorker' in navigator ? '支持' : '当前浏览器不支持');
    var n = U.el('#self-check-out'); if (n) n.innerHTML = out.map(function (x) { return '<div>' + U.esc(x) + '</div>'; }).join('');
  });
})(window.JX = window.JX || {});
