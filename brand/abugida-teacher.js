/* =====================================================================
   ABUGIDA LEARNING · STANDARD TEACHER WORKSPACE  (v1)
   Part of the brand layer. Hidden on every page load; opened from the
   "Teacher Workspace" button in the Abugida header.
   - If the resource already has its own NotebookLM teacher workspace
     (toggleWorkspaceMode + #teacher-workspace), the button opens that one.
   - Otherwise this file provides the standard Abugida workspace:
     Board (pens, sizes, eraser, undo, clear, graph paper) and Notes.
   No code in the original resource is changed.
   ===================================================================== */
(function () {
  'use strict';
  var btn = null, panel = null, lastFocus = null;

  function native() {
    return typeof window.toggleWorkspaceMode === 'function' && document.getElementById('teacher-workspace');
  }
  function nativeOpen() {
    try { return typeof appState !== 'undefined' && appState.workspaceMode && appState.workspaceMode !== 'closed'; } catch (e) { return false; }
  }
  function setLabel(open) {
    if (!btn) return;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    var t = btn.querySelector('.ab-tw-btn-text');
    if (t) t.textContent = open ? 'Close Workspace' : 'Teacher Workspace';
    btn.classList.toggle('is-open', open);
  }

  /* ---------- standard workspace ---------- */
  var COLORS = [['Navy', '#16213E'], ['Royal blue', '#3158C8'], ['Gold', '#DBA406'], ['Red', '#C0392B']];
  var SIZES = [['Thin', 3], ['Medium', 6], ['Thick', 12]];
  var state = { color: COLORS[0][1], size: 6, eraser: false, grid: false, strokes: [], cur: null, armedClear: false, wide: false };
  var canvas, ctx, notesKey;

  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }

  function buildPanel() {
    var crumb = document.querySelector('.ab-header .ab-crumb');
    var badge = document.querySelector('.ab-header .ab-badge');
    var where = (crumb ? crumb.textContent.split('·').slice(-1)[0].trim() : '') + (badge ? ' · ' + badge.textContent : '');
    notesKey = 'abugida-notes:' + location.pathname.split('/').pop();
    panel = el('aside', { 'class': 'ab-tw', 'role': 'dialog', 'aria-label': 'Teacher workspace', 'hidden': '' });
    var sw = COLORS.map(function (c, i) {
      return '<button type="button" class="ab-tw-sw' + (i === 0 ? ' is-on' : '') + '" data-color="' + c[1] + '" aria-label="' + c[0] + ' pen" aria-pressed="' + (i === 0) + '"><span style="background:' + c[1] + '"></span></button>';
    }).join('');
    var sz = SIZES.map(function (s) {
      return '<button type="button" class="ab-tw-chip' + (s[1] === 6 ? ' is-on' : '') + '" data-size="' + s[1] + '" aria-pressed="' + (s[1] === 6) + '">' + s[0] + '</button>';
    }).join('');
    panel.innerHTML =
      '<div class="ab-tw-head"><div><span class="ab-tw-kicker">Teacher Workspace</span><span class="ab-tw-where">' + where.replace(/[<>&]/g, '') + '</span></div>' +
      '<div class="ab-tw-head-btns"><button type="button" class="ab-tw-chip ab-tw-wide" aria-pressed="false">Wide</button>' +
      '<button type="button" class="ab-tw-close" aria-label="Close teacher workspace">✕</button></div></div>' +
      '<div class="ab-tw-tabs" role="tablist"><button type="button" role="tab" class="ab-tw-tab is-on" aria-selected="true" data-tab="board">Board</button>' +
      '<button type="button" role="tab" class="ab-tw-tab" aria-selected="false" data-tab="notes">Notes</button></div>' +
      '<section class="ab-tw-board" data-pane="board">' +
      '<div class="ab-tw-tools"><div class="ab-tw-group">' + sw + '</div><div class="ab-tw-group">' + sz + '</div>' +
      '<div class="ab-tw-group"><button type="button" class="ab-tw-chip ab-tw-eraser" aria-pressed="false">Eraser</button>' +
      '<button type="button" class="ab-tw-chip ab-tw-grid" aria-pressed="false">Graph paper</button>' +
      '<button type="button" class="ab-tw-chip ab-tw-undo">Undo</button>' +
      '<button type="button" class="ab-tw-chip ab-tw-clear">Clear</button></div></div>' +
      '<div class="ab-tw-canvas-wrap"><canvas class="ab-tw-canvas" aria-label="Drawing board"></canvas></div></section>' +
      '<section class="ab-tw-notes" data-pane="notes" hidden><label class="ab-tw-label" for="ab-tw-notes-input">Lesson notes</label>' +
      '<textarea id="ab-tw-notes-input" class="ab-tw-textarea" placeholder="Talking points, reminders, questions to ask…"></textarea>' +
      '<p class="ab-tw-saved" aria-live="polite">Saved on this device only.</p></section>';
    document.body.appendChild(panel);
    canvas = panel.querySelector('canvas'); ctx = canvas.getContext('2d');

    panel.addEventListener('click', onClick);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    window.addEventListener('resize', function () { if (!panel.hidden) fit(); });
    var ta = panel.querySelector('textarea'), saved = panel.querySelector('.ab-tw-saved'), timer;
    try { ta.value = localStorage.getItem(notesKey) || ''; } catch (e) {}
    ta.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        try { localStorage.setItem(notesKey, ta.value); saved.textContent = 'Saved on this device only.'; }
        catch (e) { saved.textContent = 'Notes cannot be saved in this browser; copy them before closing.'; }
      }, 300);
    });
    panel.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); return; }
      e.stopPropagation();  /* keep page shortcuts (game keys, Space) from firing while typing or drawing */
    });
  }

  function onClick(e) {
    var t = e.target.closest('button'); if (!t) return;
    if (t.classList.contains('ab-tw-close')) return close();
    if (t.classList.contains('ab-tw-wide')) { state.wide = !state.wide; panel.classList.toggle('is-wide', state.wide); t.setAttribute('aria-pressed', state.wide); t.textContent = state.wide ? 'Narrow' : 'Wide'; return setTimeout(fit, 30); }
    if (t.dataset.tab) {
      panel.querySelectorAll('.ab-tw-tab').forEach(function (b) { var on = b === t; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); });
      panel.querySelectorAll('[data-pane]').forEach(function (p) { p.hidden = p.dataset.pane !== t.dataset.tab; });
      if (t.dataset.tab === 'board') setTimeout(fit, 30); else panel.querySelector('textarea').focus();
      return;
    }
    if (t.dataset.color) { state.color = t.dataset.color; state.eraser = false; press('.ab-tw-sw', t); press('.ab-tw-eraser', null); return; }
    if (t.dataset.size) { state.size = Number(t.dataset.size); press('[data-size]', t); return; }
    if (t.classList.contains('ab-tw-eraser')) { state.eraser = !state.eraser; t.classList.toggle('is-on', state.eraser); t.setAttribute('aria-pressed', state.eraser); return; }
    if (t.classList.contains('ab-tw-grid')) { state.grid = !state.grid; t.classList.toggle('is-on', state.grid); t.setAttribute('aria-pressed', state.grid); return redraw(); }
    if (t.classList.contains('ab-tw-undo')) { state.strokes.pop(); return redraw(); }
    if (t.classList.contains('ab-tw-clear')) {
      if (!state.armedClear) { state.armedClear = true; t.textContent = 'Click again to clear'; t.classList.add('is-warn'); setTimeout(function () { state.armedClear = false; t.textContent = 'Clear'; t.classList.remove('is-warn'); }, 2500); return; }
      state.strokes = []; state.armedClear = false; t.textContent = 'Clear'; t.classList.remove('is-warn'); return redraw();
    }
  }
  function press(sel, on) {
    panel.querySelectorAll(sel).forEach(function (b) { var v = b === on; b.classList.toggle('is-on', v); b.setAttribute('aria-pressed', v); });
  }

  function fit() {
    var wrap = canvas.parentNode, r = wrap.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(r.width * d)); canvas.height = Math.max(1, Math.round(r.height * d));
    canvas.style.width = r.width + 'px'; canvas.style.height = r.height + 'px';
    ctx.setTransform(d, 0, 0, d, 0, 0); redraw();
  }
  function redraw() {
    var w = canvas.width / (window.devicePixelRatio || 1), h = canvas.height / (window.devicePixelRatio || 1);
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h);
    if (state.grid) {
      ctx.strokeStyle = '#E3DFD4'; ctx.lineWidth = 1;
      for (var x = 0.5; x < w; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (var y = 0.5; y < h; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    }
    state.strokes.forEach(paint); if (state.cur) paint(state.cur);
  }
  function paint(s) {
    if (!s.pts.length) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = s.size;
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = s.erase ? '#FFFFFF' : s.color;
    ctx.beginPath(); ctx.moveTo(s.pts[0][0], s.pts[0][1]);
    if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] + 0.1, s.pts[0][1]);
    for (var i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i][0], s.pts[i][1]);
    ctx.stroke(); ctx.restore();
    if (s.erase && state.grid) { /* repaint grid lines under erased area on next full redraw */ }
  }
  function pos(e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function down(e) {
    e.preventDefault(); canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    state.cur = { color: state.color, size: state.eraser ? Math.max(18, state.size * 3) : state.size, erase: state.eraser, pts: [pos(e)] }; redraw();
  }
  function move(e) { if (!state.cur) return; state.cur.pts.push(pos(e)); redraw(); }
  function up() { if (!state.cur) return; state.strokes.push(state.cur); state.cur = null; redraw(); }

  function open() {
    if (!panel) buildPanel();
    lastFocus = document.activeElement;
    panel.hidden = false; document.documentElement.classList.add('ab-tw-open');
    setLabel(true); setTimeout(fit, 30);
    panel.querySelector('.ab-tw-close').focus();
  }
  function close() {
    if (!panel || panel.hidden) return;
    panel.hidden = true; document.documentElement.classList.remove('ab-tw-open'); setLabel(false);
    if (btn) btn.focus(); else if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- wiring ---------- */
  function init() {
    btn = document.querySelector('.ab-header .ab-tw-btn');
    if (!btn) return;
    if (native()) {
      btn.addEventListener('click', function () {
        try { window.toggleWorkspaceMode(window.innerWidth >= 1100 ? 'split' : 'overlay'); } catch (e) {}
        setLabel(nativeOpen());
      });
      var ws = document.getElementById('teacher-workspace'), shell = document.getElementById('lesson-shell');
      var sync = function () { setLabel(nativeOpen()); };
      if (window.MutationObserver) {
        var mo = new MutationObserver(sync);
        if (ws) mo.observe(ws, { attributes: true, attributeFilter: ['class'] });
        if (shell) mo.observe(shell, { attributes: true, attributeFilter: ['class'] });
      }
      sync();
    } else {
      btn.addEventListener('click', function () { if (panel && !panel.hidden) close(); else open(); });
      setLabel(false);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
