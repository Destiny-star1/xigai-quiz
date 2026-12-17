/* 习概刷题 —— 交互逻辑 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var LS = 'xg_tool_db_v1';
  var LET = ['A', 'B', 'C', 'D'];

  /* ---------- 数据 ---------- */
  var QUIZ = []
    .concat(DB.single.map(function (q) { return { type: 'single', q: q.q, opts: q.opts, ans: q.ans, exp: q.exp }; }))
    .concat(DB.multi.map(function (q) { return { type: 'multi', q: q.q, opts: q.opts, ans: q.ans, exp: q.exp }; }))
    .concat(DB.judge.map(function (q) { return { type: 'judge', q: q.q, ans: q.ans, exp: q.exp }; }));
  var SHORTS = DB.short;
  var POINTS = DB.points;

  var CHAPTERS = [];
  POINTS.forEach(function (p) { if (CHAPTERS.indexOf(p.ch) < 0) CHAPTERS.push(p.ch); });

  /* ---------- 状态 ---------- */
  var state = {
    view: 'quiz',
    mode: 'all',
    qi: 0,
    si: 0,
    ri: 0,
    rch: 'all',
    right: 0,
    wrong: 0,
    done: {},        // 已刷题目 id -> true
    timer: null
  };

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function save() {
    try {
      localStorage.setItem(LS, JSON.stringify({ right: state.right, wrong: state.wrong, done: state.done }));
    } catch (e) { /* 忽略存储失败 */ }
  }
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(LS) || '{}');
      state.right = d.right || 0;
      state.wrong = d.wrong || 0;
      state.done = d.done || {};
    } catch (e) { /* 忽略脏数据 */ }
  }
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1600);
  }
  function cancelTimer() {
    if (state.timer) { clearTimeout(state.timer); state.timer = null; }
  }
  function setBar(bar, ratio) {
    bar.style.width = Math.max(0, Math.min(1, ratio)) * 100 + '%';
  }

  /* ---------- 数据池 ---------- */
  function pool() {
    if (state.mode === 'all') return QUIZ;
    return QUIZ.filter(function (q) { return q.type === state.mode; });
  }
  function rpool() {
    if (state.rch === 'all') return POINTS;
    return POINTS.filter(function (p) { return p.ch === state.rch; });
  }

  /* ---------- 页签切换 ---------- */
  function setView(v) {
    cancelTimer();
    state.view = v;
    var tabs = document.querySelectorAll('#tabs .chip');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-view') === v);
    }
    $('view-quiz').hidden = v !== 'quiz';
    $('view-short').hidden = v !== 'short';
    $('view-recite').hidden = v !== 'recite';
    render();
  }

  /* ---------- 统计卡 ---------- */
  function renderStats() {
    var done = 0, k;
    for (k in state.done) if (state.done[k]) done++;
    var total = QUIZ.length;
    $('stDone').textContent = done;
    $('stTotal').textContent = '/' + total;
    $('stRight').textContent = state.right;
    $('stWrong').textContent = state.wrong;
    var n = state.right + state.wrong;
    $('stRate').textContent = n ? Math.round(state.right / n * 100) + '%' : '—';
  }

  /* ---------- 筛选胶囊 ---------- */
  function renderQuizChips() {
    var defs = [
      ['all', '全部', QUIZ.length],
      ['single', '单选', DB.single.length],
      ['multi', '多选', DB.multi.length],
      ['judge', '判断', DB.judge.length]
    ];
    $('quizChips').innerHTML = defs.map(function (d) {
      return '<button class="chip' + (state.mode === d[0] ? ' active' : '')
        + '" data-mode="' + d[0] + '">' + d[1] + '<span class="n">' + d[2] + '</span></button>';
    }).join('');
  }
  function renderRecChips() {
    var html = '<button class="chip' + (state.rch === 'all' ? ' active' : '')
      + '" data-ch="all">全部<span class="n">' + POINTS.length + '</span></button>';
    html += CHAPTERS.map(function (ch) {
      var n = POINTS.filter(function (p) { return p.ch === ch; }).length;
      var label = ch.split(/\s+/)[0];
      return '<button class="chip' + (state.rch === ch ? ' active' : '')
        + '" data-ch="' + esc(ch) + '">' + esc(label) + '<span class="n">' + n + '</span></button>';
    }).join('');
    $('recChips').innerHTML = html;
  }

  /* ---------- 渲染：刷题 ---------- */
  function renderQuiz() {
    var p = pool();
    if (state.qi >= p.length) state.qi = 0;
    var it = p[state.qi];

    $('qNo').textContent = '第 ' + (state.qi + 1) + ' / ' + p.length + ' 题';
    $('qBadge').textContent = it.type === 'single' ? '单选' : it.type === 'multi' ? '多选' : '判断';
    $('qText').textContent = it.q;

    var box = $('qOpts');
    box.classList.remove('locked');
    box.innerHTML = '';
    var items;
    if (it.type === 'judge') {
      items = [['√', '正确', true], ['×', '错误', false]];
    } else {
      items = it.opts.map(function (o, i) { return [LET[i], o, LET[i]]; });
    }
    items.forEach(function (m) {
      var b = document.createElement('button');
      b.className = 'opt';
      b.setAttribute('data-val', String(m[2]));
      b.innerHTML = '<span class="letter">' + m[0] + '</span><span class="otext">' + esc(m[1]) + '</span>';
      box.appendChild(b);
    });

    $('qFeed').hidden = true;
    $('qExp').hidden = true;
    $('prevBtn').disabled = state.qi === 0;
    $('prevBtn').textContent = '上一题';
    $('nextBtn').textContent = '下一题';
    var isMulti = it.type === 'multi';
    $('confirmBtn').hidden = !isMulti;
    $('confirmBtn').disabled = true;
    $('actions').classList.toggle('has-confirm', isMulti);
    setBar($('qBar'), (state.qi + 1) / p.length);
  }

  /* ---------- 判定 ---------- */
  function judge(it, picked) {
    var box = $('qOpts');
    box.classList.add('locked');

    var correctVals;
    if (it.type === 'judge') {
      correctVals = [String(it.ans)];
    } else {
      correctVals = it.ans.split('');
    }
    var ok;
    if (it.type === 'multi') {
      var sel = picked.slice().sort().join('');
      ok = sel === it.ans.split('').sort().join('');
    } else {
      ok = picked[0] === correctVals[0];
    }

    var btns = box.querySelectorAll('.opt');
    for (var i = 0; i < btns.length; i++) {
      var val = btns[i].getAttribute('data-val');
      if (correctVals.indexOf(val) >= 0) {
        btns[i].classList.add('correct');
      } else if (picked.indexOf(val) >= 0) {
        btns[i].classList.add('wrong');
      } else {
        btns[i].classList.add('dim');
      }
    }

    var fid = it.type + ':' + pool().indexOf(it);
    state.done[fid] = true;
    if (ok) { state.right++; } else { state.wrong++; }
    save();
    renderStats();

    $('qFeedTitle').textContent = ok ? '✓ 回答正确' : '✗ 回答错误';
    var fans = $('qFeedAns');
    if (ok) {
      fans.hidden = true;
    } else {
      fans.hidden = false;
      var ansText = it.type === 'judge' ? (it.ans ? '正确' : '错误') : it.ans;
      fans.innerHTML = '正确答案：<b>' + esc(ansText) + '</b>';
    }
    $('qFeed').hidden = false;
    $('qExpRow').textContent = it.exp;
    $('qExp').hidden = false;

    $('confirmBtn').hidden = true;
    $('actions').classList.remove('has-confirm');

    var p = pool();
    if (ok && state.qi < p.length - 1) {
      state.timer = setTimeout(function () {
        state.timer = null;
        state.qi++;
        renderQuiz();
      }, 900);
    } else if (ok) {
      toast('已是最后一题');
    }
  }

  function submitMulti() {
    var p = pool();
    var it = p[state.qi];
    var picked = [];
    var btns = $('qOpts').querySelectorAll('.opt.picked');
    for (var i = 0; i < btns.length; i++) picked.push(btns[i].getAttribute('data-val'));
    if (!picked.length) return;
    judge(it, picked);
  }

  /* ---------- 渲染：简答 ---------- */
  function renderShort() {
    var n = SHORTS.length;
    if (state.si >= n) state.si = 0;
    var it = SHORTS[state.si];
    $('sNo').textContent = '第 ' + (state.si + 1) + ' / ' + n + ' 题';
    $('sText').textContent = it.q;
    $('sAnsRow').innerHTML = it.a.split('\n').map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('');
    $('prevBtn').disabled = state.si === 0;
    $('prevBtn').textContent = '上一题';
    $('nextBtn').textContent = '下一题';
    $('confirmBtn').hidden = true;
    $('actions').classList.remove('has-confirm');
    setBar($('sBar'), (state.si + 1) / n);
  }

  /* ---------- 渲染：背诵 ---------- */
  function renderRecite() {
    var p = rpool();
    if (state.ri >= p.length) state.ri = 0;
    var it = p[state.ri];
    $('rNo').textContent = '第 ' + (state.ri + 1) + ' / ' + p.length + ' 条';
    $('rLabel').textContent = it.sec ? it.ch + ' · ' + it.sec : it.ch;
    $('rTitle').textContent = it.title;
    $('rBody').textContent = it.body;
    $('prevBtn').disabled = state.ri === 0;
    $('prevBtn').textContent = '上一条';
    $('nextBtn').textContent = '下一条';
    $('confirmBtn').hidden = true;
    $('actions').classList.remove('has-confirm');
    setBar($('rBar'), (state.ri + 1) / p.length);
  }

  /* ---------- 导航 ---------- */
  function next() {
    cancelTimer();
    if (state.view === 'quiz') {
      var p = pool();
      if (state.qi < p.length - 1) { state.qi++; renderQuiz(); }
      else toast('已是最后一题');
    } else if (state.view === 'short') {
      if (state.si < SHORTS.length - 1) { state.si++; renderShort(); }
      else toast('已是最后一题');
    } else {
      var rp = rpool();
      if (state.ri < rp.length - 1) { state.ri++; renderRecite(); }
      else toast('已是最后一条');
    }
  }
  function prev() {
    cancelTimer();
    if (state.view === 'quiz') {
      if (state.qi > 0) { state.qi--; renderQuiz(); }
    } else if (state.view === 'short') {
      if (state.si > 0) { state.si--; renderShort(); }
    } else {
      if (state.ri > 0) { state.ri--; renderRecite(); }
    }
  }

  function render() {
    if (state.view === 'quiz') renderQuiz();
    else if (state.view === 'short') renderShort();
    else renderRecite();
  }

  /* ---------- 事件 ---------- */
  $('tabs').addEventListener('click', function (e) {
    var c = e.target.closest('.chip');
    if (c) setView(c.getAttribute('data-view'));
  });

  $('quizChips').addEventListener('click', function (e) {
    var c = e.target.closest('.chip');
    if (!c) return;
    cancelTimer();
    state.mode = c.getAttribute('data-mode');
    state.qi = 0;
    renderQuizChips();
    renderQuiz();
  });

  $('recChips').addEventListener('click', function (e) {
    var c = e.target.closest('.chip');
    if (!c) return;
    state.rch = c.getAttribute('data-ch');
    state.ri = 0;
    renderRecChips();
    renderRecite();
  });

  $('qOpts').addEventListener('click', function (e) {
    var opt = e.target.closest('.opt');
    if (!opt || $('qOpts').classList.contains('locked')) return;
    var p = pool();
    var it = p[state.qi];
    if (it.type === 'multi') {
      opt.classList.toggle('picked');
      var any = $('qOpts').querySelector('.opt.picked');
      $('confirmBtn').disabled = !any;
    } else {
      judge(it, [opt.getAttribute('data-val')]);
    }
  });

  $('confirmBtn').addEventListener('click', submitMulti);
  $('prevBtn').addEventListener('click', prev);
  $('nextBtn').addEventListener('click', next);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') prev();
    if (e.key === 'ArrowRight') next();
  });

  /* ---------- 启动 ---------- */
  load();
  renderStats();
  renderQuizChips();
  renderRecChips();
  $('footQuiz').textContent = '单选 ' + DB.single.length + ' · 多选 ' + DB.multi.length + ' · 判断 ' + DB.judge.length + ' · 数据保存在本设备';
  $('footShort').textContent = '共 ' + SHORTS.length + ' 题 · 题目与答案同屏，点击下方按钮切换';
  $('footRecite').textContent = '共 ' + POINTS.length + ' 个知识点 · 一个知识点一页';
  setView('quiz');

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
})();
