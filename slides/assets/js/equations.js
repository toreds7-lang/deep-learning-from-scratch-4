/* 수식 한눈에 보기: 지도(1번 슬라이드), 장별 슬라이드, 상세 보기.
   deck.js보다 먼저 실행되어 슬라이드를 만들어 둔다. */
(function () {
  'use strict';
  const { list, parts, panels, fam, macros, files } = window.EQ;
  const deck = document.querySelector('.deck');
  const by = {}; list.forEach(e => { by[e.n] = e; e.out = []; });
  list.forEach(e => e.u.forEach(b => by[b].out.push(e.n)));
  const label = e => e.label || (e.n[0] === 'x' ? '번호 없음' : e.n);
  const el = (tag, cls, html) => { const x = document.createElement(tag); if (cls) x.className = cls; if (html !== undefined) x.innerHTML = html; return x; };
  const tex = (t, box) => window.katex.render(t, box, { displayMode: true, throwOnError: false, strict: false, macros: Object.assign({}, macros) });

  function card(e, withDesc) {
    const c = el('div', 'ecard f-' + e.f + (e.k ? ' key' : ''));
    c.dataset.n = e.n; c.tabIndex = withDesc ? 0 : -1; c.setAttribute('role', 'button');
    c.innerHTML = '<div class="hd"><span class="no">' + label(e) + '</span><span class="nm">' + e.name + '</span>' +
      (withDesc ? '<span class="ds">' + e.d + '</span>' : '') + '</div><div class="tx"><span class="in"></span></div>';
    tex(e.t, c.querySelector('.in'));
    return c;
  }
  /* 상자보다 넓은 수식을 줄인다 (화면 배율과 무관한 레이아웃 크기 사용) */
  function shrink(box) {
    box.style.fontSize = '';
    const inn = box.querySelector('.in'), cs = getComputedStyle(box);
    const room = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
    if (inn.offsetWidth > room) box.style.fontSize = parseFloat(cs.fontSize) * room / inn.offsetWidth * 0.99 + 'px';
    const high = box.closest('.eqpart') ? box.clientHeight - 2 : Infinity;
    if (inn.offsetHeight > high) box.style.fontSize = parseFloat(getComputedStyle(box).fontSize) * high / inn.offsetHeight * 0.98 + 'px';
  }

  /* ---------- 지도 ---------- */
  const COL = 372, GAP = 46;
  const map = el('section', 'slide eqmap'); map.dataset.title = '수식 지도';
  map.innerHTML = '<div class="eqbar"><h2>수식 한눈에 보기</h2><button class="out" type="button">← 전체 보기</button><div class="fams">' +
    Object.keys(fam).map(f => '<button type="button" class="f-' + f + '" data-f="' + f + '" aria-pressed="false">' + fam[f].name + '</button>').join('') +
    '</div></div><div class="vp"><div class="world"></div></div><div class="loupe"><div class="cap"></div><div class="tx"><span class="in"></span></div></div>' +
    '<div class="maphint">수식에 마우스를 올리면 크게 보기 · 클릭하면 확대, 한 번 더 클릭하면 유도 과정 · 진한 카드는 핵심 식</div>' +
    '<aside class="notes">화살표는 핵심 식 사이의 연결입니다. 수식에 마우스를 올리면 그 식의 바탕이 되는 식과 그 식을 쓰는 식이 모두 표시됩니다. 숫자 키 1–9와 0으로 각 장(0은 10장)을 확대하고, Esc로 돌아갑니다. 휠로 확대하고 끌어서 옮길 수도 있습니다.</aside>';
  deck.appendChild(map);
  const vp = map.querySelector('.vp'), world = map.querySelector('.world'), loupe = map.querySelector('.loupe');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.innerHTML = '<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:context-stroke;stroke:none;opacity:1"/></marker></defs><g></g>';
  world.appendChild(svg);
  const nodes = {}, pbox = {};
  panels.forEach(p => {
    const b = el('div', 'epanel', '<h3>' + p.title + '</h3><div class="cards"></div>');
    b.dataset.id = p.id;
    b.style.left = p.x * (COL + GAP) + 'px';
    b.style.width = p.span * COL + (p.span - 1) * GAP + 'px';
    const cs = b.querySelector('.cards'); cs.style.columnCount = p.span;
    list.filter(e => p.parts.includes(e.p)).forEach(e => { nodes[e.n] = card(e, false); nodes[e.n].dataset.panel = p.id; cs.appendChild(nodes[e.n]); });
    world.appendChild(b); pbox[p.id] = b;
  });

  let W = 1, H = 1, fitK = 1, k = 1, tx = 0, ty = 0, rects = {};
  function apply(anim) {
    world.classList.toggle('anim', !!anim);
    world.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + k + ')';
    map.classList.toggle('zoomed', k > fitK * 1.05);
  }
  function overview(anim) { k = fitK; tx = (vp.clientWidth - W * k) / 2; ty = (vp.clientHeight - H * k) / 2; hideLoupe(); apply(anim); }
  function zoomTo(id) {
    const b = pbox[id], w = b.offsetWidth, h = b.offsetHeight;
    k = Math.min((vp.clientWidth - 24) / w, (vp.clientHeight - 24) / h, 1.6);
    tx = (vp.clientWidth - w * k) / 2 - b.offsetLeft * k; ty = (vp.clientHeight - h * k) / 2 - b.offsetTop * k;
    hideLoupe(); apply(true);
  }
  function layout() {
    Object.values(nodes).forEach(c => shrink(c.querySelector('.tx')));
    panels.forEach(p => { pbox[p.id].style.height = ''; });
    const top = Math.max(...panels.filter(p => p.row === 0).map(p => pbox[p.id].offsetHeight));
    const y1 = top + 64;
    panels.forEach(p => { pbox[p.id].style.top = (p.row ? y1 : 0) + 'px'; });
    panels.filter(p => p.under).forEach(p => { const a = pbox[p.under]; pbox[p.id].style.top = a.offsetTop + a.offsetHeight + 40 + 'px'; });
    W = Math.max(...panels.map(p => pbox[p.id].offsetLeft + pbox[p.id].offsetWidth));
    H = Math.max(...panels.map(p => pbox[p.id].offsetTop + pbox[p.id].offsetHeight));
    world.style.width = W + 'px'; world.style.height = H + 'px';
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    /* 카드 위치(지도 좌표) */
    world.classList.remove('anim'); world.style.transform = 'none';
    const o = world.getBoundingClientRect(), s = o.width / W;
    Object.keys(nodes).forEach(n => { const q = nodes[n].getBoundingClientRect(); rects[n] = { x: (q.left - o.left) / s, y: (q.top - o.top) / s, w: q.width / s, h: q.height / s }; });
    fitK = Math.min((vp.clientWidth - 16) / W, (vp.clientHeight - 12) / H);
    base(); overview(false);
  }
  /* ---------- 화살표 ---------- */
  const g = svg.querySelector('g');
  function path(a, b, hot) {
    const A = rects[a], B = rects[b], p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const ax = A.x + A.w / 2, ay = A.y + A.h / 2, bx = B.x + B.w / 2, by_ = B.y + B.h / 2;
    let d;
    if (Math.abs(ax - bx) < A.w / 2) {                       /* 같은 열: 옆으로 돌아간다 */
      const x = A.x, m = 20 + Math.min(16, Math.abs(ay - by_) / 60);
      d = 'M' + x + ' ' + ay + 'C' + (x - m) + ' ' + ay + ' ' + (B.x - m) + ' ' + by_ + ' ' + (B.x - 2) + ' ' + by_;
    } else {
      const r = bx > ax, x1 = r ? A.x + A.w : A.x, x2 = r ? B.x - 2 : B.x + B.w + 2, m = Math.max(40, Math.abs(x2 - x1) / 2) * (r ? 1 : -1);
      d = 'M' + x1 + ' ' + ay + 'C' + (x1 + m) + ' ' + ay + ' ' + (x2 - m) + ' ' + by_ + ' ' + x2 + ' ' + by_;
    }
    p.setAttribute('d', d); p.setAttribute('marker-end', 'url(#ah)'); if (hot) p.setAttribute('class', 'hot');
    g.appendChild(p);
  }
  function base() { g.innerHTML = ''; list.forEach(e => e.u.forEach(b => { if (e.k && by[b].k) path(b, e.n, false); })); }

  let famOn = null;
  function clearFocus() {
    world.classList.remove('focus'); Object.values(nodes).forEach(c => c.classList.remove('rel', 'self')); base();
    if (famOn) { world.classList.add('focus'); list.forEach(e => { if (e.f === famOn) nodes[e.n].classList.add('rel'); }); }
  }
  function focus(n) {
    clearFocus(); const e = by[n];
    world.classList.add('focus'); Object.values(nodes).forEach(c => c.classList.remove('rel'));
    nodes[n].classList.add('self');
    e.u.forEach(b => { nodes[b].classList.add('rel'); path(b, n, true); });
    e.out.forEach(b => { nodes[b].classList.add('rel'); path(n, b, true); });
  }
  function hideLoupe() { loupe.classList.remove('on'); }
  function showLoupe(n) {
    const e = by[n], c = nodes[n].getBoundingClientRect(), v = vp.getBoundingClientRect();
    loupe.className = 'loupe on f-' + e.f;
    loupe.querySelector('.cap').innerHTML = '<b>' + label(e) + ' ' + e.name + '</b> · ' + e.d;
    tex(e.t, loupe.querySelector('.in'));
    const low = c.top + c.height / 2 > v.top + v.height / 2;
    loupe.style.top = low ? '66px' : 'auto'; loupe.style.bottom = low ? 'auto' : '48px';
  }
  world.addEventListener('mouseover', ev => {
    const c = ev.target.closest('.ecard'); if (!c || drag) return;
    if (c.contains(ev.relatedTarget)) return;
    focus(c.dataset.n); if (!map.classList.contains('zoomed')) showLoupe(c.dataset.n);
  });
  world.addEventListener('mouseout', ev => {
    const c = ev.target.closest('.ecard'); if (!c || c.contains(ev.relatedTarget)) return;
    clearFocus(); hideLoupe();
  });

  /* ---------- 끌기 · 휠 · 클릭 ---------- */
  let drag = null, moved = false;
  const scaleNow = () => vp.getBoundingClientRect().width / vp.offsetWidth;
  vp.addEventListener('pointerdown', ev => { if (ev.button) return; drag = { x: ev.clientX, y: ev.clientY, tx, ty }; moved = false; });
  window.addEventListener('pointermove', ev => {
    if (!drag) return; const s = scaleNow(), dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true; vp.classList.add('drag');
    if (k > fitK * 1.05) { tx = drag.tx + dx / s; ty = drag.ty + dy / s; apply(false); }
  });
  window.addEventListener('pointerup', () => { drag = null; vp.classList.remove('drag'); });
  window.addEventListener('pointercancel', () => { drag = null; vp.classList.remove('drag'); });
  /* 지도에서 끌 때 deck.js의 좌우 밀기가 슬라이드를 넘기지 않게 한다 */
  vp.addEventListener('touchstart', ev => { if (map.classList.contains('zoomed')) ev.stopPropagation(); }, { passive: true });
  vp.addEventListener('wheel', ev => {
    ev.preventDefault();
    const v = vp.getBoundingClientRect(), s = scaleNow(), mx = (ev.clientX - v.left) / s, my = (ev.clientY - v.top) / s;
    const nk = Math.max(fitK, Math.min(2.2, k * Math.exp(-ev.deltaY * 0.0015)));
    if (nk <= fitK * 1.01) { overview(false); return; }
    tx = mx - (mx - tx) * nk / k; ty = my - (my - ty) * nk / k; k = nk; hideLoupe(); apply(false);
  }, { passive: false });
  vp.addEventListener('click', ev => {
    if (moved) { moved = false; return; }
    const c = ev.target.closest('.ecard'), p = ev.target.closest('.epanel');
    if (c && map.classList.contains('zoomed')) open(c.dataset.n);
    else if (p) zoomTo(p.dataset.id);
    else overview(true);
  });
  map.querySelector('.out').addEventListener('click', () => overview(true));
  map.querySelector('.fams').addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    famOn = famOn === b.dataset.f ? null : b.dataset.f;
    map.querySelectorAll('.fams button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.f === famOn)));
    clearFocus();
  });

  /* ---------- 장별 슬라이드 ---------- */
  parts.forEach(p => {
    const es = list.filter(e => e.p === p.p), one = es.length <= 5, rows = one ? es.length : Math.ceil(es.length / 2);
    const s = el('section', 'slide eqpart'); s.dataset.title = p.title;
    s.innerHTML = '<h2>' + p.title + ' <span class="en">' + p.sub + '</span></h2><div class="grid' + (one ? ' one' : '') + (rows <= 5 && es.length <= 8 ? ' roomy' : '') + '"></div>';
    const grid = s.querySelector('.grid'); grid.style.gridTemplateRows = one ? es.map(e => 'minmax(0,' + (e.tall || 1) + 'fr)').join(' ') : 'repeat(' + rows + ', minmax(0, 1fr))';
    es.forEach(e => grid.appendChild(card(e, true)));
    grid.addEventListener('click', ev => { const c = ev.target.closest('.ecard'); if (c) open(c.dataset.n); });
    deck.appendChild(s);
  });

  /* ---------- 상세 보기 ---------- */
  const det = el('div', 'edetail'); deck.appendChild(det);
  let cur = null;
  function open(n) {
    const e = by[n], sl = e.s.split(':'); cur = n;
    const dv = (window.DERIV ? window.DERIV.list : []).filter(d => d.eq.includes(n));   /* 단계별 유도가 있는 곳 */
    const chips = a => a.length ? '<div class="chips">' + a.map(m => '<button type="button" class="f-' + by[m].f + '" data-n="' + m + '">' + (m[0] === 'x' ? '' : label(by[m]) + ' ') + by[m].name + '</button>').join('') + '</div>' : '<span class="none">없음</span>';
    det.className = 'edetail on f-' + e.f;
    det.innerHTML = '<div class="box" role="dialog" aria-label="' + e.name + '"><button type="button" class="x">닫기</button>' +
      '<div class="top"><span class="no">' + label(e) + '</span><h3>' + e.name + '</h3><span class="fm">' + fam[e.f].name + '</span></div>' +
      '<div class="tx"><span class="in"></span></div><p>' + e.d + '</p>' +
      '<div class="links"><div><h4>바탕이 되는 식</h4>' + chips(e.u) + '</div><div><h4>이 식을 쓰는 식</h4>' + chips(e.out) + '</div></div>' +
      '<div class="acts"><a class="go" href="' + files[sl[0]] + '.html#' + sl[1] + '">강의 슬라이드 열기 (' + sl[0] + '장 ' + sl[1] + '번)</a>' + dv.map(d => '<a class="go" href="derivations.html#' + d.id + '">전체 유도: ' + d.t + '</a>').join('') + '<button type="button" class="loc">지도에서 위치 보기</button></div></div>';
    tex(e.full || e.t, det.querySelector('.in')); const box = det.querySelector('.box'), t = det.querySelector('.tx'); shrink(t);
    for (let fs = parseFloat(getComputedStyle(t).fontSize); box.scrollHeight > box.clientHeight + 1 && fs > 13; fs -= 0.5) t.style.fontSize = fs + 'px';
  }
  function close() { det.classList.remove('on'); cur = null; }
  det.addEventListener('click', ev => {
    const b = ev.target.closest('button');
    if (ev.target === det || (b && b.classList.contains('x'))) return close();
    if (b && b.dataset.n) return open(b.dataset.n);
    if (b && b.classList.contains('loc')) { const n = cur; close(); location.hash = '#1'; zoomTo(nodes[n].dataset.panel); focus(n); }
  });
  document.addEventListener('click', ev => { if (ev.target.closest('.navbtn, .menu-panel li')) close(); });

  /* 상세 보기가 열려 있거나 지도가 확대된 동안의 키를 deck.js보다 먼저 처리 */
  window.addEventListener('keydown', ev => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || document.querySelector('.menu-panel.open')) return;
    const stop = () => { ev.preventDefault(); ev.stopPropagation(); };
    if (cur) {
      const i = list.indexOf(by[cur]);
      if (ev.key === 'Escape') { close(); stop(); }
      else if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown' || ev.key === 'PageDown') { if (i < list.length - 1) open(list[i + 1].n); stop(); }
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' || ev.key === 'PageUp') { if (i > 0) open(list[i - 1].n); stop(); }
      else if (ev.key === 'Tab' || ev.key === 'Enter' || ev.key === ' ') ev.stopPropagation();
      return;
    }
    const f = document.activeElement;
    if ((ev.key === 'Enter' || ev.key === ' ') && f && f.closest('.eqpart.active .ecard')) { open(f.dataset.n); stop(); return; }
    if (!map.classList.contains('active')) return;
    if (ev.key === 'Escape' && map.classList.contains('zoomed')) { overview(true); clearFocus(); stop(); }
    else if (/^[0-9]$/.test(ev.key)) { zoomTo(ev.key === '0' ? '10' : ev.key); stop(); }
  }, true);

  /* ---------- 시작 ---------- */
  function fitAll() { layout(); deck.querySelectorAll('.eqpart .tx').forEach(shrink); }
  window.addEventListener('beforeprint', () => { close(); famOn = null; clearFocus(); overview(false); });
  fitAll();
  document.fonts.ready.then(fitAll);
})();
