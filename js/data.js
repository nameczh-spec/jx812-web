/* 数据门面：科目加载、编辑层合并、维度元数据、校验、导入解析。
   科目/年份/题型/章节/考点全部来自数据，运行时动态生成，不写死任何具体科目。 */
(function (JX) {
  'use strict';
  var U = JX.util, S = JX.store, D = JX.data = {};

  /* 与桌面版 core/schema.py + core/viz.py 保持一致的元数据 */
  D.FIELD_SPEC = {
    year: ['年份', 'time'], type: ['题型', 'cat'], difficulty: ['难度', 'ordinal'],
    method: ['考法', 'cat'], form: ['命题形式', 'cat'], book: ['教材', 'cat'],
    chapter: ['章节', 'cat'], kp: ['考点', 'cat'], topic: ['主题', 'cat'],
    tags: ['标签', 'multi'], sec: ['大题', 'cat'], paper: ['试卷', 'cat'],
    score: ['分值', 'num'], page: ['页码', 'num']
  };
  D.IGNORE = ['text', 'answer', 'blocks', 'ablocks', 'kps', 'no', 'paper_std', 'paper_info',
    'id', 'uid', 'hash', 'created_at', 'updated_at', 'title', 'name', 'desc', 'description',
    'note', 'remark', 'summary', 'url', 'link', 'source', 'website', 'href', 'doi', 'isbn'];
  D.COMMON_LABELS = {
    type: '题型', category: '分类', tag: '标签', tags: '标签', topic: '主题', kp: '考点',
    chapter: '章节', book: '教材', difficulty: '难度', level: '层级', grade: '等级',
    year: '年份', date: '日期', month: '月份', subject: '科目', publisher: '来源机构',
    language: '语言', lang: '语言', author: '作者', sec: '大题', paper: '试卷',
    score: '分值', page: '页码', method: '考法', form: '命题形式', kind: '种类',
    status: '状态', stage: '阶段'
  };
  D.ORDERS = { difficulty: ['低', '中', '高'] };
  D.METHOD_CHOICES = ['记忆', '计算', '证明', '综合'];
  D.FORM_CHOICES = ['原题重考', '变式重考', '创新出题'];
  D.DIFFICULTY_LEVELS = ['低', '中', '高'];
  D.TYPE_CHOICES = ['简答', '论述', '计算', '选择', '填空', '判断', '名词解释', '辨析',
    '分析', '证明', '综合', '案例', '材料分析', '简答题', '论述题', '计算题'];
  D.BLOCK_TYPES = ['p', 'sub', 'tbl', 'img', 'cap'];

  var cache = {};
  D.current = null;

  function fetchJSON(path) {
    return fetch(path, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(path + ' → HTTP ' + r.status);
      return r.json();
    });
  }
  function fetchText(path) {
    return fetch(path, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(path + ' → HTTP ' + r.status);
      return r.text();
    });
  }
  D.fetchText = fetchText;
  D.fetchJSON = fetchJSON;

  D.init = function () {
    return fetchJSON('data/subjects.json').then(function (list) {
      D.builtin = (list || []).map(function (x) {
        return { id: x.subject_id, name: x.name, custom: false };
      });
      return D.subjects();
    }).catch(function (e) {
      throw new Error('读不到 data/subjects.json。请通过 GitHub Pages 网址或本地 HTTP 服务打开，' +
        '直接双击 index.html 会被浏览器跨域策略挡住。(' + e.message + ')');
    });
  };
  D.subjects = function () {
    return (D.builtin || []).concat(S.customSubjects().map(function (x) {
      return { id: x.id, name: x.name, custom: true };
    }));
  };
  D.meta = function (sid) {
    return D.subjects().filter(function (x) { return x.id === sid; })[0] ||
      { id: sid, name: sid, custom: false };
  };

  D.load = function (sid) {
    sid = sid || S.s.subject;
    if (cache[sid]) { D.current = cache[sid]; return Promise.resolve(cache[sid]); }
    var custom = S.customSubjects().filter(function (x) { return x.id === sid; })[0];
    var p;
    if (custom) p = Promise.resolve({ questions: custom.questions || [], outline: custom.outline || { books: [] }, hints: custom.hints || {} });
    else p = Promise.all([
      fetchJSON('data/subjects/' + sid + '/questions.json'),
      fetchJSON('data/subjects/' + sid + '/outline.json').catch(function () { return { books: [] }; }),
      fetchJSON('data/subjects/' + sid + '/viz.json').catch(function () { return {}; })
    ]).then(function (a) { return { questions: Array.isArray(a[0]) ? a[0] : (a[0].questions || []), outline: a[1], hints: a[2] }; });
    return p.then(function (raw) {
      var obj = { id: sid, name: D.meta(sid).name, custom: !!custom,
        questions: raw.questions || [], outline: raw.outline || { books: [] }, hints: raw.hints || {} };
      obj.effective = D.effective(sid, obj.questions);
      cache[sid] = obj; D.current = obj; return obj;
    });
  };
  D.invalidate = function (sid) { if (sid) delete cache[sid]; else cache = {}; };
  D.reload = function (sid) { D.invalidate(sid); return D.load(sid); };

  /* 编辑层叠加：源数据从不改写 */
  D.effective = function (sid, questions) {
    var edits = S.s.edits || {}, prefix = sid + ':';
    return (questions || []).map(function (q, i) {
      var e = edits[prefix + i];
      return e && e.values ? Object.assign({}, q, e.values) : q;
    });
  };
  D.refreshEffective = function () {
    if (!D.current) return;
    D.current.effective = D.effective(D.current.id, D.current.questions);
  };

  /* ------------------------------------------------------------ 条目语义 */
  D.score = function (q) { var n = parseFloat(q.score); return isFinite(n) ? n : 1; };
  D.kps = function (q) {
    var list = q.kps;
    if (Array.isArray(list) && list.length) return list.map(function (k) {
      return [k.book || q.book || '', k.chapter || q.chapter || '', k.kp || k.name || ''];
    });
    return [[q.book || '', q.chapter || '', q.kp || '']];
  };
  D.blocksText = function (blocks, limit) {
    var out = [];
    (blocks || []).forEach(function (b) {
      if (!b || typeof b !== 'object') { if (b) out.push(String(b)); return; }
      var t = b.t || 'p';
      if (t === 'p' || t === 'sub' || t === 'cap') { if (b.s) out.push((t === 'sub' ? '- ' : '') + String(b.s).trim()); }
      else if (t === 'tbl') (b.rows || b.data || []).forEach(function (r) {
        out.push(Array.isArray(r) ? r.map(String).join(' | ') : String(r));
      });
      else if (t === 'img') out.push('[图：' + (b.alt || b.src || '题目配图') + ']');
    });
    return out.join('\n').slice(0, limit || 4000);
  };
  D.fullText = function (q, withAnswer) {
    var head = [q.year, q.type, q.no ? '第' + q.no + '题' : '', q.chapter, q.kp].filter(function (x) { return !U.blank(x); }).join(' ');
    var body = D.blocksText(q.blocks, 3000) || String(q.text || '');
    var ans = withAnswer ? (D.blocksText(q.ablocks, 3000) || String(q.answer || '')) : '';
    return [head, body, ans].filter(Boolean).join('\n');
  };
  D.seedText = function (q, withAnswer) {
    var meta = [q.chapter, q.kp].filter(Boolean).join(' / ');
    var head = [(q.year || '') + ' 年 ' + (q.type || ''), q.no ? '第 ' + q.no + ' 题' : '',
      meta ? '（' + meta + '）' : ''].join(' ').trim();
    return [head, D.blocksText(q.blocks, 1200), withAnswer ? '参考答案：\n' + D.blocksText(q.ablocks, 600) : '']
      .filter(Boolean).join('\n').slice(0, 1600);
  };

  /* ------------------------------------------------------------ 大纲 */
  D.outlineIndex = function (outline) {
    var idx = {};
    ((outline || {}).books || []).forEach(function (b) {
      (b.chapters || []).forEach(function (c) {
        (c.kps || []).forEach(function (k) { idx[(b.name || '') + '\u0000' + (c.name || '') + '\u0000' + (k.name || '')] = 1; });
      });
    });
    return idx;
  };
  D.chaptersOf = function (outline, questions) {
    var out = [];
    ((outline || {}).books || []).forEach(function (b) {
      (b.chapters || []).forEach(function (c) { if (c.name && out.indexOf(c.name) < 0) out.push(c.name); });
    });
    if (!out.length) (questions || []).forEach(function (q) {
      if (!U.blank(q.chapter) && out.indexOf(U.text(q.chapter)) < 0) out.push(U.text(q.chapter));
    });
    return out;
  };
  D.treeOf = function (outline, questions) {
    var books = {};
    ((outline || {}).books || []).forEach(function (b) {
      var bn = b.name || '未命名教材'; books[bn] = books[bn] || {};
      (b.chapters || []).forEach(function (c) {
        var cn = c.name || '未命名章节'; books[bn][cn] = books[bn][cn] || [];
        (c.kps || []).forEach(function (k) { books[bn][cn].push(k.name || ''); });
      });
    });
    (questions || []).forEach(function (q) {
      var bn = U.text(q.book) || '未分类教材', cn = U.text(q.chapter) || '未分类章节', k = U.text(q.kp);
      books[bn] = books[bn] || {}; books[bn][cn] = books[bn][cn] || [];
      if (k && books[bn][cn].indexOf(k) < 0) books[bn][cn].push(k);
    });
    return books;
  };

  /* ------------------------------------------------------------ 校验（对齐 core/schema.py） */
  D.validate = function (questions, outline) {
    var issues = [], kpSet = D.outlineIndex(outline), hasBooks = !!((outline || {}).books || []).length, seen = {};
    (questions || []).forEach(function (q, i) {
      var row = i + 1;
      function add(field, type, msg, sev) { issues.push({ row: row, field: field, type: type, msg: msg, sev: sev || 'error' }); }
      if (!q || typeof q !== 'object' || Array.isArray(q)) { add('-', '结构错误', '该条不是对象'); return; }
      if (U.blank(q.text) && !(Array.isArray(q.blocks) && q.blocks.length)) add('text', '主体缺失', 'blocks 与 text 至少需其一非空');
      ['score', 'page'].forEach(function (f) {
        if (!U.blank(q[f]) && !isFinite(parseFloat(q[f]))) add(f, '字段类型错误', f + ' 应为数字，实际=' + JSON.stringify(q[f]));
      });
      if (!U.blank(q.method) && D.METHOD_CHOICES.indexOf(q.method) < 0) add('method', '非法枚举值', '考法 ' + q.method + ' 不在受控词表', 'warning');
      if (!U.blank(q.form) && D.FORM_CHOICES.indexOf(q.form) < 0) add('form', '非法枚举值', '命题形式 ' + q.form + ' 不在受控词表', 'warning');
      if (!U.blank(q.difficulty)) {
        var d = q.difficulty, okd = D.DIFFICULTY_LEVELS.indexOf(d) >= 0 || (/^\d+$/.test(String(d)) && +d >= 1 && +d <= 5);
        if (!okd) add('difficulty', '非法枚举值', '难度 ' + d + ' 不在 低/中/高 或 1-5', 'warning');
      }
      if (!U.blank(q.type) && D.TYPE_CHOICES.indexOf(q.type) < 0) add('type', '非推荐题型', '题型 ' + q.type + ' 不在推荐词表（可继续使用，建议统一用词）', 'warning');
      var declared = Array.isArray(q.kps) && q.kps.length;
      if ((declared || !U.blank(q.kp)) && hasBooks) {
        var checks = declared ? q.kps.map(function (k) {
          return [k.book || q.book || '', k.chapter || q.chapter || '', k.kp || k.name || ''].join('\u0000');
        }) : [[q.book || '', q.chapter || '', q.kp || ''].join('\u0000')];
        checks.forEach(function (key) {
          if (!kpSet[key]) { var p = key.split('\u0000'); add('kp', '知识点标签不存在', '知识点 (' + p.join(' / ') + ') 不在大纲中'); }
        });
      }
      if (!U.blank(q.year) && !U.blank(q.type) && !U.blank(q.no)) {
        var k = [q.year, q.type, q.no].join('\u0000');
        if (seen[k]) add('no', '重复题号', '与前面重复的 (年份,题型,题号)=' + [q.year, q.type, q.no].join('/'), 'warning');
        else seen[k] = 1;
      }
      ['blocks', 'ablocks'].forEach(function (fld) {
        var bs = q[fld]; if (U.blank(bs)) return;
        if (!Array.isArray(bs)) { add(fld, '字段类型错误', fld + ' 应为数组'); return; }
        bs.forEach(function (b, bi) {
          if (!b || typeof b !== 'object' || !b.t) { add(fld, '结构错误', fld + ' 第 ' + (bi + 1) + ' 块缺少类型 t'); return; }
          if (D.BLOCK_TYPES.indexOf(b.t) < 0) add(fld, '未知块类型', fld + ' 第 ' + (bi + 1) + ' 块类型 ' + b.t, 'warning');
          else if (b.t === 'img' && !b.src && !b.s) add(fld, '图片缺少路径', fld + ' 第 ' + (bi + 1) + ' 块是图片但未给 src');
          else if (b.t === 'tbl' && !(b.rows || []).length) add(fld, '结构错误', fld + ' 第 ' + (bi + 1) + ' 块是表格但未给 rows');
        });
      });
    });
    return issues;
  };

  /* ------------------------------------------------------------ 导入解析 */
  D.parseImport = function (text, filename) {
    var trimmed = String(text || '').replace(/^\ufeff/, '').trim();
    var isJSON = /\.json$/i.test(filename || '') || /^[[{]/.test(trimmed);
    var questions = [], outline = null;
    if (isJSON) {
      var data = JSON.parse(trimmed);
      if (Array.isArray(data)) questions = data;
      else if (data && typeof data === 'object') {
        questions = data.questions || data.items || data.entries || [];
        outline = data.outline || null;
      }
      if (!Array.isArray(questions)) throw new Error('JSON 里的 questions 不是数组');
    } else {
      questions = U.parseCSV(trimmed);
    }
    // 未知字段一律原样保留；这里只补 blocks 的纯文本退路，不改任何已有字段值
    return { questions: questions, outline: outline, format: isJSON ? 'JSON' : 'CSV' };
  };

  D.subjectId = function (name) {
    var base = (name || '导入科目').replace(/[^\w\u4e00-\u9fff]+/g, '_').slice(0, 24) || 'import';
    return 'local_' + base + '_' + Date.now().toString(36).slice(-5);
  };
})(window.JX = window.JX || {});
