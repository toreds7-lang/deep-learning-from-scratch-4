/* ==========================================================
   Minimal slide engine (no dependencies)
   → / Space / PgDn : next      ← / PgUp : previous
   Home / End       : first / last
   M                : slide list (jump)     N : speaker notes
   F                : fullscreen            H : back to course index
   Print (Ctrl+P)   : one slide per page (fragments expanded)
   ========================================================== */
(function () {
  'use strict';
  const deck = document.querySelector('.deck');
  if (!deck) return;
  const slides = Array.from(deck.querySelectorAll(':scope > section.slide'));
  const total = slides.length;
  const chapterLabel = deck.dataset.chapter || '';
  const homeHref = deck.dataset.home || 'index.html';
  let cur = 0;

  /* ---------- chrome ---------- */
  const footer = document.createElement('div');
  footer.className = 'deck-footer';
  footer.innerHTML = '<span class="brand">밑바닥부터 시작하는 딥러닝 4 · <b>' + chapterLabel + '</b></span><span class="no"></span>';
  deck.appendChild(footer);
  const progress = document.createElement('div');
  progress.className = 'deck-progress';
  deck.appendChild(progress);

  slides.forEach((s, i) => {
    const pf = document.createElement('div');
    pf.className = 'print-footer';
    pf.textContent = chapterLabel + ' · ' + (i + 1) + ' / ' + total;
    s.appendChild(pf);
  });

  const toolbar = document.createElement('div');
  toolbar.className = 'toolbar';
  toolbar.innerHTML =
    '<a href="' + homeHref + '" title="강의 목차 (H)">⌂ 목차</a>' +
    '<button data-act="menu" title="슬라이드 목록 (M)">☰ 슬라이드</button>' +
    '<button data-act="notes" title="발표자 노트 (N)">✎ 노트</button>' +
    '<button data-act="full" title="전체 화면 (F)">⛶ 전체화면</button>';
  document.body.appendChild(toolbar);
  const prevBtn = document.createElement('button'); prevBtn.className = 'navbtn prev'; prevBtn.textContent = '‹';
  const nextBtn = document.createElement('button'); nextBtn.className = 'navbtn next'; nextBtn.textContent = '›';
  document.body.appendChild(prevBtn); document.body.appendChild(nextBtn);

  const notes = document.createElement('div');
  notes.className = 'notes-panel';
  notes.innerHTML = '<div class="hdr"><span>발표자 노트 · SPEAKER NOTES</span><span class="timer">00:00</span></div><div class="body"></div>';
  document.body.appendChild(notes);

  const menu = document.createElement('div');
  menu.className = 'menu-panel';
  menu.innerHTML = '<div class="box"><h3>' + chapterLabel + ' — 슬라이드 목록</h3><ol></ol>' +
    '<div class="keys"><span><kbd>→</kbd> <kbd>Space</kbd> 다음</span><span><kbd>←</kbd> 이전</span>' +
    '<span><kbd>M</kbd> 목록</span><span><kbd>N</kbd> 노트</span><span><kbd>F</kbd> 전체화면</span>' +
    '<span><kbd>H</kbd> 강의 목차</span><span><kbd>Ctrl</kbd>+<kbd>P</kbd> PDF 저장</span></div></div>';
  document.body.appendChild(menu);
  const menuList = menu.querySelector('ol');
  slides.forEach((s, i) => {
    const li = document.createElement('li');
    const h = s.querySelector('h1, h2');
    let title = s.dataset.title || (h ? h.textContent.trim() : '(슬라이드)');
    title = title.replace(/\s+/g, ' ');
    if (s.classList.contains('section-slide')) li.classList.add('sec');
    li.innerHTML = '<span class="no">' + (i + 1) + '</span><span></span>';
    li.lastChild.textContent = title;
    li.addEventListener('click', () => { closeMenu(); go(i, 0); });
    menuList.appendChild(li);
  });

  /* ---------- scale to fit ---------- */
  function fit() {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    deck.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
  }
  window.addEventListener('resize', fit);
  fit();

  /* ---------- fragments ---------- */
  function frags(i) { return Array.from(slides[i].querySelectorAll('.frag')); }
  function setFrags(i, n) { frags(i).forEach((f, k) => f.classList.toggle('visible', k < n)); }
  function shownFrags(i) { return frags(i).filter(f => f.classList.contains('visible')).length; }

  /* ---------- demos ---------- */
  function enterDemos(slide) {
    slide.querySelectorAll('[data-demo]').forEach(el => {
      if (!el._demo && window.Demos && window.Demos[el.dataset.demo]) {
        try { el._demo = window.Demos[el.dataset.demo](el) || {}; } catch (e) { console.error(e); el._demo = {}; }
      }
      if (el._demo && el._demo.enter) el._demo.enter();
    });
  }
  function leaveDemos(slide) {
    slide.querySelectorAll('[data-demo]').forEach(el => { if (el._demo && el._demo.leave) el._demo.leave(); });
  }

  /* ---------- navigation ---------- */
  function go(i, fragCount) {
    i = Math.max(0, Math.min(total - 1, i));
    if (i !== cur) leaveDemos(slides[cur]);
    slides.forEach((s, k) => {
      s.classList.toggle('active', k === i);
      s.classList.toggle('past', k < i);
    });
    const fc = fragCount === 'all' ? frags(i).length : (fragCount || 0);
    setFrags(i, fc);
    cur = i;
    footer.querySelector('.no').textContent = (i + 1) + ' / ' + total;
    progress.style.width = ((i + 1) / total * 100) + '%';
    deck.classList.toggle('hide-footer', slides[i].classList.contains('title-slide') || slides[i].classList.contains('no-footer'));
    const n = slides[i].querySelector('aside.notes');
    notes.querySelector('.body').innerHTML = n ? n.innerHTML : '<span style="color:#9A8270">(이 슬라이드에는 노트가 없습니다)</span>';
    menuList.querySelectorAll('li').forEach((li, k) => li.classList.toggle('cur', k === i));
    if (location.hash !== '#' + (i + 1)) history.replaceState(null, '', '#' + (i + 1));
    enterDemos(slides[i]);
  }
  function next() {
    const f = frags(cur), shown = shownFrags(cur);
    if (shown < f.length) { f[shown].classList.add('visible'); return; }
    if (cur < total - 1) go(cur + 1, 0);
  }
  function prev() {
    const shown = shownFrags(cur);
    if (shown > 0) { frags(cur)[shown - 1].classList.remove('visible'); return; }
    if (cur > 0) go(cur - 1, 'all');
  }

  function openMenu() { menu.classList.add('open'); const c = menuList.querySelector('.cur'); if (c) c.scrollIntoView({ block: 'center' }); }
  function closeMenu() { menu.classList.remove('open'); }
  function toggleNotes() { notes.classList.toggle('open'); }
  function toggleFull() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
    else document.exitFullscreen && document.exitFullscreen();
  }

  /* after using a demo control, give the keyboard (and presenter clicker) back to the deck */
  document.addEventListener('click', e => { const b = e.target.closest('button'); if (b) b.blur(); });
  document.addEventListener('change', e => { const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT')) t.blur(); });

  document.addEventListener('keydown', e => {
    const t = e.target;
    const typing = t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (menu.classList.contains('open')) { if (e.key === 'Escape' || e.key === 'm' || e.key === 'M') { closeMenu(); e.preventDefault(); } return; }
    if (typing) { if (e.key === 'Escape') t.blur(); return; }
    if (t && t.tagName === 'BUTTON') t.blur();
    switch (e.key) {
      case 'ArrowRight': case 'PageDown': case ' ': case 'Enter':
        next(); e.preventDefault(); break;
      case 'ArrowLeft': case 'PageUp': case 'Backspace':
        prev(); e.preventDefault(); break;
      case 'ArrowDown': next(); e.preventDefault(); break;
      case 'ArrowUp': prev(); e.preventDefault(); break;
      case 'Home': go(0, 0); e.preventDefault(); break;
      case 'End': go(total - 1, 'all'); e.preventDefault(); break;
      case 'm': case 'M': openMenu(); e.preventDefault(); break;
      case 'n': case 'N': toggleNotes(); e.preventDefault(); break;
      case 'f': case 'F': toggleFull(); e.preventDefault(); break;
      case 'h': case 'H': location.href = homeHref; break;
      case 'Escape': notes.classList.remove('open'); break;
    }
  });

  toolbar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act === 'menu') openMenu();
    if (b.dataset.act === 'notes') toggleNotes();
    if (b.dataset.act === 'full') toggleFull();
    b.blur();
  });
  prevBtn.addEventListener('click', e => { prev(); e.currentTarget.blur(); });
  nextBtn.addEventListener('click', e => { next(); e.currentTarget.blur(); });
  menu.addEventListener('click', e => { if (e.target === menu) closeMenu(); });

  let idleTimer;
  document.addEventListener('mousemove', () => {
    toolbar.classList.add('show');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => toolbar.classList.remove('show'), 2200);
  });

  /* touch swipe */
  let tx = null, ty = null;
  document.addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (tx === null) return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) { dx < 0 ? next() : prev(); }
    tx = ty = null;
  }, { passive: true });

  /* talk timer (starts on first navigation) */
  const t0 = Date.now();
  setInterval(() => {
    const s = Math.floor((Date.now() - t0) / 1000);
    notes.querySelector('.timer').textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }, 1000);

  window.addEventListener('hashchange', () => {
    const n = parseInt(location.hash.slice(1), 10);
    if (!isNaN(n) && n - 1 !== cur) go(n - 1, 0);
  });

  /* ---------- boot ---------- */
  function boot() {
    if (window.renderMathInElement) {
      renderMathInElement(document.body, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\(', right: '\\)', display: false },
          { left: '$', right: '$', display: false }
        ],
        throwOnError: false,
        ignoredClasses: ['no-math']
      });
    }
    if (window.hljs) document.querySelectorAll('pre code').forEach(el => window.hljs.highlightElement(el));
    const n = parseInt(location.hash.slice(1), 10);
    go(!isNaN(n) ? n - 1 : 0, 0);
    const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    fonts.then(() => { autoFit(); checkOverflow(); });
  }

  /* shrink code blocks / equations that are wider than their box */
  function autoFit() {
    document.querySelectorAll('.slide pre, .slide .eq').forEach(el => {
      let fs = parseFloat(getComputedStyle(el).fontSize), guard = 0;
      while (el.scrollWidth > el.clientWidth + 1 && fs > 11 && guard++ < 60) { fs -= 0.5; el.style.fontSize = fs + 'px'; }
      if (guard > 0 && fs > 12) el.style.fontSize = (fs - 1) + 'px';   // a little breathing room after shrinking
    });
  }
  /* authoring aid: list slides whose content spills outside the stage (see body[data-overflow]) */
  function checkOverflow() {
    const bad = [];
    slides.forEach((s, i) => {
      const r = s.getBoundingClientRect(), sc = r.width / 1280 || 1;
      let worst = 0, who = '';
      s.querySelectorAll('*').forEach(el => {
        if (el.closest('aside.notes, .katex-mathml, .print-footer, .katex svg')) return;
        const b = el.getBoundingClientRect(); if (!b.width && !b.height) return;
        const v = Math.max((b.bottom - r.bottom) / sc + 44, (b.right - r.right) / sc);
        if (v > worst) { worst = v; who = el.tagName.toLowerCase() + '.' + (el.className && el.className.baseVal === undefined ? String(el.className).split(' ')[0] : ''); }
      });
      if (worst > 0) bad.push((i + 1) + ':' + Math.round(worst) + ':' + who);
    });
    document.body.dataset.overflow = bad.join(' ');
    if (bad.length) console.warn('[deck] content near/over the bottom edge on slides', bad.join(' '));
  }
  window.addEventListener('beforeprint', () => slides.forEach(s => enterDemos(s)));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
