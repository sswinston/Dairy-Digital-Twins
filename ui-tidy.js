/* 页面整洁层:把说明文字收进标题旁的「?」,来源/参考保留;首页 GDT 场次提示;手机版缩放倍数。
   不改动原有渲染逻辑,只在每次渲染后整理 #work。重新打包 index.html 后运行 node tools/patch-ui.mjs 即可接回。 */
(function () {
  'use strict';
  var en = function () { return !!(window.DDTi18n && DDTi18n.lang === 'en') };
  var $ = function (s, r) { return (r || document).querySelector(s) };
  var all = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)) };
  var HEAD = 'h1,h2,h3,h4,.section-label,.rev-label';
  var NOTE = 'p.hint,span.hint,p.fg-p,p.fg-note,p.fg-src,p.cnt-note,p.st-lead,p.pa-warn,.p3-cap p,.pa-hd p,.mkt-head p,.st p,.row>span:not([class]),.card>p:not([class]),h1+p';
  var SKIP = '.news,.digest,.learn,.hero,table,dialog,.p3-card,.pad,.px-an,.nt-pop,.site-ft,.mc3-read,.mc3-rows,button,label,.hp3-mon';
  // 从这里起算「来源」,留在页面上
  var SRC = /(数据来源|来源|Sources?)\s*[:：]|截至 ?\d{4}|As of \d{4}/;
  // 整条就是来源/数据口径出处,或是结果数字而不是说明
  var KEEP = /^(DairyNZ \/ LIC|SGX-NZX)|共 91 条|91 forecaster|\$ ?\d|^(最终奶价|Final milk price)/;
  var weight = function (s) { return s.replace(/[\u3000-\u9fff\uff00-\uffef]/g, 'xx').length };

  function headingOf(el) {
    var st = el.closest('.st');
    if (st) { var b = $('b,h3,h4', st); if (b) return b }
    for (var n = el; n && n.id !== 'work'; n = n.parentElement)
      for (var p = n.previousElementSibling; p; p = p.previousElementSibling) {
        if (p.matches(HEAD)) return p;
        if (p.matches('.card,.fg-card,section,details,table')) continue;
        var hs = all(HEAD, p); if (hs.length) return hs[hs.length - 1];
      }
    return $('#work h1') || $('#work ' + HEAD);
  }
  // 在「来源:」处切开,返回 [说明, 来源];没有来源时第二项为 null
  function split(el) {
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), t, m;
    while ((t = w.nextNode())) if ((m = SRC.exec(t.data))) {
      var a = document.createRange(), b = document.createRange();
      a.setStart(el, 0); a.setEnd(t, m.index); b.setStart(t, m.index); b.setEnd(el, el.childNodes.length);
      return [a.cloneContents(), b.cloneContents()];
    }
    var r = document.createRange(); r.selectNodeContents(el);
    return [r.cloneContents(), null];
  }
  function button(host, after) {
    var b = after ? null : host._ntq;
    if (b && host.contains(b)) return b;
    b = document.createElement('button');
    b.type = 'button'; b.className = 'nt-q'; b.textContent = '?'; b.notes = [];
    b.setAttribute('data-noi18n', ''); b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-label', en() ? 'Explain' : '说明'); b.title = en() ? 'Explain' : '说明';
    if (after) host.insertAdjacentElement('afterend', b); else { host.appendChild(b); host._ntq = b }
    return b;
  }
  function tidy() {
    var work = $('#work'); if (!work) return;
    all(NOTE + ',.fg-card ul,.fg-card ul li', work).forEach(function (el) {
      if (el._nt || el.closest(SKIP)) return;
      if (el.tagName === 'LI') return;
      var txt = el.textContent.trim();
      if (weight(txt) < 30 || KEEP.test(txt)) return;
      var row = el.tagName === 'SPAN';
      if (row && el.parentElement.tagName === 'SPAN') return;
      if (row && !el.className && (el.querySelector('input,select,button,a') || weight(txt) < 80)) return;
      var parts = split(el);
      if (parts[1] && weight(parts[0].textContent.trim()) < 12) return;
      if (!parts[1] && el.querySelector('a[href^="http"]')) return;
      el._nt = 1;
      var h = row ? null : headingOf(el);
      if (!row && !h) return;
      (row ? button(el, true) : button(h)).notes.push(el);
      el.classList.add('nt-hide');
      var box = el.closest('details.srcnote');
      if (parts[1]) {
        var s = document.createElement(row ? 'span' : 'p');
        s.className = 'nt-src ' + (el.className || 'hint').replace('nt-hide', ''); s._nt = 1; s.appendChild(parts[1]);
        el.insertAdjacentElement('afterend', s);
      }
      if (box) {
        var left = [].some.call(box.children, function (c) { return c.tagName !== 'SUMMARY' && !c.classList.contains('nt-hide') });
        box.classList.toggle('nt-hide', !left);
      }
      var card = el.closest('.card,.fg-card');
      if (card) card.classList.toggle('nt-only', ![].some.call(card.children, function (c) { return !c.matches(HEAD) && !c.classList.contains('nt-hide') }));
    });
    all('details.srcnote:not(.nt-hide)>summary', work).forEach(function (s) {
      var t = en() ? 'Sources' : '来源'; if (s.textContent !== t) { s.setAttribute('data-noi18n', ''); s.textContent = t }
    });
    gdt(); index(); zoom();
  }

  // ---- 弹出说明 ----
  var pop = null, from = null;
  function close(focus) { if (!pop) return; pop.remove(); pop = null; from.setAttribute('aria-expanded', 'false'); if (focus) from.focus(); from = null }
  function tab() { var h = $('.tabs .on[data-tab]'), m = $('#work'); return (m && m.getAttribute('data-nt-tab')) || (h && h.dataset.tab) || 'home' }
  function bodyOf(b) {
    var f = document.createElement('div');
    b.notes.forEach(function (n) {
      if (n.tagName === 'UL') { var u = n.cloneNode(true); u.className = ''; f.appendChild(u); return }
      var p = document.createElement('p'); p.appendChild(split(n)[0]); f.appendChild(p);
    });
    return f;
  }
  function open(b) {
    close(); from = b; b.setAttribute('aria-expanded', 'true');
    pop = document.createElement('div'); pop.className = 'nt-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('data-noi18n', '');
    pop.setAttribute('aria-label', en() ? 'Explanation' : '说明'); pop.tabIndex = -1;
    pop.appendChild(bodyOf(b));
    pop.insertAdjacentHTML('beforeend', '<a class="nt-more" href="' + (en() ? '/guide/' : '/zh/guide/') + '">' + (en() ? 'All notes in the Index →' : '全部说明见 Index →') + '</a>');
    document.body.appendChild(pop);
    var r = b.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left - 20)) + 'px';
    pop.style.top = Math.max(12, r.bottom + 8 + h > innerHeight - 8 ? r.top - h - 8 : r.bottom + 8) + 'px';
    pop.focus({ preventScroll: true });
  }
  addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.nt-q');
    if (b) { e.preventDefault(); e.stopPropagation(); return from === b ? close() : open(b) }
    if (pop && !pop.contains(e.target)) close();
  }, true);
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && pop) { e.stopPropagation(); close(true) } }, true);
  addEventListener('scroll', function (e) { if (pop && e.target !== pop) close() }, true);
  addEventListener('resize', function () { close() });

  // ---- 首页:GDT 最新场次与下一场(官方日历,12:00 UTC 开拍)----
  var GDT = { 418: '2026-12-15', 419: '2027-01-05', 420: '2027-01-19', 421: '2027-02-02', 422: '2027-02-16', 423: '2027-03-02', 424: '2027-03-16', 425: '2027-04-06', 426: '2027-04-20', 427: '2027-05-04', 428: '2027-05-18', 429: '2027-06-01', 430: '2027-06-15', 431: '2027-07-06', 432: '2027-07-20', 433: '2027-08-03', 434: '2027-08-17', 435: '2027-09-07', 436: '2027-09-21', 437: '2027-10-05', 438: '2027-10-19', 439: '2027-11-02', 440: '2027-11-16', 441: '2027-12-07', 442: '2027-12-21' };
  function gdt() {
    var c = $('#work .idx-c[data-px="gdt:WMP"] em i'), h = $('#work .mkt-head>div'); if (!c || !h) return;
    var md = c.textContent.trim(), nos = Object.keys(GDT), cur = null, next = null;
    nos.forEach(function (n) { if (GDT[n].slice(5) === md && Date.parse(GDT[n]) <= Date.now()) cur = n });
    if (!cur) return;
    next = nos[nos.indexOf(cur) + 1];
    var e = en(), day = function (n) { return new Date(GDT[n] + 'T12:00Z').toLocaleDateString(e ? 'en-NZ' : 'zh-CN', { day: 'numeric', month: e ? 'short' : 'long', year: 'numeric', timeZone: 'UTC' }) };
    var t = (e ? 'GDT latest: event ' + cur + ', ' + day(cur) : 'GDT 最新一场:第 ' + cur + ' 场 · ' + day(cur)) + (next ? (e ? ' · next: event ' + next + ', ' + day(next) : ';下一场:第 ' + next + ' 场 · ' + day(next)) : '');
    var p = $('.nt-gdt', h); if (!p) { p = document.createElement('p'); p.className = 'nt-gdt'; p.setAttribute('data-noi18n', ''); p._nt = 1; h.appendChild(p) }
    if (p.textContent !== t) p.textContent = t;
  }
  // ---- Index 入口 ----
  function index() {
    var u = $('.top-util'), f = $('#work .site-ft'), href = en() ? '/guide/' : '/zh/guide/';
    if (u && !$('.nt-idx', u)) { var a = document.createElement('a'); a.className = 'tbtn nt-idx'; a.href = href; a.textContent = 'Index'; a.style.textDecoration = 'none'; u.insertBefore(a, u.lastElementChild) }
    if (f && !$('.nt-idx', f)) { var b = document.createElement('a'); b.className = 'nt-idx'; b.href = href; b.textContent = 'Index'; b.setAttribute('data-noi18n', ''); f.insertBefore(b, f.children[1] || null) }
  }
  // ---- 手机竖屏:整座工厂 = 1×,可放大到 2×(横屏全屏模式仍可更大)----
  var phone = function () { return matchMedia('(max-width:760px) and (orientation:portrait)').matches && !$('#homeP3.hp3-land') };
  window.DDT_P3 = { max: function (d) { return phone() ? 2 : d }, step: function () { return phone() ? .8 : .6 } };
  function zoom() {
    var s = $('#homeP3 #p3Svg'), z = $('#homeP3 .hp3-zoom'); if (!s || !z || $('.nt-lv', z)) return;
    var l = document.createElement('span'); l.className = 'nt-lv'; z.insertBefore(l, z.children[1]);
    var up = function () { var w = +s.getAttribute('viewBox').split(' ')[2], f = s.hpFit ? s.hpFit()[2] : w; l.textContent = (f / w).toFixed(1) + '×' };
    new MutationObserver(up).observe(s, { attributes: true, attributeFilter: ['viewBox'] }); up();
  }

  // 供 tools/build-guide.js 汇总 Index 页
  window.DDT_NOTES = function () {
    return all('#work .nt-q').map(function (b) {
      var h = b.parentElement.matches(HEAD) || b.closest('.st') ? b.parentElement : headingOf(b), c = h ? h.cloneNode(true) : null;
      if (c) all('.nt-q', c).forEach(function (x) { x.remove() });
      return { h: c ? c.textContent.trim() : '', html: bodyOf(b).innerHTML };
    });
  };
  new MutationObserver(tidy).observe(document.documentElement, { childList: true, subtree: true });
})();
