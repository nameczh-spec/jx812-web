/* 结构化题目块渲染 + 题目详情抽屉（题干、答案、收藏、错题、笔记、编辑层）。 */
(function (JX) {
  'use strict';
  var U = JX.util, D = JX.data, S = JX.store, B = JX.blocks = {};
  B.currentIndex = -1;

  // 历史版本把「采 分 点（背诵版）」塞进 ablocks 末尾；用户编辑答案时整块被覆盖，
  // 采分点就跟着没了。现在采分点独立从 key_points 字段渲染，这里把旧的嵌入段落
  // 过滤掉，避免同一道题出现两遍采分点。
  function stripKP(blocks) {
    if (!Array.isArray(blocks)) return blocks;
    return blocks.filter(function (b) {
      if (!b || typeof b !== 'object') return true;
      return String(b.s || '').indexOf('采 分 点（背诵版）') < 0;
    });
  }

  B.render = function (blocks, basePath, fallback) {
    if (!(Array.isArray(blocks) && blocks.length)) {
      return fallback ? '<div class="q-blocks"><p>' + U.esc(fallback).replace(/\n/g, '<br>') + '</p></div>' : '';
    }
    var html = '<div class="q-blocks">';
    blocks.forEach(function (b) {
      if (!b || typeof b !== 'object') { if (b) html += '<p>' + U.esc(b) + '</p>'; return; }
      var t = b.t || 'p';
      if (t === 'p') html += '<p>' + U.esc(b.s || '').replace(/\n/g, '<br>') + '</p>';
      else if (t === 'sub') html += '<p class="b-sub"><span class="mark">' + U.esc(b.mark || (b.n ? b.n + '. ' : '')) + '</span>' +
        U.esc(b.s || '').replace(/\n/g, '<br>') + '</p>';
      else if (t === 'cap') html += '<p class="b-cap">' + U.esc(b.s || '') + '</p>';
      else if (t === 'tbl') {
        var rows = b.rows || b.data || [];
        html += '<div class="scroll-x"><table><tbody>';
        rows.forEach(function (r, ri) {
          html += '<tr>' + (Array.isArray(r) ? r : [r]).map(function (c) {
            return '<' + (ri === 0 ? 'th' : 'td') + '>' + U.esc(c).replace(/\n/g, '<br>') + '</' + (ri === 0 ? 'th' : 'td') + '>';
          }).join('') + '</tr>';
        });
        html += '</tbody></table></div>';
      } else if (t === 'img') {
        var src = b.src || '';
        if (src && !/^(https?:|\/|data:)/.test(src)) src = (basePath || '') + src;
        html += '<figure class="b-img">' + (src ? '<img loading="lazy" src="' + U.attr(src) + '" alt="' + U.attr(b.cap || '题目配图') + '">' : '') +
          (b.cap ? '<figcaption>' + U.esc(b.cap) + '</figcaption>' : '') + '</figure>';
      } else html += '<div class="b-unknown">未知块类型 <code>' + U.esc(t) + '</code>：' + U.esc(JSON.stringify(b)) + '</div>';
    });
    return html + '</div>';
  };

  B.summary = function (q, n) {
    var s = D.blocksText(q.blocks, 600) || U.text(q.text) || U.text(q.answer) || '（无正文）';
    return U.trunc(s.replace(/\s+/g, ' ').trim(), n || 110);
  };
  B.meta = function (q) {
    var out = [];
    [['year', q.year, '年份'], ['type', q.type, ''], ['no', q.no, '第'], ['chapter', q.chapter, ''],
     ['kp', q.kp, ''], ['score', q.score, '分'], ['difficulty', q.difficulty, '难度']].forEach(function (x) {
      if (U.blank(x[1])) return;
      var v = U.text(x[1]);
      if (x[0] === 'year') v += ' 年';
      else if (x[0] === 'no') v = x[2] + v + ' 题';
      else if (x[0] === 'score') v += x[2];
      else if (x[0] === 'difficulty') v += x[2] || '难度';
      out.push('<span class="tag">' + U.esc(v) + '</span>');
    });
    // 回忆版来源标记：不要让改编题被误当成官方原卷
    if (q.source) out.push('<span class="tag purple" title="' + U.attr(U.text(q.source_status || q.source)) + '">回忆版 · 待核对</span>');
    return out.join('');
  };
  B.item = function (q, i, opts) {
    opts = opts || {};
    var key = S.qkey(D.current ? D.current.id : S.s.subject, i);
    var mark = S.inSet('favorites', key) ? '<span class="fav-mark" title="已收藏">★</span>' : '';
    var wrong = S.inSet('wrongs', key) ? '<span class="tag bad">错题</span>' : '';
    return '<div class="q-item" data-act="open-q" data-i="' + i + '" role="button" tabindex="0">' +
      '<span class="q-idx">' + (i + 1) + '</span><div class="grow">' +
      '<div class="q-meta">' + B.meta(q) + wrong + (opts.extra || '') + '</div>' +
      '<div class="q-text">' + U.esc(B.summary(q, opts.len || 110)) + '</div></div>' + mark + '</div>';
  };

  B.detailHTML = function (i) {
    var sub = D.current, q = sub && sub.effective[i];
    if (!q) return '<div class="empty"><h3>没有找到这道条目</h3></div>';
    var key = S.qkey(sub.id, i), mode = S.s.answerMode;
    var answerHTML = B.render(stripKP(q.ablocks), 'data/subjects/' + sub.id + '/', q.answer);
    // 采分点独立渲染：只认 key_points 字段，编辑答案时不会被覆盖
    var kpHtml = '';
    if (q.key_points && String(q.key_points).trim()) {
      var kbs = (Array.isArray(q.key_points_blocks) && q.key_points_blocks.length)
        ? q.key_points_blocks : [{ t: 'p', s: String(q.key_points) }];
      kpHtml = '<div class="card-title" style="margin-top:14px">采 分 点（背诵版）' +
        '<span class="sub">答案简化，便于背诵</span></div>' +
        '<div class="answer-body kp-body">' + B.render(kbs, '', '') + '</div>';
    }
    var fullAnswer = answerHTML + kpHtml;
    var head = [q.year ? U.text(q.year) + ' 年' : '', U.text(q.type), q.no ? '第 ' + U.text(q.no) + ' 题' : ''].filter(Boolean).join(' · ');
    var h = '<div class="row tight" style="margin-bottom:10px">' + B.meta(q) + '</div>';
    if (q.answer_corrected) h += '<div class="note info"><b>答案已按 SNA 口径修正</b><div class="small">' +
      U.esc(q.answer_corrected) + '</div></div>';
    if (q.answer_review) h += '<div class="note warn"><b>⚠ 答案待复核</b><div class="small">' +
      U.esc(q.answer_review) + '</div></div>';
    if (q.paper || q.paper_info || q.sec) {
      h += '<div class="note"><div>' + U.esc(U.text(q.paper)) + '</div>' +
        (q.paper_info ? '<div class="small">' + U.esc(U.text(q.paper_info)) + '</div>' : '') +
        (q.sec ? '<div class="small">' + U.esc(U.text(q.sec)) + '</div>' : '') + '</div>';
    }
    h += '<div class="card-title">题干</div>' + B.render(q.blocks, 'data/subjects/' + sub.id + '/', q.text);
    if (fullAnswer) {
      h += '<div class="card-title" style="margin-top:16px">参考答案 ' +
        '<span class="sub">' + (mode === 'show' ? '按设置默认展开' : '点下方按钮揭晓') + '</span></div>';
      if (mode === 'show') h += '<div class="answer-body">' + fullAnswer + '</div>';
      else h += '<div class="answer-body"><div class="answer-hidden" data-act="reveal-answer">' + fullAnswer + '</div>' +
        '<button class="btn sm" data-act="reveal-answer" style="margin-top:8px">揭晓答案</button></div>';
    }
    var note = S.note(key);
    h += '<div class="divider"></div><div class="card-title">学习笔记 <span class="sub">只存当前浏览器</span></div>' +
      '<textarea id="detail-note" rows="3" placeholder="写点自己的理解、易错点…">' + U.esc(note) + '</textarea>' +
      '<div class="row tight" style="margin-top:8px"><button class="btn sm primary" data-act="save-note">保存笔记</button>' +
      '<button class="btn sm" data-act="copy-q">复制题目+答案</button>' +
      '<button class="btn sm" data-act="edit-q">编辑正文</button>' +
      '<button class="btn sm" data-act="similar-q">找相似题</button></div>';
    var edit = S.edit(key);
    if (edit) h += '<div class="note warn small">本条有本地修改（' + new Date(edit.at).toLocaleString('zh-CN') +
      '），原始仓库数据未变。<button class="linklike" data-act="reset-edit">还原这一条</button></div>';
    h += '<div id="edit-box"></div>';
    h += '<div class="divider"></div><div class="small muted">条目 #' + (i + 1) + ' · ' + U.esc(sub.name) +
      ' · 字段全部来自数据，未列出的自定义字段原样保留</div>';
    var foot = '<button class="btn sm" data-act="toggle-fav">' + (S.inSet('favorites', key) ? '★ 取消收藏' : '☆ 收藏') + '</button>' +
      '<button class="btn sm" data-act="toggle-wrong">' + (S.inSet('wrongs', key) ? '✕ 移出错题' : '✎ 标为错题') + '</button>' +
      '<button class="btn sm" data-act="ask-ai">问 AI</button>' +
      '<button class="btn sm ghost right" data-act="close-detail">关闭</button>';
    return { head: head || '条目 #' + (i + 1), body: h, foot: foot };
  };

  B.lastFocus = null;
  B.open = function (i) {
    var d = B.detailHTML(i);
    B.lastFocus = document.activeElement;       // 关闭后把焦点还给触发元素（键盘/读屏用户）
    B.currentIndex = i;
    document.getElementById('detail-panel').innerHTML =
      '<div class="detail-head"><h2>' + U.esc(d.head) + '</h2>' +
      '<button class="icon-btn" data-act="close-detail" aria-label="关闭">✕</button></div>' +
      '<div class="detail-body">' + d.body + '</div><div class="detail-foot">' + d.foot + '</div>';
    document.getElementById('detail-overlay').classList.add('open');
    document.getElementById('detail-panel').classList.add('open');
    document.body.style.overflow = 'hidden';
  };
  B.close = function () {
    document.getElementById('detail-overlay').classList.remove('open');
    document.getElementById('detail-panel').classList.remove('open');
    document.body.style.overflow = '';
    B.currentIndex = -1;
    if (B.lastFocus && B.lastFocus.focus && document.contains(B.lastFocus)) {
      try { B.lastFocus.focus({ preventScroll: true }); } catch (e) { /* 元素可能已卸载 */ }
    }
    B.lastFocus = null;
  };
  B.refresh = function () { if (B.currentIndex >= 0) { var i = B.currentIndex; B.open(i); } };

  /* ------------------------------------------------------------ 详情动作 */
  JX.on('reveal-answer', function () {
    U.els('.answer-hidden').forEach(function (n) { n.style.filter = 'none'; n.style.userSelect = ''; n.style.cursor = ''; });
  });
  JX.on('save-note', function () {
    var ta = document.getElementById('detail-note'); if (!ta) return;
    S.note(S.qkey(D.current.id, B.currentIndex), ta.value.trim()); U.toast('笔记已保存到本机');
  });
  JX.on('copy-q', function () {
    var q = D.current.effective[B.currentIndex]; U.copy(D.seedText(q, true));
  });
  JX.on('toggle-fav', function () {
    var on = S.fav(S.qkey(D.current.id, B.currentIndex)); U.toast(on ? '已收藏' : '已取消收藏');
    B.refresh(); JX.app.rerender();
  });
  JX.on('toggle-wrong', function () {
    var on = S.wrong(S.qkey(D.current.id, B.currentIndex)); U.toast(on ? '已标为错题' : '已移出错题');
    B.refresh(); JX.app.rerender();
  });
  JX.on('reset-edit', function () {
    S.resetEdit(S.qkey(D.current.id, B.currentIndex));
    D.refreshEffective(); B.refresh(); JX.app.rerender(); U.toast('已还原为原始数据');
  });
  JX.on('edit-q', function () {
    var q = D.current.effective[B.currentIndex], box = document.getElementById('edit-box');
    if (!box) return;
    box.innerHTML = '<div class="divider"></div><div class="card-title">编辑正文 <span class="sub">写入浏览器本地修改层，不改仓库数据</span></div>' +
      '<label class="field">纯文本题干<textarea id="edit-text" rows="4">' + U.esc(U.text(q.text)) + '</textarea></label>' +
      '<label class="field" style="margin-top:8px">参考答案<textarea id="edit-answer" rows="4">' + U.esc(U.text(q.answer)) + '</textarea></label>' +
      '<div class="row tight" style="margin-top:8px"><button class="btn sm primary" data-act="save-edit">保存修改</button>' +
      '<button class="btn sm" data-act="cancel-edit">取消</button></div>';
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  JX.on('cancel-edit', function () { var b = document.getElementById('edit-box'); if (b) b.innerHTML = ''; });
  JX.on('save-edit', function () {
    var q = D.current.effective[B.currentIndex], key = S.qkey(D.current.id, B.currentIndex);
    var text = document.getElementById('edit-text').value, answer = document.getElementById('edit-answer').value;
    var values = { text: text, answer: answer };
    // 有 blocks 时显示以 blocks 为准，编辑纯文本需要同时覆盖 blocks 才能看到变化
    if (Array.isArray(q.blocks) && q.blocks.length) values.blocks = [{ t: 'p', s: text }];
    if (Array.isArray(q.ablocks) && q.ablocks.length) values.ablocks = [{ t: 'p', s: answer }];
    // key_points / key_points_blocks 保留原始数据，采分点独立渲染，不随答案编辑丢失
    var before = { text: q.text, answer: q.answer };
    S.edit(key, values);
    S.s.edits[key].before = before; S.save();
    D.refreshEffective(); B.refresh(); JX.app.rerender(); U.toast('已保存本地修改（修改记录可查看）');
  });
  JX.on('similar-q', function () {
    var i = B.currentIndex; B.close(); JX.app.go('related', { qi: i >= 0 ? i : 0 });
  });
  JX.on('ask-ai', function () {
    U.toast('网页版不接在线模型；可在「AI 中心」生成离线学习报告');
    JX.app.go('aicenter');
  });
})(window.JX = window.JX || {});
