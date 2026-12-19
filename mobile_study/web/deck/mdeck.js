/* ==========================================================
   휴대폰용 슬라이드 엔진 (slides/assets/js/deck.js 를 대신한다)

   읽기 모드(read)  : 세로 화면. 한 장을 한 단으로 다시 배치해 위아래로 읽는다.
   원본 모드(stage) : 가로 화면. 1280×720 원본을 화면에 맞춰 그대로 보여 준다.

   앱(부모 창)이 window.DeckHost 로 상태를 받고, window.MDeck 으로 조작한다.
   앱 없이 이 파일만 열어도 동작한다.
   ========================================================== */
(function () {
  'use strict';
  const deck = document.querySelector('.deck');
  const slides = Array.from(deck.querySelectorAll(':scope > section.slide')), total = slides.length;
  const host = (window.parent !== window && window.parent.DeckHost) || {};
  const root = document.documentElement;
  const ready = new Set();                         // 수식과 코드 색칠을 마친 슬라이드
  let cur = -1, mode = '', width = 560, allowed = null;

  /* ---------- 제목 ---------- */
  const titles = slides.map(s => {
    const h = s.querySelector('h1, h2');
    return (s.dataset.title || (h ? h.textContent : '(슬라이드)')).replace(/\$|\\[a-z]+|[{}]/g, '').replace(/\s+/g, ' ').trim();
  });

  /* ---------- 한 장을 처음 볼 때 한 번만 준비한다 ---------- */
  const DELIMS = [{ left: '$$', right: '$$', display: true }, { left: '\\(', right: '\\)', display: false }, { left: '$', right: '$', display: false }];
  function prepare(i) {
    if (ready.has(i)) return; ready.add(i);
    const s = slides[i];
    if (window.renderMathInElement) window.renderMathInElement(s, { delimiters: DELIMS, throwOnError: false, ignoredClasses: ['no-math'] });
    if (window.hljs) s.querySelectorAll('pre code').forEach(el => window.hljs.highlightElement(el));
    wrap(s);
    const q = s.querySelector('.quiz .ans');
    if (q) {
      const b = document.createElement('button');
      b.className = 'btn showans'; b.textContent = '답 보기';
      b.addEventListener('click', () => q.classList.add('visible'));
      q.before(b);
    }
  }
  /* 화면보다 넓은 것은 저마다의 상자 안에서 옆으로 민다 */
  function wrap(s) {
    const box = (cls, kids, parent, before) => { const d = document.createElement('div'); d.className = cls; parent.insertBefore(d, before || null); kids.forEach(k => d.appendChild(k)); };
    s.querySelectorAll('.eq').forEach(e => { if (!e.querySelector(':scope > .sx')) box('sx', [...e.childNodes].filter(n => !(n.classList && n.classList.contains('tag'))), e); });
    s.querySelectorAll('table.tbl').forEach(t => { if (!t.parentElement.classList.contains('sx')) box('sx', [t], t.parentElement, t.nextSibling); });
    s.querySelectorAll('pre.dc').forEach(p => { if (!p.querySelector(':scope > .sx')) box('sx', [...p.childNodes], p); });
  }

  /* ---------- 크기 맞추기 ---------- */
  const wide = () => root.clientWidth;              // innerWidth 는 넘치는 내용이 있으면 함께 커져서 쓰지 않는다
  function scale() {
    if (mode === 'stage') {
      deck.style.zoom = '';
      deck.style.transform = 'translate(-50%, -50%) scale(' + Math.min(innerWidth / 1280, innerHeight / 720) + ')';
    } else {
      deck.style.transform = ''; deck.style.width = width + 'px'; deck.style.zoom = wide() / width;
      root.style.setProperty('--vh', innerHeight * width / wide() + 'px');
    }
    if (mode === 'stage') deck.style.width = '';
  }
  const FLOOR = { eq: 19 / 560, pre: 15 / 560 };               // 이보다 작아지면 줄이지 않고 옆으로 밀게 둔다
  function fitRead(s) {
    s.querySelectorAll('.fc').forEach(f => { const a = f.parentElement.clientWidth; f.style.zoom = a && f.offsetWidth > a ? a / f.offsetWidth : ''; });
    for (const [sel, kind, base] of [['.eq', 'eq', 26], ['pre', 'pre', 18]]) s.querySelectorAll(sel).forEach(e => {
      const sx = e.querySelector('.sx, code') || e, set = v => e.style.setProperty('--fs', v + 'px');
      set(base);
      if (!sx.clientWidth) return;
      const need = base * sx.clientWidth / sx.scrollWidth;
      if (need < base) set(Math.max(FLOOR[kind] * width, Math.floor(need * 4) / 4 - 0.25));
    });
    s.querySelectorAll('.sx, pre code').forEach(x => x.classList.toggle('more', x.scrollWidth > x.clientWidth + 2));
  }
  function fitStage(s) {                           // 원본 deck.js 의 autoFit 과 같다
    s.querySelectorAll('pre, .eq').forEach(el => {
      if (el.dataset.fit) return; el.dataset.fit = '1';
      let fs = parseFloat(getComputedStyle(el).fontSize), n = 0;
      while (el.scrollWidth > el.clientWidth + 1 && fs > 11 && n++ < 60) { fs -= 0.5; el.style.fontSize = fs + 'px'; }
      if (n > 0 && fs > 12) el.style.fontSize = (fs - 1) + 'px';
    });
  }
  const fit = i => (mode === 'stage' ? fitStage : fitRead)(slides[i]);

  /* ---------- 데모 ---------- */
  const demos = s => s.querySelectorAll('[data-demo]');
  function enter(s) {
    demos(s).forEach(el => {
      const D = window.Demos || {}, name = el.dataset.demo;
      if (el._demo && el._mode !== mode && name !== 'taxonomy' && name !== 'compare') {   // 화면 너비가 달라졌으니 다시 그린다
        if (el._demo.leave) el._demo.leave();
        const fresh = el.cloneNode(false); el.replaceWith(fresh); el = fresh;
      }
      if (!el._demo && D[name]) { try { el._demo = D[name](el) || {}; } catch (e) { console.error(e); el._demo = {}; } }
      el._mode = mode;
      if (el._demo && el._demo.enter) el._demo.enter();
    });
  }
  const leave = s => demos(s).forEach(el => { if (el._demo && el._demo.leave) el._demo.leave(); });
  function canvasWidth(parent, w) {
    if (mode !== 'read') return w;
    const a = Math.floor(parent.clientWidth);
    return a > 100 ? Math.min(w, a) : Math.min(w, width - 100);
  }

  /* ---------- 이동 ---------- */
  const frags = i => Array.from(slides[i].querySelectorAll('.frag'));
  const shown = i => frags(i).filter(f => f.classList.contains('visible')).length;
  const setFrags = (i, n) => frags(i).forEach((f, k) => { if (mode === 'stage') f.classList.toggle('visible', k < n); });

  function go(i, frag) {
    i = Math.max(0, Math.min(total - 1, i));
    if (cur >= 0 && i !== cur) leave(slides[cur]);
    const moved = i !== cur, dir = i >= cur ? 'fwd' : 'bwd';
    cur = i;
    prepare(i);
    slides.forEach((s, k) => s.classList.toggle('active', k === i));
    root.dataset.dir = dir;
    if (moved) setFrags(i, frag === 'all' ? Infinity : 0);
    if (moved && mode === 'read') window.scrollTo(0, 0);
    enter(slides[i]); wrap(slides[i]); fit(i);                // 데모가 새로 그린 표와 수식도 감싼다
    if (location.hash !== '#' + (i + 1)) history.replaceState(null, '', '#' + (i + 1));
    if (host.changed) host.changed(state());
  }
  const state = () => ({ n: cur + 1, total, title: titles[cur], mode, deck: location.pathname.split('/').pop() });
  function target(d) {                             // 레슨에서는 그 레슨의 슬라이드만 넘긴다
    if (!allowed) return cur + d;
    const at = allowed.indexOf(cur + 1);
    if (at >= 0) return at + d in allowed ? allowed[at + d] - 1 : -1;
    const rest = d > 0 ? allowed.find(n => n > cur + 1) : allowed.filter(n => n < cur + 1).pop();
    return rest ? rest - 1 : -1;
  }
  function move(d) {
    if (mode === 'stage') {
      const f = frags(cur), n = shown(cur);
      if (d > 0 && n < f.length) { f[n].classList.add('visible'); return; }
      if (d < 0 && n > 0) { f[n - 1].classList.remove('visible'); return; }
    }
    const t = target(d);
    if (t < 0 || t >= total) { if (host.edge) host.edge(d); return; }
    go(t, d < 0 ? 'all' : 0);
  }
  function setMode(m) {
    if (m === mode) { scale(); if (cur >= 0) fit(cur); return; }
    mode = m; root.classList.toggle('read', m === 'read'); root.classList.toggle('stage', m === 'stage');
    scale();
    if (cur >= 0) { if (m === 'stage') setFrags(cur, Infinity); enter(slides[cur]); fit(cur); window.scrollTo(0, 0); }
  }

  /* ---------- 손가락 ---------- */
  let t0 = null;
  const zoomed = () => { const v = (host.viewport ? host.viewport() : window.visualViewport); return v && v.scale > 1.05; };
  const slidesSideways = el => { for (; el && el !== document.body; el = el.parentElement) if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true; return false; };
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    t0 = e.touches.length > 1 || zoomed() || e.target.closest('input, select, [data-demo] canvas') || slidesSideways(e.target) ? null : { x: t.clientX, y: t.clientY };
  }, { passive: true });
  /* 옆으로 미는 손짓은 우리가 맡는다. 그대로 두면 브라우저가 '미는 힘이 남은 스크롤'로 보고 다음에 누르는 한 번을 삼킨다 */
  document.addEventListener('touchmove', e => {
    if (!t0 || !e.cancelable) return;
    const t = e.touches[0], dx = Math.abs(t.clientX - t0.x), dy = Math.abs(t.clientY - t0.y);
    if (dx > 1.6 * dy) e.preventDefault();
  }, { passive: false });
  document.addEventListener('touchend', e => {
    if (!t0) return;
    const t = e.changedTouches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y; t0 = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > 1.6 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
  }, { passive: true });

  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (a) {
      const href = a.getAttribute('href');
      if (href[0] !== '#' && host.link) { e.preventDefault(); host.link(href); }
      return;
    }
    if (e.target.closest('[data-demo="compare"]')) setTimeout(() => { wrap(slides[cur]); fit(cur); });   // 두 장 비교: 내용을 새로 그린 뒤 다시 맞춘다
    if (!e.target.closest('button, input, select, label, summary, canvas') && host.tap) host.tap();
  });
  document.addEventListener('change', e => { if (e.target.closest('[data-demo="compare"]')) setTimeout(() => { wrap(slides[cur]); fit(cur); }); });
  document.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && !e.target.closest('input, select')) move(d); });

  window.addEventListener('resize', () => { scale(); if (cur >= 0) fit(cur); });
  window.addEventListener('hashchange', () => { const n = parseInt(location.hash.slice(1), 10); if (n && n - 1 !== cur) go(n - 1); });

  window.MDeck = {
    go: n => go(n - 1), next: () => move(1), prev: () => move(-1), setMode, state, titles, canvasWidth,
    allow(list) { allowed = list; },
    setWidth(w) { width = w; if (mode === 'read') { scale(); const s = slides[cur]; demos(s).forEach(el => { el._mode = ''; }); enter(s); fit(cur); } },
    /* 검사용: 보이는 폭을 벗어난 요소를 찾는다 */
    overflow() {
      const s = slides[cur], W = mode === 'stage' ? s.getBoundingClientRect().right : wide(), bad = [];
      s.querySelectorAll('*').forEach(el => {
        if (el.closest('.katex-mathml, svg') || (mode === 'stage' && el.closest('aside.notes'))) return;
        for (let p = el.parentElement; p && p !== s; p = p.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)) return;
        const b = el.getBoundingClientRect(); if (!b.width || !b.height) return;
        if (b.right > W + 1.5 || b.left < -1.5) bad.push(el.tagName.toLowerCase() + '.' + String(el.className.baseVal === undefined ? el.className : '').split(' ').join('.') + ':' + Math.round(b.left) + '~' + Math.round(b.right));
      });
      return bad;
    },
  };

  /* ---------- 시작 ---------- */
  function boot() {
    const n = parseInt(location.hash.slice(1), 10);
    if (host.width) width = host.width();
    allowed = host.allowed ? host.allowed() : null;
    setMode(host.mode ? host.mode() : innerWidth > innerHeight ? 'stage' : 'read');
    go(n ? n - 1 : 0);
    root.classList.add('booted');
    if (document.fonts) document.fonts.ready.then(() => fit(cur));
    if (host.ready) host.ready();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
