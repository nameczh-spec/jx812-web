/* 通用工具：转义、格式化、Markdown 渲染、CSV、下载、提示。无任何外部依赖。 */
(function (JX) {
  'use strict';
  var U = JX.util = {};

  U.esc = function (v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  U.attr = function (v) { return U.esc(v); };
  U.blank = function (v) { return v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length); };
  U.text = function (v) {
    if (v == null) return '';
    if (Array.isArray(v)) return v.filter(function (x) { return !U.blank(x); }).map(U.text).join('、');
    if (typeof v === 'number' && Number.isInteger(v)) return String(v);
    return String(v).trim();
  };
  U.num = function (v, d) { var n = parseFloat(v); return isFinite(n) ? n : (d === undefined ? 0 : d); };
  U.fmt = function (v) {
    var n = U.num(v);
    return Math.abs(n - Math.round(n)) < 1e-6 ? String(Math.round(n)) : n.toFixed(1);
  };
  U.pct = function (a, b) { return b ? Math.round(a / b * 100) : 0; };
  U.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  U.uniq = function (arr) { return Array.from(new Set(arr)); };
  U.sum = function (arr) { return arr.reduce(function (a, b) { return a + b; }, 0); };
  /* 与 Python 的 str 排序一致（按码点），不要用中文拼音序，否则统计结果会对不上 */
  U.cmp = function (a, b) { a = String(a); b = String(b); return a < b ? -1 : (a > b ? 1 : 0); };
  U.byCount = function (pairs) {
    return pairs.sort(function (a, b) { return b[1] - a[1] || U.cmp(a[0], b[0]); });
  };
  U.trunc = function (s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; };
  U.debounce = function (fn, ms) {
    var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms || 180); };
  };
  U.el = function (sel, root) { return (root || document).querySelector(sel); };
  U.els = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ------------------------------------------------------------ 下载 / 复制 */
  U.download = function (filename, content, mime) {
    var blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  };
  U.copy = function (text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(String(text)).then(function () { U.toast('已复制'); });
    }
    var ta = document.createElement('textarea'); ta.value = String(text);
    ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta);
    ta.select(); try { document.execCommand('copy'); U.toast('已复制'); } catch (e) { U.toast('复制失败，请手动选择'); }
    ta.remove(); return Promise.resolve();
  };
  var toastTimer;
  U.toast = function (msg) {
    var box = document.getElementById('toast'); if (!box) return;
    box.textContent = msg; box.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { box.classList.remove('show'); }, 2200);
  };

  /* ------------------------------------------------------------ CSV */
  U.csvEscape = function (v) {
    var s = v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  U.toCSV = function (rows, headers) {
    var cols = headers || U.uniq(rows.reduce(function (a, r) { return a.concat(Object.keys(r)); }, []));
    return '\ufeff' + cols.map(U.csvEscape).join(',') + '\r\n' +
      rows.map(function (r) { return cols.map(function (c) { return U.csvEscape(r[c]); }).join(','); }).join('\r\n');
  };
  U.parseCSV = function (text) {
    text = String(text || '').replace(/^\ufeff/, '');
    var rows = [], row = [], cell = '', quoted = false, i = 0;
    while (i < text.length) {
      var c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i += 2; continue; }
        if (c === '"') { quoted = false; i++; continue; }
        cell += c; i++; continue;
      }
      if (c === '"') { quoted = true; i++; continue; }
      if (c === ',') { row.push(cell); cell = ''; i++; continue; }
      if (c === '\r' || c === '\n') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); if (row.some(function (x) { return x !== ''; })) rows.push(row);
        row = []; cell = ''; i++; continue;
      }
      cell += c; i++;
    }
    row.push(cell); if (row.some(function (x) { return x !== ''; })) rows.push(row);
    if (!rows.length) return [];
    var head = rows.shift().map(function (s) { return s.trim(); });
    return rows.map(function (r) {
      var o = {};
      head.forEach(function (h, j) {
        var v = r[j] == null ? '' : r[j];
        // 复杂字段写成 JSON 字符串时还原成结构
        if ((h === 'blocks' || h === 'ablocks' || h === 'kps' || h === 'tags') && /^[[{]/.test(v.trim())) {
          try { v = JSON.parse(v); } catch (e) { /* 原样保留 */ }
        } else if (/^-?\d+(\.\d+)?$/.test(v.trim()) && ['year', 'score', 'page'].indexOf(h) >= 0) {
          v = Number(v);
        }
        o[h] = v;
      });
      return o;
    });
  };

  /* ------------------------------------------------------------ Markdown（纯文本优先，全部转义） */
  function inline(s) {
    return U.esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/([^\*])\*([^*]+)\*([^\*])/g, '$1<em>$2</em>$3')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, t, href) {
        return /^(https?:|#|\/|\.\/)/.test(href) ? '<a href="' + href + '" target="_blank" rel="noopener">' + t + '</a>' : U.esc(t);
      });
  }
  U.md = function (src) {
    var lines = String(src || '').replace(/\r\n/g, '\n').split('\n'), out = [], i = 0;
    function isTableSep(s) { return /^\s*\|?\s*:?-{2,}/.test(s) && s.indexOf('|') >= 0; }
    while (i < lines.length) {
      var ln = lines[i];
      if (/^```/.test(ln)) {
        var code = [], lang = ln.replace(/^```/, '').trim(); i++;
        while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
        i++; out.push('<pre><code>' + U.esc(code.join('\n')) + '</code></pre>'); continue;
      }
      if (/^\s*\|\s*.+\|\s*$/.test(ln) && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        var cells = function (s) { return s.trim().replace(/^\||\|$/g, '').split('|').map(function (x) { return x.trim(); }); };
        var head = cells(ln); i += 2;
        var body = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) { body.push(cells(lines[i])); i++; }
        out.push('<table><thead><tr>' + head.map(function (h) { return '<th>' + inline(h) + '</th>'; }).join('') +
          '</tr></thead><tbody>' + body.map(function (r) {
            return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table>'); continue;
      }
      var m = /^(#{1,6})\s+(.*)$/.exec(ln);
      if (m) { var lv = m[1].length; out.push('<h' + lv + '>' + inline(m[2]) + '</h' + lv + '>'); i++; continue; }
      if (/^\s*(---|\*\*\*|___)\s*$/.test(ln)) { out.push('<hr>'); i++; continue; }
      if (/^\s*>/.test(ln)) {
        var quote = []; while (i < lines.length && /^\s*>/.test(lines[i])) { quote.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
        out.push('<blockquote>' + U.md(quote.join('\n')) + '</blockquote>'); continue;
      }
      if (/^\s*([-*+]|\d+\.)\s+/.test(ln)) {
        var ordered = /^\s*\d+\./.test(ln), items = [];
        while (i < lines.length && /^\s*([-*+]|\d+\.)\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*([-*+]|\d+\.)\s+/, '')); i++;
        }
        out.push('<' + (ordered ? 'ol' : 'ul') + '>' + items.map(function (x) { return '<li>' + inline(x) + '</li>'; }).join('') + '</' + (ordered ? 'ol' : 'ul') + '>');
        continue;
      }
      if (!ln.trim()) { i++; continue; }
      var para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|\s*>|\s*([-*+]|\d+\.)\s)/.test(lines[i]) &&
             !(i + 1 < lines.length && isTableSep(lines[i + 1]))) { para.push(lines[i]); i++; }
      if (para.length) out.push('<p>' + para.map(inline).join('<br>') + '</p>');
      else { out.push('<p>' + inline(ln) + '</p>'); i++; }
    }
    return out.join('\n');
  };

  /* ------------------------------------------------------------ 动作注册（事件委托） */
  JX.act = JX.act || {};
  JX.on = function (name, fn) { JX.act[name] = fn; };
})(window.JX = window.JX || {});
