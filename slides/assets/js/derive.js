/* 수식 유도: derivations-data.js를 그려 준다.
   - 장별 슬라이드: 유도가 있는 슬라이드 아래쪽에 버튼을 띄우고, 슬라이드 위에 겹쳐 보여 준다 (D 키).
   - derivations.html: 모든 유도를 한 페이지에 차례로 보여 준다.
   슬라이드를 더하거나 빼지 않으므로 슬라이드 번호는 그대로다. */
(function () {
  'use strict';
  const { list, chapters, macros, files } = window.DERIV;
  const by = {}; list.forEach(d => { by[d.id] = d; });
  const el = (tag, cls, html) => { const x = document.createElement(tag); if (cls) x.className = cls; if (html !== undefined) x.innerHTML = html; return x; };
  const opts = extra => Object.assign({ throwOnError: false, strict: false, macros: Object.assign({}, macros) }, extra);
  const words = box => window.renderMathInElement(box, opts({ delimiters: [{ left: '$', right: '$', display: false }] }));
  const eqName = n => n === '4.8b' ? '4.8 (2)' : n;

  /* ---------- 유도 하나 ---------- */
  function build(d, link) {
    const a = el('article', 'dv' + (d.adv ? ' adv' : ''));
    const eqs = (d.eq || []).filter(n => n[0] !== 'x').map(eqName);
    a.appendChild(el('header', '', '<h3>' + d.t + '</h3>' + (d.adv ? '<span class="lv">심화</span>' : '') + (eqs.length ? '<span class="eqs">식 ' + eqs.join(', ') + '</span>' : '')));
    a.appendChild(el('p', 'goal', d.goal));
    if (d.use && d.use.length) a.appendChild(el('div', 'uses', '<span>이 유도에 쓰는 결과</span>' + d.use.map(u => link(by[u])).join('')));
    const ol = el('ol', 'steps');
    d.s.forEach(([tex, why]) => {
      const li = el('li', /^(\\;)?(=|\\le|\\ge|\\approx)/.test(tex) ? 'cont' : '');
      const m = el('div', 'm'), inn = el('span', 'in'); m.appendChild(inn);
      window.katex.render(tex, inn, opts({ displayMode: true }));
      li.appendChild(m); li.appendChild(el('div', 'w', why)); ol.appendChild(li);
    });
    a.appendChild(ol);
    [['check', '숫자로 확인'], ['note', '주의할 점'], ['code', '코드에서는']].forEach(([k, name]) => {
      if (d[k]) a.appendChild(el('div', 'box ' + k, '<b class="lb">' + name + '</b><div>' + d[k] + '</div>'));
    });
    a.querySelectorAll('.goal, .w, .box > div').forEach(words);
    return a;
  }
  /* 칸보다 넓은 수식을 줄인다. 너무 작아지면 멈추고 가로로 스크롤한다 */
  function shrink(root) {
    root.querySelectorAll('.m').forEach(m => {
      m.style.fontSize = '';
      const inn = m.firstChild, cs = getComputedStyle(m), room = m.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (room > 0 && inn.offsetWidth > room) m.style.fontSize = Math.max(13, Math.floor(parseFloat(cs.fontSize) * room / inn.offsetWidth * 9.9) / 10) + 'px';
    });
  }

  /* ---------- 전체 페이지 ---------- */
  function page(root) {
    const toc = document.querySelector('.dvtoc'), link = d => '<a href="#' + d.id + '">' + d.t + '</a>';
    chapters.forEach(c => {
      const ds = list.filter(d => d.ch === c.no);
      const s = el('section', 'dvch', '<h2>' + c.title + '</h2><p class="flow1">' + c.flow + '</p>'); s.id = 'ch' + c.no;
      const g = el('div', 'grp', '<a class="c" href="#ch' + c.no + '">' + c.title + '</a>');
      ds.forEach(d => {
        const a = build(d, link); a.id = d.id;
        if (d.sl.length) a.querySelector('header').appendChild(el('span', 'sls', '슬라이드 ' + d.sl.map(x => { const p = x.split(':'); return '<a href="' + files[p[0]] + '.html#' + p[1] + '">' + p[0] + '장 ' + p[1] + '번</a>'; }).join('')));
        s.appendChild(a);
        const t = el('a', d.adv ? 'adv' : '', d.t); t.href = '#' + d.id; g.appendChild(t);
      });
      root.appendChild(s); toc.appendChild(g);
    });
    const basic = document.querySelector('#basic');
    basic.addEventListener('change', () => document.body.classList.toggle('basic', basic.checked));
    const jump = () => {
      const t = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (!t) return;
      if (t.classList.contains('adv') && basic.checked) { basic.checked = false; document.body.classList.remove('basic'); }
      t.scrollIntoView();
    };
    window.addEventListener('hashchange', jump);
    let timer; window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => shrink(root), 150); });
    shrink(root); jump();
    document.fonts.ready.then(() => { shrink(root); jump(); document.body.dataset.ready = '1'; });
    /* 지금 읽는 유도를 목차에 표시 */
    const seen = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      toc.querySelectorAll('.cur').forEach(x => x.classList.remove('cur'));
      const t = toc.querySelector('a[href="#' + e.target.id + '"]'); if (!t) return;
      t.classList.add('cur');
      const r = t.getBoundingClientRect(), b = toc.getBoundingClientRect();
      if (r.top < b.top + 40 || r.bottom > b.bottom - 40) toc.scrollTop += r.top - b.top - b.height / 3;
    }), { rootMargin: '-10% 0px -75% 0px' });
    root.querySelectorAll('.dv').forEach(a => seen.observe(a));
  }

  /* ---------- 슬라이드 위에 겹쳐 보기 ---------- */
  function overlay(deck) {
    const file = location.pathname.split('/').pop().replace('.html', '');
    const ch = Object.keys(files).find(k => files[k] === file);
    if (!ch) return;
    const slides = Array.from(deck.querySelectorAll(':scope > section.slide'));
    const forSlide = n => list.filter(d => d.sl.includes(ch + ':' + n)).sort((a, b) => (b.ch === +ch) - (a.ch === +ch));   /* 이 장의 유도를 앞에 */
    const btn = el('button', 'dvbtn'); btn.type = 'button'; deck.appendChild(btn);
    const ov = el('div', 'dvov', '<div class="panel" role="dialog" aria-modal="true" aria-label="유도 과정" tabindex="-1"><div class="bar"><div class="tabs"></div><a class="all" target="_blank" rel="noopener">전체 유도 페이지</a><button type="button" class="x">닫기</button></div><div class="body" tabindex="-1"></div></div>');
    deck.appendChild(ov);
    const tabs = ov.querySelector('.tabs'), body = ov.querySelector('.body'), all = ov.querySelector('.all');
    let now = [], here = 0, back = [];

    const current = () => slides.findIndex(s => s.classList.contains('active')) + 1;
    function update() {
      const n = current(); if (n === here) return;
      here = n; now = forSlide(n); close();
      btn.hidden = !now.length;
      btn.innerHTML = '유도 과정 보기' + (now.length > 1 ? ' (' + now.length + ')' : '') + ' <kbd>D</kbd>';
    }
    function show(id) {
      const d = by[id], from = back.length ? by[back[back.length - 1]] : null;
      tabs.innerHTML = from ? '<button type="button" class="back">← ' + from.t + '(으)로 돌아가기</button>'
        : now.length < 2 ? '<span class="one">유도 과정</span>' : now.map(x => '<button type="button" data-id="' + x.id + '" aria-pressed="' + (x.id === id) + '">' + x.t + '</button>').join('');
      body.innerHTML = '';
      body.appendChild(build(d, u => '<button type="button" data-use="' + u.id + '">' + u.t + '</button>'));
      all.href = 'derivations.html#' + id;
      ov.dataset.id = id; ov.classList.add('on'); shrink(body); body.scrollTop = 0; body.focus({ preventScroll: true });
    }
    function open() { if (now.length) { back = []; show(now[0].id); } }
    function close() { ov.classList.remove('on'); back = []; }

    btn.addEventListener('click', open);
    ov.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (e.target === ov || (b && b.classList.contains('x'))) return close();
      if (!b) return;
      if (b.dataset.use) { back.push(ov.dataset.id); show(b.dataset.use); }
      else if (b.classList.contains('back')) show(back.pop());
      else if (b.dataset.id) show(b.dataset.id);
    });
    /* 겹쳐 보는 동안의 손가락 밀기가 슬라이드를 넘기지 않게 한다 */
    ['touchstart', 'touchend'].forEach(t => ov.addEventListener(t, e => e.stopPropagation(), { passive: true }));
    window.addEventListener('keydown', e => {
      const t = e.target, typing = t && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable);
      if (e.ctrlKey || e.metaKey || e.altKey || typing || document.querySelector('.menu-panel.open')) return;
      const isD = e.code === 'KeyD' || e.key === 'd' || e.key === 'D', on = ov.classList.contains('on');
      const stop = () => { e.preventDefault(); e.stopPropagation(); };
      if (!on) { if (isD && now.length) { open(); stop(); } return; }
      const go = f => { body.scrollBy({ top: body.clientHeight * f, behavior: 'smooth' }); stop(); };
      if (e.key === 'Escape' || isD) { close(); stop(); }
      else if (e.key === 'ArrowDown') go(.18);
      else if (e.key === 'ArrowUp') go(-.18);
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') go(.8);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(-.8);
      else if ((e.key === ' ' || e.key === 'Enter') && !(t && t.closest('.dvov button, .dvov a'))) go(.8);
      else if (e.code !== 'KeyF') e.stopPropagation();
    }, true);
    const keys = document.querySelector('.menu-panel .keys');
    if (keys) keys.appendChild(el('span', '', '<kbd>D</kbd> 유도 과정'));
    const mo = new MutationObserver(update);
    slides.forEach(s => mo.observe(s, { attributes: true, attributeFilter: ['class'] }));
    update();
  }

  const root = document.querySelector('#derivations'), deck = document.querySelector('.deck');
  if (root) page(root);
  else if (deck && !document.querySelector('script[src$="mdeck.js"]')) overlay(deck);   /* 휴대폰 앱에는 전체 페이지가 없다 */
})();
