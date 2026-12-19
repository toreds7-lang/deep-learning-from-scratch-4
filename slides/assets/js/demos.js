/* ==========================================================
   Interactive RL demos for the lecture decks (vanilla JS)
   Each demo: Demos[name](el) → { enter(), leave() }
   Algorithms follow the book's code (ch01–ch09) closely.
   ========================================================== */
(function () {
  'use strict';
  const Demos = window.Demos = window.Demos || {};

  /* ---------------- palette & helpers ---------------- */
  const C = {
    accent: '#E35D35', accent2: '#C8461F', honey: '#F0A23B', sage: '#4F9470', sky: '#4A9BB8',
    plum: '#8E5BA8', rose: '#D24B4B', ink: '#3A2A1F', ink2: '#66503F', muted: '#9A8270',
    line: '#EFDCC4', line2: '#E5C9A6', paper: '#FFFDF8', wall: '#6E625A'
  };
  const FONT = '"Pretendard","Malgun Gothic",sans-serif';
  const MONO = 'Consolas,"Malgun Gothic",monospace';

  function randn() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function choice(p) { const r = Math.random(); let acc = 0; for (let i = 0; i < p.length; i++) { acc += p[i]; if (r < acc) return i; } return p.length - 1; }
  function argmaxR(a) { let m = -Infinity, idx = []; for (let i = 0; i < a.length; i++) { if (a[i] > m + 1e-12) { m = a[i]; idx = [i]; } else if (Math.abs(a[i] - m) <= 1e-12) idx.push(i); } return idx[Math.floor(Math.random() * idx.length)]; }
  function argmaxAll(a) { let m = -Infinity, idx = []; for (let i = 0; i < a.length; i++) { if (a[i] > m + 1e-9) { m = a[i]; idx = [i]; } else if (Math.abs(a[i] - m) <= 1e-9) idx.push(i); } return idx; }
  function fmt(v, d) { d = d === undefined ? 2 : d; return (Math.abs(v) < 0.5 * Math.pow(10, -d) ? 0 : v).toFixed(d); }
  function hex(c) { c = c.replace('#', ''); return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)]; }
  function mix(a, b, t) { const A = hex(a), B = hex(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',') + ')'; }
  function vColor(v, m) { const t = Math.max(-1, Math.min(1, v / (m || 1))); return t >= 0 ? mix('#FFFDF8', '#5FA77F', t) : mix('#FFFDF8', '#E46F64', -t); }

  function mount(el, html) { el.innerHTML = html; return s => el.querySelector('[data-r="' + s + '"]'); }
  function canvas(parent, w, h) {
    const c = document.createElement('canvas'), r = 2;
    c.width = w * r; c.height = h * r; c.style.width = w + 'px'; c.style.height = h + 'px';
    parent.appendChild(c);
    const ctx = c.getContext('2d'); ctx.scale(r, r); ctx.W = w; ctx.H = h; return ctx;
  }
  function niceTicks(min, max, n) {
    const span = max - min || 1, s0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(s0))), e = s0 / mag;
    const step = mag * (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1), out = [];
    for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }
  function axes(ctx, o) {
    const W = ctx.W, H = ctx.H, L = o.L || 46, R = o.R || 12, T = o.T || 12, B = o.B || 32;
    const pw = W - L - R, ph = H - T - B;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = C.paper; ctx.fillRect(L, T, pw, ph);
    const X = v => L + (v - o.xMin) / (o.xMax - o.xMin) * pw;
    const Y = v => T + ph - (v - o.yMin) / (o.yMax - o.yMin) * ph;
    ctx.font = '12px ' + FONT; ctx.lineWidth = 1;
    (o.yTicks || niceTicks(o.yMin, o.yMax, o.yN || 4)).forEach(v => {
      const y = Y(v); ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(o.yFmt ? o.yFmt(v) : String(v), L - 6, y);
    });
    if (!o.noX) (o.xTicks || niceTicks(o.xMin, o.xMax, o.xN || 5)).forEach(v => {
      const x = X(v); ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(String(v), x, T + ph + 6);
    });
    ctx.strokeStyle = C.line2; ctx.strokeRect(L + .5, T + .5, pw, ph);
    ctx.fillStyle = C.ink2; ctx.font = '600 12px ' + FONT;
    if (o.xLabel) { ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText(o.xLabel, L + pw, H - 1); }
    if (o.yLabel) { ctx.save(); ctx.translate(11, T + ph / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.yLabel, 0, 0); ctx.restore(); }
    return { X, Y, L, T, pw, ph };
  }
  function polyline(ctx, ax, data, color, width, x0, dash) {
    if (!data.length) return;
    const n = data.length, stride = Math.max(1, Math.floor(n / (ax.pw * 1.5)));
    ctx.save(); ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = width || 2; ctx.lineJoin = 'round';
    if (dash) ctx.setLineDash(dash);
    ctx.rect(ax.L, ax.T - 2, ax.pw, ax.ph + 4); ctx.clip(); ctx.beginPath();
    for (let i = 0; i < n; i += stride) { const x = ax.X((x0 || 0) + i), y = ax.Y(data[i]); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    const xl = ax.X((x0 || 0) + n - 1), yl = ax.Y(data[n - 1]); ctx.lineTo(xl, yl);
    ctx.stroke(); ctx.restore();
  }
  function hline(ctx, ax, y, color, label) {
    ctx.save(); ctx.setLineDash([6, 5]); ctx.strokeStyle = color; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ax.L, ax.Y(y)); ctx.lineTo(ax.L + ax.pw, ax.Y(y)); ctx.stroke(); ctx.restore();
    if (label) { ctx.fillStyle = color; ctx.font = '700 12px ' + FONT; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText(label, ax.L + ax.pw - 4, ax.Y(y) - 3); }
  }
  function loop(fn) { // simple rAF runner with pause/resume
    let id = null, on = false;
    const tick = () => { if (!on) return; if (fn() === false) { on = false; return; } id = requestAnimationFrame(tick); };
    return { start() { if (on) return; on = true; id = requestAnimationFrame(tick); }, stop() { on = false; cancelAnimationFrame(id); }, get on() { return on; } };
  }

  /* =========================================================
     1. Bandit (ch01) — ε-greedy, sample average vs constant α
     ========================================================= */
  Demos.bandit = function (el) {
    const ARMS = 10;
    const $ = mount(el, `
      <span class="demo-title">LIVE DEMO · 슬롯머신 10대와 ε-탐욕 에이전트</span>
      <div class="controls">
        <label>ε <input type="range" data-r="eps" min="0" max="0.5" step="0.01" value="${el.dataset.eps || 0.1}"><span class="val" data-r="epsv"></span></label>
        <label>추정 방식 <select data-r="rule"><option value="avg">표본 평균 (1/n)</option><option value="alpha">고정값 α = 0.8</option></select></label>
        <label><input type="checkbox" data-r="ns"> 비정상 문제 (승률이 계속 변함)</label>
        <label><input type="checkbox" data-r="reveal" checked> 실제 승률 공개</label>
      </div>
      <div class="row" style="gap:16px;align-items:flex-start;flex-wrap:nowrap" data-r="charts"></div>
      <div class="controls" style="margin:10px 0 0">
        <button class="btn" data-r="b1">1회 플레이</button>
        <button class="btn" data-r="b100">+100회</button>
        <button class="btn primary" data-r="auto">▶ 자동 실행</button>
        <button class="btn" data-r="reset">↺ 새 슬롯머신</button>
        <div class="stats"><span class="stat">플레이 <b data-r="steps">0</b></span><span class="stat">총 보상 <b data-r="tot">0</b></span><span class="stat">승률 <b data-r="rate">–</b></span><span class="stat">최고 머신 선택 비율 <b data-r="opt">–</b></span></div>
      </div>`);
    if (el.dataset.nonstat === '1') $('ns').checked = true;
    if (el.dataset.rule) $('rule').value = el.dataset.rule;
    const c1 = canvas($('charts'), 560, 250), c2 = canvas($('charts'), 540, 250);
    let rates, Qs, ns, steps, total, hist, last, optCount;
    function reset() {
      rates = Array.from({ length: ARMS }, () => Math.random());
      Qs = new Float64Array(ARMS); ns = new Float64Array(ARMS);
      steps = 0; total = 0; hist = []; last = -1; optCount = 0; draw();
    }
    function play() {
      const eps = +$('eps').value;
      const a = Math.random() < eps ? Math.floor(Math.random() * ARMS) : argmaxR(Qs);
      const best = argmaxAll(rates).includes(a);
      const r = rates[a] > Math.random() ? 1 : 0;
      if ($('ns').checked) rates = rates.map(p => { let q = p + 0.02 * randn(); if (q < 0) q = -q; if (q > 1) q = 2 - q; return q; });
      ns[a] += 1;
      if ($('rule').value === 'avg') Qs[a] += (r - Qs[a]) / ns[a]; else Qs[a] += (r - Qs[a]) * 0.8;
      steps++; total += r; last = a; if (best) optCount++;
      hist.push(total / steps);
    }
    function draw() {
      $('epsv').textContent = (+$('eps').value).toFixed(2);
      // bars
      const ctx = c1, W = ctx.W, H = ctx.H; ctx.clearRect(0, 0, W, H);
      const L = 36, B = 44, T = 28, pw = W - L - 8, ph = H - T - B, bw = pw / ARMS;
      ctx.fillStyle = C.paper; ctx.fillRect(L, T, pw, ph);
      ctx.font = '11px ' + FONT; ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      [0, 0.25, 0.5, 0.75, 1].forEach(v => { const y = T + ph - v * ph; ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke(); ctx.fillText(v.toFixed(2), L - 4, y); });
      const reveal = $('reveal').checked, bestSet = argmaxAll(rates);
      for (let i = 0; i < ARMS; i++) {
        const x = L + i * bw;
        if (i === last) { ctx.fillStyle = 'rgba(240,162,59,.18)'; ctx.fillRect(x + 2, T, bw - 4, ph); }
        if (reveal) { const h = rates[i] * ph; ctx.fillStyle = bestSet.includes(i) ? 'rgba(79,148,112,.45)' : 'rgba(240,162,59,.45)'; ctx.fillRect(x + 6, T + ph - h, bw - 12, h); }
        const q = Math.max(0, Math.min(1, Qs[i])) * ph; ctx.fillStyle = C.accent; ctx.fillRect(x + bw / 2 - 7, T + ph - q, 14, q);
        ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.font = '700 13px ' + FONT;
        ctx.fillText(String(i), x + bw / 2, T + ph + 4);
        ctx.font = '11px ' + MONO; ctx.fillStyle = C.muted; ctx.fillText('n=' + ns[i], x + bw / 2, T + ph + 22);
      }
      ctx.strokeStyle = C.line2; ctx.strokeRect(L + .5, T + .5, pw, ph);
      ctx.font = '600 12px ' + FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillStyle = C.accent; ctx.fillRect(L + 2, 7, 12, 12); ctx.fillStyle = C.ink2; ctx.fillText('추정 가치 Q(a)', L + 18, 6);
      if (reveal) { ctx.fillStyle = 'rgba(240,162,59,.6)'; ctx.fillRect(L + 124, 7, 12, 12); ctx.fillStyle = C.ink2; ctx.fillText('실제 승률 (초록 = 최고 머신)', L + 140, 6); }
      // line
      const xMax = Math.max(100, steps);
      const ax = axes(c2, { xMin: 0, xMax, yMin: 0, yMax: 1, yLabel: '승률 (누적)', xLabel: '플레이 횟수', yTicks: [0, .25, .5, .75, 1], yFmt: v => v.toFixed(2) });
      if (reveal) hline(c2, ax, Math.max.apply(null, rates), C.sage, '최고 머신의 승률');
      polyline(c2, ax, hist, C.accent, 2.2, 1);
      $('steps').textContent = steps; $('tot').textContent = total;
      $('rate').textContent = steps ? (total / steps).toFixed(3) : '–';
      $('opt').textContent = steps ? (100 * optCount / steps).toFixed(1) + '%' : '–';
    }
    const runner = loop(() => { for (let k = 0; k < 8; k++) play(); draw(); if (steps >= 5000) { setAuto(false); return false; } });
    function setAuto(on) { on ? runner.start() : runner.stop(); $('auto').textContent = on ? '❚❚ 일시정지' : '▶ 자동 실행'; }
    $('b1').onclick = () => { play(); draw(); };
    $('b100').onclick = () => { for (let k = 0; k < 100; k++) play(); draw(); };
    $('auto').onclick = () => setAuto(!runner.on);
    $('reset').onclick = () => { setAuto(false); reset(); };
    ['eps', 'reveal'].forEach(k => $(k).addEventListener('input', draw));
    $('rule').addEventListener('change', () => { setAuto(false); reset(); });
    $('ns').addEventListener('change', () => { setAuto(false); reset(); });
    reset();
    return { leave() { setAuto(false); } };
  };

  /* =========================================================
     2. Return & discount rate (ch02)
     ========================================================= */
  Demos.discount = function (el) {
    const $ = mount(el, `
      <span class="demo-title">LIVE DEMO · 할인율 γ와 수익 G</span>
      <div class="controls">
        <label>할인율 γ <input type="range" data-r="g" min="0" max="0.99" step="0.01" value="0.9"><span class="val" data-r="gv"></span></label>
        <label>보상 시나리오 <select data-r="sc">
          <option value="ones">매 단계 +1 (지속적 과제)</option>
          <option value="late">10단계 뒤에 +10 한 번</option>
          <option value="invest">처음 3단계 −1 (투자) → 이후 +1</option>
        </select></label>
      </div>
      <div data-r="c"></div>
      <div class="row mt1" style="gap:12px">
        <div class="stat" style="font-size:18px">수익 <b data-r="G" style="font-size:24px">0</b></div>
        <div class="hint" data-r="hint"></div>
      </div>`);
    const ctx = canvas($('c'), 1090, 300), N = 40;
    function rewards() {
      const sc = $('sc').value;
      return Array.from({ length: N }, (_, t) => sc === 'ones' ? 1 : sc === 'late' ? (t === 10 ? 10 : 0) : (t < 3 ? -1 : 1));
    }
    function draw() {
      const g = +$('g').value, R = rewards(); $('gv').textContent = g.toFixed(2);
      const yMax = Math.max(1.2, Math.max.apply(null, R) * 1.1), yMin = Math.min(0, Math.min.apply(null, R) * 1.2);
      const ax = axes(ctx, { xMin: -0.5, xMax: N - 0.5, yMin, yMax, xLabel: '시간 t', yLabel: '보상', xTicks: [0, 5, 10, 15, 20, 25, 30, 35] });
      const bw = ax.pw / N * 0.7; let G = 0;
      for (let t = 0; t < N; t++) {
        const w = Math.pow(g, t), x = ax.X(t) - bw / 2;
        ctx.strokeStyle = C.line2; ctx.lineWidth = 1; ctx.strokeRect(x, Math.min(ax.Y(R[t]), ax.Y(0)), bw, Math.abs(ax.Y(R[t]) - ax.Y(0)));
        const v = w * R[t]; G += v;
        ctx.fillStyle = v >= 0 ? C.accent : C.sky; ctx.globalAlpha = .85;
        ctx.fillRect(x, Math.min(ax.Y(v), ax.Y(0)), bw, Math.abs(ax.Y(v) - ax.Y(0))); ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = C.ink2; ctx.beginPath(); ctx.moveTo(ax.L, ax.Y(0)); ctx.lineTo(ax.L + ax.pw, ax.Y(0)); ctx.stroke();
      ctx.font = '600 13px ' + FONT; ctx.fillStyle = C.ink2; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText('테두리 = 원래 보상 R_t,  색칠 = 할인된 보상 γ^t·R_t', ax.L + 8, ax.T + 6);
      $('G').textContent = G.toFixed(2);
      const sc = $('sc').value;
      $('hint').textContent = sc === 'ones' ? '무한히 더해도 1/(1−γ) = ' + (g < 1 ? (1 / (1 - g)).toFixed(2) : '∞') + ' 로 수렴합니다 (40단계까지 표시).'
        : sc === 'late' ? '먼 미래의 보상은 γ¹⁰ = ' + Math.pow(g, 10).toFixed(3) + ' 만큼만 반영됩니다.'
          : (G >= 0 ? 'γ가 크면 장기적 이득을 보고 투자를 감수합니다 → G > 0' : 'γ가 작으면 눈앞의 손실만 보입니다 → G < 0 (근시안적)');
    }
    $('g').addEventListener('input', draw); $('sc').addEventListener('change', draw); draw();
    return {};
  };

  /* =========================================================
     3. Two-cell grid world: exact v_π via Bellman (ch03)
     ========================================================= */
  Demos.twocell = function (el) {
    const $ = mount(el, `
      <span class="demo-title">LIVE DEMO · 두 칸짜리 그리드 월드의 벨만 방정식</span>
      <div class="cols" style="grid-template-columns: 1.05fr 1fr; gap: 26px; align-items:center">
        <div>
          <div data-r="svg"></div>
          <div class="controls mt1" style="margin-bottom:4px">
            <button class="btn" data-p="0.5,0.5">무작위</button>
            <button class="btn" data-p="1,1">μ₁ (R,R)</button>
            <button class="btn" data-p="1,0">μ₂ (R,L)</button>
            <button class="btn" data-p="0,1">μ₃ (L,R)</button>
            <button class="btn" data-p="0,0">μ₄ (L,L)</button>
          </div>
        </div>
        <div>
          <div class="controls" style="flex-direction:column;align-items:flex-start;gap:8px">
            <label>π(Right | L1) <input type="range" data-r="p1" min="0" max="1" step="0.05" value="0.5"><span class="val" data-r="p1v"></span></label>
            <label>π(Right | L2) <input type="range" data-r="p2" min="0" max="1" step="0.05" value="0.5"><span class="val" data-r="p2v"></span></label>
            <label>할인율 γ <input type="range" data-r="g" min="0" max="0.95" step="0.05" value="0.9"><span class="val" data-r="gv"></span></label>
          </div>
          <div class="row mt1" style="gap:14px">
            <div class="card white" style="padding:10px 18px;text-align:center"><div class="tiny">v<sub>π</sub>(L1)</div><div class="big-num" style="font-size:46px" data-r="v1"></div></div>
            <div class="card white" style="padding:10px 18px;text-align:center"><div class="tiny">v<sub>π</sub>(L2)</div><div class="big-num sky" style="font-size:46px" data-r="v2"></div></div>
          </div>
          <div class="hint mt1" data-r="note"></div>
        </div>
      </div>`);
    function solve(p1, p2, g) {
      // v1 = (1-p1)(-1 + g v1) + p1(1 + g v2);  v2 = (1-p2)(0 + g v1) + p2(-1 + g v2)
      const a11 = 1 - g * (1 - p1), a12 = -g * p1, b1 = 2 * p1 - 1;
      const a21 = -g * (1 - p2), a22 = 1 - g * p2, b2 = -p2;
      const det = a11 * a22 - a12 * a21;
      return [(b1 * a22 - a12 * b2) / det, (a11 * b2 - a21 * b1) / det];
    }
    function arrowSvg(x, y, dir, w, color) {
      const L = 54, x2 = x + dir * L;
      return `<line x1="${x}" y1="${y}" x2="${x2 - dir * 10}" y2="${y}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>` +
        `<polygon points="${x2},${y} ${x2 - dir * 16},${y - 4 - w}, ${x2 - dir * 16},${y + 4 + w}" fill="${color}"/>`;
    }
    function draw() {
      const p1 = +$('p1').value, p2 = +$('p2').value, g = +$('g').value;
      $('p1v').textContent = p1.toFixed(2); $('p2v').textContent = p2.toFixed(2); $('gv').textContent = g.toFixed(2);
      const [v1, v2] = solve(p1, p2, g);
      $('v1').textContent = v1.toFixed(2); $('v2').textContent = v2.toFixed(2);
      const opt = solve(1, 0, g);
      $('note').innerHTML = `최적 정책 μ₂의 가치: (${opt[0].toFixed(2)}, ${opt[1].toFixed(2)}) — 벽에 부딪히면 −1, L2(사과)로 들어가면 +1, 사과는 다시 생깁니다.`;
      const hatch = (x) => `<g stroke="${C.ink2}" stroke-width="2">${[0, 1, 2, 3, 4, 5].map(i => `<line x1="${x}" y1="${30 + i * 22}" x2="${x + (x < 100 ? -14 : 14)}" y2="${44 + i * 22}"/>`).join('')}</g>`;
      const w1 = 2 + 9 * (1 - p1), w1r = 2 + 9 * p1, w2 = 2 + 9 * (1 - p2), w2r = 2 + 9 * p2;
      $('svg').innerHTML = `<svg viewBox="0 0 470 210" width="560" height="250" style="display:block">
        ${hatch(60)}${hatch(410)}
        <rect x="60" y="30" width="175" height="130" fill="${vColor(v1, 6)}" stroke="${C.ink2}" stroke-width="3"/>
        <rect x="235" y="30" width="175" height="130" fill="${vColor(v2, 6)}" stroke="${C.ink2}" stroke-width="3"/>
        <text x="147" y="22" text-anchor="middle" font-size="18" font-style="italic" fill="${C.ink}" font-family="serif">L1</text>
        <text x="322" y="22" text-anchor="middle" font-size="18" font-style="italic" fill="${C.ink}" font-family="serif">L2</text>
        <text x="322" y="108" text-anchor="middle" font-size="44">🍎</text>
        <g transform="translate(147,74)"><rect x="-26" y="-24" width="52" height="50" rx="16" fill="#9FD0E0" stroke="${C.ink}" stroke-width="2.5"/><circle cx="-9" cy="-4" r="7" fill="#fff" stroke="${C.ink}" stroke-width="2"/><circle cx="9" cy="-4" r="7" fill="#fff" stroke="${C.ink}" stroke-width="2"/><circle cx="-8" cy="-3" r="2.5" fill="${C.ink}"/><circle cx="10" cy="-3" r="2.5" fill="${C.ink}"/><path d="M -10 12 Q 0 20 10 12" stroke="${C.ink}" stroke-width="2.5" fill="none"/></g>
        ${arrowSvg(132, 132, -1, w1, C.sky)}${arrowSvg(162, 132, 1, w1r, C.accent)}
        ${arrowSvg(307, 140, -1, w2, C.sky)}${arrowSvg(337, 140, 1, w2r, C.accent)}
        <text x="147" y="190" text-anchor="middle" font-size="14" fill="${C.ink2}">L ${(1 - p1).toFixed(2)} · R ${p1.toFixed(2)}</text>
        <text x="322" y="190" text-anchor="middle" font-size="14" fill="${C.ink2}">L ${(1 - p2).toFixed(2)} · R ${p2.toFixed(2)}</text>
      </svg>`;
    }
    ['p1', 'p2', 'g'].forEach(k => $(k).addEventListener('input', draw));
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const [a, c] = b.dataset.p.split(','); $('p1').value = a; $('p2').value = c; draw(); });
    draw();
    return {};
  };

  /* =========================================================
     GridWorld (3×4, the book's common/gridworld.py)
     ========================================================= */
  const GW = {
    goal: 3, wall: 5, start: 8, bomb: 7,
    R: [0, 0, 0, 1, 0, null, 0, -1, 0, 0, 0, 0],
    states: [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11],
    next(s, a) {
      const y = s >> 2, x = s & 3, d = [[-1, 0], [1, 0], [0, -1], [0, 1]][a];
      const ny = y + d[0], nx = x + d[1];
      if (ny < 0 || ny > 2 || nx < 0 || nx > 3) return s;
      const ns = ny * 4 + nx; return ns === this.wall ? s : ns;
    },
    reward(ns) { return this.R[ns]; }
  };
  const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]]; // UP DOWN LEFT RIGHT (dx, dy)
  function svgArrow(cx, cy, a, len, color, w) {
    const [dx, dy] = DIRS[a], x2 = cx + dx * len, y2 = cy + dy * len, hx = -dy, hy = dx, hs = 5 + w;
    return `<line x1="${cx}" y1="${cy}" x2="${x2 - dx * hs}" y2="${y2 - dy * hs}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>` +
      `<polygon points="${x2},${y2} ${x2 - dx * hs * 1.8 + hx * hs},${y2 - dy * hs * 1.8 + hy * hs} ${x2 - dx * hs * 1.8 - hx * hs},${y2 - dy * hs * 1.8 - hy * hs}" fill="${color}"/>`;
  }
  function robot(cx, cy, s) {
    s = s || 1;
    return `<g transform="translate(${cx},${cy}) scale(${s})"><rect x="-17" y="-16" width="34" height="33" rx="11" fill="#9FD0E0" stroke="${C.ink}" stroke-width="2"/><circle cx="-6" cy="-3" r="5" fill="#fff" stroke="${C.ink}" stroke-width="1.5"/><circle cx="6" cy="-3" r="5" fill="#fff" stroke="${C.ink}" stroke-width="1.5"/><circle cx="-5" cy="-2" r="2" fill="${C.ink}"/><circle cx="7" cy="-2" r="2" fill="${C.ink}"/><path d="M -7 8 Q 0 13 7 8" stroke="${C.ink}" stroke-width="2" fill="none"/></g>`;
  }
  /* opts: {V, Q, arrows: s => array of actions to draw (or 'random'), agent, cell} */
  function gridSVG(o) {
    const c = o.cell || 104, W = 4 * c, H = 3 * c; let out = '';
    for (let s = 0; s < 12; s++) {
      const x0 = (s & 3) * c, y0 = (s >> 2) * c, x1 = x0 + c, y1 = y0 + c, cx = x0 + c / 2, cy = y0 + c / 2;
      if (s === GW.wall) { out += `<rect x="${x0}" y="${y0}" width="${c}" height="${c}" fill="${C.wall}"/>`; continue; }
      if (s === GW.goal) {
        out += `<rect x="${x0}" y="${y0}" width="${c}" height="${c}" fill="#fff"/><text x="${cx}" y="${cy + 6}" text-anchor="middle" font-size="${c * .36}">🍎</text><text x="${x0 + 6}" y="${y1 - 8}" font-size="12" font-weight="700" fill="${C.sage}">R +1 (GOAL)</text>`;
        continue;
      }
      if (o.Q) {
        const q = [0, 1, 2, 3].map(a => o.Q[s * 4 + a]);
        const tri = [[x0, y0, x1, y0], [x0, y1, x1, y1], [x0, y0, x0, y1], [x1, y0, x1, y1]];
        const tp = [[cx, y0 + 17], [cx, y1 - 8], [x0 + 19, cy + 4], [x1 - 19, cy + 4]];
        for (let a = 0; a < 4; a++) {
          const t = tri[a];
          out += `<polygon points="${t[0]},${t[1]} ${t[2]},${t[3]} ${cx},${cy}" fill="${vColor(q[a])}" stroke="#fff" stroke-width="1"/>`;
          out += `<text x="${tp[a][0]}" y="${tp[a][1]}" text-anchor="middle" font-size="12" font-family="${MONO}" fill="${C.ink}">${fmt(q[a])}</text>`;
        }
        if (o.showGreedy !== false && q.some(v => v !== 0)) { const best = argmaxAll(q); best.slice(0, 1).forEach(a => { out += svgArrow(cx, cy, a, c * .2, C.ink, 3); }); }
      } else if (o.V) {
        const v = o.V[s];
        out += `<rect x="${x0}" y="${y0}" width="${c}" height="${c}" fill="${vColor(v)}"/>`;
        out += `<text x="${x1 - 8}" y="${y0 + 20}" text-anchor="end" font-size="16" font-weight="700" font-family="${MONO}" fill="${C.ink}">${fmt(v)}</text>`;
        const ar = o.arrows ? o.arrows(s) : null;
        if (ar === 'random') [0, 1, 2, 3].forEach(a => { out += svgArrow(cx, cy + 6, a, c * .17, C.ink2, 1.6); });
        else if (ar) ar.forEach(a => { out += svgArrow(cx, cy + 8, a, c * .25, C.ink, 3.4); });
      } else out += `<rect x="${x0}" y="${y0}" width="${c}" height="${c}" fill="#FFFDF8"/>`;
      if (s === GW.bomb) out += o.Q ? `<text x="${x0 + 3}" y="${y0 + 17}" font-size="15">💣</text>` : `<text x="${x0 + 6}" y="${y1 - 8}" font-size="12" font-weight="700" fill="${C.rose}">💣 R −1</text>`;
    }
    for (let i = 0; i <= 4; i++) out += `<line x1="${i * c}" y1="0" x2="${i * c}" y2="${H}" stroke="${C.line2}" stroke-width="1.5"/>`;
    for (let j = 0; j <= 3; j++) out += `<line x1="0" y1="${j * c}" x2="${W}" y2="${j * c}" stroke="${C.line2}" stroke-width="1.5"/>`;
    if (o.agent !== undefined && o.agent !== null) out += robot((o.agent & 3) * c + c / 2, (o.agent >> 2) * c + c / 2 + 6, c / 104);
    return `<svg viewBox="-2 -2 ${W + 4} ${H + 4}" width="${W + 4}" height="${H + 4}" style="display:block;border-radius:10px">${out}</svg>`;
  }

  /* =========================================================
     4. Dynamic programming on GridWorld (ch04)
     ========================================================= */
  Demos.gridDP = function (el) {
    const $ = mount(el, `
      <span class="demo-title">LIVE DEMO · 3×4 그리드 월드 동적 프로그래밍</span>
      <div class="cols" style="grid-template-columns: auto 1fr; gap: 26px; align-items:start">
        <div data-r="grid"></div>
        <div>
          <div class="controls" style="flex-direction:column;align-items:flex-start;gap:10px">
            <label>알고리즘 <select data-r="mode">
              <option value="eval">반복적 정책 평가 (무작위 정책)</option>
              <option value="pi">정책 반복법 (평가 ↔ 개선)</option>
              <option value="vi">가치 반복법</option>
            </select></label>
            <label>할인율 γ <input type="range" data-r="g" min="0.5" max="0.99" step="0.01" value="0.9"><span class="val" data-r="gv"></span></label>
          </div>
          <div class="controls" data-r="btns"></div>
          <div class="stats" style="margin-top:6px"><span class="stat">갱신(스윕) <b data-r="sweeps">0</b></span><span class="stat">최대 변화량 Δ <b data-r="delta">–</b></span><span class="stat" data-r="impw">정책 개선 <b data-r="imps">0</b></span></div>
          <div class="callout sage mt2" style="font-size:17px;margin-bottom:0" data-r="msg"></div>
        </div>
      </div>`);
    let V, pi, sweeps, delta, imps, stable;
    const g = () => +$('g').value;
    const qv = (s, a, Vt) => { const ns = GW.next(s, a); return GW.reward(ns) + g() * Vt[ns]; };
    function greedy(Vt) { const p = {}; GW.states.forEach(s => { if (s === GW.goal) return; const q = [0, 1, 2, 3].map(a => qv(s, a, Vt)); let best = 0; q.forEach((v, a) => { if (v >= q[best] - 1e-12) best = a; }); p[s] = best; }); return p; }
    function sweep() {
      let d = 0;
      GW.states.forEach(s => {
        if (s === GW.goal) { V[s] = 0; return; }
        let nv;
        const mode = $('mode').value;
        if (mode === 'vi') nv = Math.max.apply(null, [0, 1, 2, 3].map(a => qv(s, a, V)));
        else if (mode === 'pi' && pi) nv = qv(s, pi[s], V);
        else nv = [0, 1, 2, 3].reduce((acc, a) => acc + 0.25 * qv(s, a, V), 0);
        d = Math.max(d, Math.abs(nv - V[s])); V[s] = nv;
      });
      sweeps++; delta = d; return d;
    }
    function reset() { V = new Float64Array(12); pi = null; sweeps = 0; delta = null; imps = 0; stable = false; buttons(); draw(); }
    function buttons() {
      const mode = $('mode').value;
      $('btns').innerHTML = mode === 'pi'
        ? `<button class="btn" data-a="sweep">평가 1스윕</button><button class="btn" data-a="evalc">평가 (수렴까지)</button><button class="btn primary" data-a="improve">개선 (탐욕화)</button><button class="btn sage" data-a="cycle">▶ 평가+개선 1사이클</button><button class="btn" data-a="reset">↺ 초기화</button>`
        : `<button class="btn" data-a="sweep">1스윕 갱신</button><button class="btn primary" data-a="conv">수렴까지 (θ=0.001)</button><button class="btn" data-a="reset">↺ 초기화</button>`;
      $('impw').style.display = mode === 'pi' ? '' : 'none';
      $('btns').querySelectorAll('button').forEach(b => b.onclick = () => act(b.dataset.a));
    }
    function evalConv() { let n = 0; while (sweep() >= 0.001 && n++ < 2000); }
    function improve() { const np = greedy(V); stable = !!pi && GW.states.every(s => s === GW.goal || np[s] === pi[s]); pi = np; imps++; }
    function act(a) {
      if (a === 'reset') return reset();
      if (a === 'sweep') sweep();
      if (a === 'conv' || a === 'evalc') evalConv();
      if (a === 'improve') improve();
      if (a === 'cycle') { evalConv(); improve(); }
      draw();
    }
    function draw() {
      $('gv').textContent = g().toFixed(2);
      const mode = $('mode').value;
      let arrows;
      if (mode === 'eval' || (mode === 'pi' && !pi)) arrows = () => 'random';
      else if (mode === 'pi') arrows = s => s === GW.goal ? null : [pi[s]];
      else arrows = s => { if (!sweeps) return null; const q = [0, 1, 2, 3].map(a => qv(s, a, V)); return argmaxAll(q); };
      $('grid').innerHTML = gridSVG({ V, arrows, cell: 126 });
      $('sweeps').textContent = sweeps; $('delta').textContent = delta === null ? '–' : delta.toFixed(4); $('imps').textContent = imps;
      const msgs = {
        eval: '무작위 정책(상하좌우 0.25씩)의 가치 함수를 벨만 방정식으로 반복 갱신합니다. 각 칸을 차례로 덮어쓰는(in-place) 방식입니다.',
        pi: pi ? (stable ? '✔ 정책이 더 이상 바뀌지 않습니다 → 최적 정책에 도달!' : '평가로 V를 구하고, V에 대한 탐욕 정책으로 개선합니다. 정책이 변하지 않을 때까지 반복하세요.') : '처음 정책은 무작위입니다. “평가 → 개선”을 번갈아 실행해 보세요.',
        vi: '평가를 끝까지 하지 않고, 매 스윕마다 max로 개선과 평가를 동시에 합니다 (벨만 최적 방정식을 갱신식으로). 화살표 = 현재 V에 대한 탐욕 행동.'
      };
      $('msg').innerHTML = '<span class="label">TIP</span>' + msgs[mode];
    }
    $('mode').addEventListener('change', reset);
    $('g').addEventListener('input', () => { draw(); });
    $('g').addEventListener('change', reset);
    if (el.dataset.mode) $('mode').value = el.dataset.mode;
    reset();
    return {};
  };

  /* =========================================================
     5. Model-free learning on GridWorld (ch05, ch06)
        mc-eval · mc-control · td-eval · sarsa · q-learning
     ========================================================= */
  Demos.gridRL = function (el) {
    const NAMES = { 'mc-eval': '몬테카를로 정책 평가 (무작위 정책)', 'mc-control': '몬테카를로 정책 제어 (ε-탐욕, 고정 α)', 'td-eval': 'TD 정책 평가 (무작위 정책)', 'sarsa': 'SARSA (온-정책)', 'q-learning': 'Q 러닝 (오프-정책)' };
    const DEF = { 'mc-eval': { a: 0 }, 'mc-control': { a: 0.1 }, 'td-eval': { a: 0.01 }, 'sarsa': { a: 0.8 }, 'q-learning': { a: 0.8 } };
    const algos = (el.dataset.algos || 'q-learning').split(',');
    const $ = mount(el, `
      <span class="demo-title">LIVE DEMO · 3×4 그리드 월드에서 경험으로 학습하기</span>
      <div class="cols" style="grid-template-columns: auto 1fr; gap: 24px; align-items:start">
        <div data-r="grid"></div>
        <div>
          <div class="controls" style="flex-direction:column;align-items:flex-start;gap:9px">
            <label>알고리즘 <select data-r="algo">${algos.map(a => `<option value="${a}">${NAMES[a]}</option>`).join('')}</select></label>
            <label data-r="epsw">ε (탐색 확률) <input type="range" data-r="eps" min="0" max="0.5" step="0.01" value="0.1"><span class="val" data-r="epsv"></span></label>
            <label data-r="alw">α (학습률) <input type="range" data-r="al" min="0.01" max="1" step="0.01" value="0.8"><span class="val" data-r="alv"></span></label>
          </div>
          <div class="controls">
            <button class="btn primary" data-r="one">▶ 에피소드 1회 (애니메이션)</button>
            <button class="btn" data-r="e100">+100 에피소드</button>
            <button class="btn" data-r="e1000">+1000</button>
            <button class="btn" data-r="reset">↺ 초기화</button>
          </div>
          <div class="stats"><span class="stat">에피소드 <b data-r="eps_n">0</b></span><span class="stat">마지막 에피소드 길이 <b data-r="len">–</b></span><span class="stat">현재 위치 보상 합 <b data-r="ret">–</b></span></div>
          <div class="callout sage mt2" style="font-size:16.5px;margin-bottom:0" data-r="msg"></div>
        </div>
      </div>`);
    const CAP = 500, gamma = 0.9;
    let V, N, Q, episodes, lastLen, ep, anim = null;
    const algo = () => $('algo').value;
    const isQ = () => !/eval/.test(algo());
    function act(s) {
      if (!isQ()) return Math.floor(Math.random() * 4);
      if (Math.random() < +$('eps').value) return Math.floor(Math.random() * 4);
      return argmaxR([0, 1, 2, 3].map(a => Q[s * 4 + a]));
    }
    function startEp() { ep = { s: GW.start, a: null, traj: [], steps: 0, G: 0 }; if (algo() === 'sarsa') ep.a = act(ep.s); }
    function step() {
      const s = ep.s, A = algo(), al = +$('al').value;
      const a = A === 'sarsa' ? ep.a : act(s);
      const ns = GW.next(s, a), r = GW.reward(ns), done = ns === GW.goal;
      ep.steps++; ep.G += r;
      if (A === 'mc-eval' || A === 'mc-control') ep.traj.push([s, a, r]);
      else if (A === 'td-eval') { const target = r + (done ? 0 : gamma * V[ns]); V[s] += al * (target - V[s]); }
      else if (A === 'sarsa') { const na = done ? null : act(ns); const nq = done ? 0 : Q[ns * 4 + na]; Q[s * 4 + a] += al * (r + gamma * nq - Q[s * 4 + a]); ep.a = na; }
      else { const nq = done ? 0 : Math.max(Q[ns * 4], Q[ns * 4 + 1], Q[ns * 4 + 2], Q[ns * 4 + 3]); Q[s * 4 + a] += al * (r + gamma * nq - Q[s * 4 + a]); }
      ep.s = ns;
      if (done || ep.steps >= CAP) {
        if (A === 'mc-eval' || A === 'mc-control') {
          let G = 0;
          for (let i = ep.traj.length - 1; i >= 0; i--) {
            const [ss, aa, rr] = ep.traj[i]; G = gamma * G + rr;
            if (A === 'mc-eval') { N[ss] += 1; V[ss] += (G - V[ss]) / N[ss]; }
            else Q[ss * 4 + aa] += al * (G - Q[ss * 4 + aa]);
          }
        }
        episodes++; lastLen = ep.steps; return true;
      }
      return false;
    }
    function runEpisodes(n) { stopAnim(); for (let i = 0; i < n; i++) { startEp(); while (!step()); } ep = null; draw(); }
    function stopAnim() { if (anim) { clearInterval(anim); anim = null; } }
    function animate() {
      stopAnim(); startEp(); draw(ep.s);
      anim = setInterval(() => { const done = step(); draw(done ? null : ep.s); if (done) { stopAnim(); ep = null; } }, 110);
    }
    function reset() {
      stopAnim(); V = new Float64Array(12); N = new Float64Array(12); Q = new Float64Array(48); episodes = 0; lastLen = null; ep = null;
      const A = algo(); $('epsw').style.display = isQ() ? '' : 'none'; $('alw').style.display = A === 'mc-eval' ? 'none' : '';
      $('al').value = DEF[A].a; draw();
    }
    function draw(agent) {
      $('epsv').textContent = (+$('eps').value).toFixed(2); $('alv').textContent = (+$('al').value).toFixed(2);
      $('grid').innerHTML = isQ() ? gridSVG({ Q, agent, cell: 126 }) : gridSVG({ V, arrows: () => 'random', agent, cell: 126 });
      $('eps_n').textContent = episodes; $('len').textContent = lastLen === null ? '–' : lastLen;
      $('ret').textContent = ep ? ep.G.toFixed(0) : '–';
      const m = {
        'mc-eval': '에피소드가 <b>끝난 뒤</b> 뒤에서부터 수익 G를 계산해 각 상태의 평균을 갱신합니다 (V += (G−V)/n).',
        'mc-control': 'Q(s,a)를 MC로 추정하고 ε-탐욕으로 개선합니다. 정책이 계속 바뀌므로 고정값 α로 최근 데이터에 가중치를 둡니다.',
        'td-eval': '한 걸음마다 즉시 갱신: V(S) ← V(S) + α{R + γV(S′) − V(S)}. 에피소드가 끝날 때까지 기다리지 않습니다.',
        'sarsa': '(S, A, R, S′, A′)로 갱신: 실제로 다음에 할 행동 A′의 Q를 사용 → 탐색 중의 위험(폭탄)까지 반영하는 조심스러운 정책.',
        'q-learning': '다음 상태의 max Q로 갱신 → 행동 정책(ε-탐욕)과 무관하게 최적 Q*를 직접 학습합니다. 삼각형 = 각 행동의 Q 값, 화살표 = 탐욕 행동.'
      };
      $('msg').innerHTML = '<span class="label">HOW</span>' + m[algo()];
    }
    $('one').onclick = animate; $('e100').onclick = () => runEpisodes(100); $('e1000').onclick = () => runEpisodes(1000);
    $('reset').onclick = reset; $('algo').addEventListener('change', reset);
    ['eps', 'al'].forEach(k => $(k).addEventListener('input', () => draw(ep ? ep.s : undefined)));
    reset();
    return { leave: stopAnim };
  };

  /* =========================================================
     6. Monte Carlo: sum of two dice (ch05)
     ========================================================= */
  Demos.dice = function (el) {
    const $ = mount(el, `
      <span class="demo-title">LIVE DEMO · 주사위 두 개 — 샘플링으로 기댓값 구하기</span>
      <div class="row" style="gap:16px;flex-wrap:nowrap;align-items:flex-start" data-r="charts"></div>
      <div class="controls" style="margin:10px 0 0">
        <button class="btn" data-n="1">🎲 1번</button><button class="btn" data-n="10">+10</button><button class="btn" data-n="100">+100</button><button class="btn primary" data-n="1000">+1000</button><button class="btn" data-r="reset">↺ 초기화</button>
        <div class="stats"><span class="stat">샘플 수 n <b data-r="n">0</b></span><span class="stat">추정값 V <b data-r="V">–</b></span><span class="stat">참값 <b>7.000</b></span><span class="stat">마지막 눈의 합 <b data-r="last">–</b></span></div>
      </div>`);
    const c1 = canvas($('charts'), 540, 300), c2 = canvas($('charts'), 556, 300);
    const P = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1].map(v => v / 36);
    let n, V, hist, counts, last;
    function reset() { n = 0; V = 0; hist = []; counts = new Array(13).fill(0); last = null; draw(); }
    function sample() { const s = 1 + Math.floor(Math.random() * 6) + 1 + Math.floor(Math.random() * 6); n++; V += (s - V) / n; counts[s]++; hist.push(V); last = s; }
    function draw() {
      const ax = axes(c1, { xMin: 1, xMax: Math.max(20, n), yMin: 2, yMax: 12, yLabel: '추정값 V (표본 평균)', xLabel: '샘플 수 n', yTicks: [2, 4, 6, 7, 8, 10, 12] });
      hline(c1, ax, 7, C.sage, '참값 7');
      polyline(c1, ax, hist, C.accent, 2.2, 1);
      const ax2 = axes(c2, { xMin: 1.5, xMax: 12.5, yMin: 0, yMax: 0.2, yLabel: '확률', xLabel: '눈의 합', xTicks: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], yTicks: [0, .05, .1, .15, .2], yFmt: v => v.toFixed(2) });
      for (let s = 2; s <= 12; s++) {
        const bw = ax2.pw / 11 * 0.7, x = ax2.X(s) - bw / 2;
        const emp = n ? counts[s] / n : 0;
        c2.fillStyle = s === last ? C.honey : C.accent; c2.globalAlpha = .8; c2.fillRect(x, ax2.Y(Math.min(emp, .2)), bw, ax2.Y(0) - ax2.Y(Math.min(emp, .2))); c2.globalAlpha = 1;
        c2.strokeStyle = C.sage; c2.lineWidth = 2.5; c2.beginPath(); c2.moveTo(x - 3, ax2.Y(P[s])); c2.lineTo(x + bw + 3, ax2.Y(P[s])); c2.stroke();
      }
      c2.font = '600 12px ' + FONT; c2.textAlign = 'left'; c2.textBaseline = 'top';
      c2.fillStyle = C.accent; c2.fillRect(ax2.L + 8, ax2.T + 7, 12, 12); c2.fillStyle = C.ink2; c2.fillText('샘플 모델: 관측 빈도', ax2.L + 24, ax2.T + 6);
      c2.fillStyle = C.sage; c2.fillRect(ax2.L + 8, ax2.T + 28, 12, 4); c2.fillStyle = C.ink2; c2.fillText('분포 모델: 실제 확률', ax2.L + 24, ax2.T + 24);
      $('n').textContent = n; $('V').textContent = n ? V.toFixed(3) : '–'; $('last').textContent = last === null ? '–' : last;
    }
    el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { for (let i = 0; i < +b.dataset.n; i++) sample(); draw(); });
    $('reset').onclick = reset; reset();
    return {};
  };

  /* =========================================================
     7. Importance sampling (ch05)
     ========================================================= */
  Demos.importance = function (el) {
    const x = [1, 2, 3], pi = [0.1, 0.1, 0.8];
    const $ = mount(el, `
      <span class="demo-title">LIVE DEMO · 중요도 샘플링과 분산</span>
      <div class="controls">
        <label>행동 분포 b <select data-r="b"><option value="0.3333,0.3333,0.3334">b = [1/3, 1/3, 1/3]</option><option value="0.2,0.2,0.6" selected>b = [0.2, 0.2, 0.6]</option><option value="0.1,0.1,0.8">b = π (같은 분포)</option><option value="0.45,0.45,0.1">b = [0.45, 0.45, 0.1] (나쁜 선택)</option></select></label>
        <span class="hint">π = [0.1, 0.1, 0.8], x ∈ {1, 2, 3}, 참값 E<sub>π</sub>[x] = 2.7 · 실험 1회 = 샘플 100개의 평균</span>
      </div>
      <div data-r="c"></div>
      <div class="controls" style="margin:10px 0 0">
        <button class="btn" data-r="r1">실험 1회</button><button class="btn primary" data-r="r50">실험 50회</button><button class="btn" data-r="reset">↺ 초기화</button>
        <div class="stats"><span class="stat">실험 수 <b data-r="k">0</b></span><span class="stat">MC 추정값 분산 <b data-r="vm">–</b></span><span class="stat">IS 추정값 분산 <b data-r="vi">–</b></span></div>
      </div>`);
    const ctx = canvas($('c'), 1090, 270);
    let mc, is;
    const b = () => $('b').value.split(',').map(Number);
    function experiment() {
      let s1 = 0, s2 = 0; const bb = b();
      for (let k = 0; k < 100; k++) { s1 += x[choice(pi)]; const i = choice(bb); s2 += (pi[i] / bb[i]) * x[i]; }
      mc.push(s1 / 100); is.push(s2 / 100);
    }
    const variance = a => { if (a.length < 2) return null; const m = a.reduce((p, c) => p + c, 0) / a.length; return a.reduce((p, c) => p + (c - m) * (c - m), 0) / a.length; };
    function draw() {
      const W = ctx.W, H = ctx.H; ctx.clearRect(0, 0, W, H);
      const L = 170, R = 20, xMin = 1.5, xMax = 4.0, X = v => L + (Math.max(xMin, Math.min(xMax, v)) - xMin) / (xMax - xMin) * (W - L - R);
      ctx.fillStyle = C.paper; ctx.fillRect(L, 10, W - L - R, H - 46);
      ctx.font = '12px ' + FONT; ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (let v = 1.5; v <= 4.0001; v += 0.25) { ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(X(v), 10); ctx.lineTo(X(v), H - 36); ctx.stroke(); ctx.fillText(v.toFixed(2), X(v), H - 30); }
      ctx.strokeStyle = C.sage; ctx.lineWidth = 2.5; ctx.setLineDash([7, 5]); ctx.beginPath(); ctx.moveTo(X(2.7), 6); ctx.lineTo(X(2.7), H - 36); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
      ctx.fillStyle = C.sage; ctx.font = '700 12px ' + FONT; ctx.fillText('참값 2.7', X(2.7), H - 16);
      [[mc, C.accent, '몬테카를로 (π로 샘플링)', 70], [is, C.sky, '중요도 샘플링 (b로 샘플링 × ρ)', 170]].forEach(([arr, col, lab, y]) => {
        ctx.fillStyle = C.ink; ctx.font = '700 14px ' + FONT; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(lab.split(' (')[0], L - 14, y - 8);
        ctx.font = '12px ' + FONT; ctx.fillStyle = C.ink2; ctx.fillText('(' + lab.split(' (')[1], L - 14, y + 10);
        arr.forEach((v, i) => { ctx.fillStyle = col; ctx.globalAlpha = .55; ctx.beginPath(); ctx.arc(X(v), y + ((i * 37) % 31) - 15, 5, 0, 7); ctx.fill(); });
        ctx.globalAlpha = 1;
      });
      $('k').textContent = mc.length;
      const vm = variance(mc), vi = variance(is);
      $('vm').textContent = vm === null ? '–' : vm.toFixed(4); $('vi').textContent = vi === null ? '–' : vi.toFixed(4);
    }
    function reset() { mc = []; is = []; draw(); }
    $('r1').onclick = () => { experiment(); draw(); }; $('r50').onclick = () => { for (let i = 0; i < 50; i++) experiment(); draw(); };
    $('reset').onclick = reset; $('b').addEventListener('change', reset); reset();
    return {};
  };

  /* =========================================================
     8. Linear regression / 2-layer NN fitting (ch07)
     ========================================================= */
  Demos.nnfit = function (el) {
    const $ = mount(el, `
      <span class="demo-title">LIVE DEMO · 경사 하강법으로 학습하기</span>
      <div class="controls">
        <label>모델 <select data-r="m"><option value="lin">선형 회귀 (y = Wx + b)</option><option value="nn" selected>신경망 (은닉 10, 시그모이드)</option></select></label>
        <label>학습률 <input type="range" data-r="lr" min="0.01" max="0.5" step="0.01" value="0.2"><span class="val" data-r="lrv"></span></label>
        <button class="btn primary" data-r="play">▶ 학습 시작</button><button class="btn" data-r="reset">↺ 초기화 (새 가중치)</button>
      </div>
      <div class="row" style="gap:16px;flex-wrap:nowrap;align-items:flex-start" data-r="charts"></div>
      <div class="stats mt1"><span class="stat">반복 <b data-r="it">0</b></span><span class="stat">손실 (MSE) <b data-r="loss">–</b></span><span class="stat" data-r="pw">매개변수 <b data-r="par">–</b></span></div>`);
    const c1 = canvas($('charts'), 600, 320), c2 = canvas($('charts'), 490, 320);
    let X, Y, P, it, lossHist;
    const sig = z => 1 / (1 + Math.exp(-z));
    function data() {
      X = []; Y = [];
      for (let i = 0; i < 100; i++) { const x = Math.random(); X.push(x); Y.push($('m').value === 'lin' ? 5 + 2 * x + Math.random() : Math.sin(2 * Math.PI * x) + Math.random()); }
    }
    function init() {
      if ($('m').value === 'lin') P = { W: 0, b: 0 };
      else P = { W1: Array.from({ length: 10 }, () => randn()), b1: new Array(10).fill(0), W2: Array.from({ length: 10 }, () => randn() * Math.sqrt(1 / 10)), b2: 0 };
      it = 0; lossHist = [];
    }
    function predict(x) {
      if ($('m').value === 'lin') return P.W * x + P.b;
      let y = P.b2; for (let j = 0; j < 10; j++) y += sig(x * P.W1[j] + P.b1[j]) * P.W2[j]; return y;
    }
    function trainStep() {
      const lr = +$('lr').value, n = X.length; let loss = 0;
      if ($('m').value === 'lin') {
        let gW = 0, gb = 0;
        for (let i = 0; i < n; i++) { const d = P.W * X[i] + P.b - Y[i]; loss += d * d; gW += 2 * d * X[i] / n; gb += 2 * d / n; }
        P.W -= lr * gW; P.b -= lr * gb;
      } else {
        const gW1 = new Array(10).fill(0), gb1 = new Array(10).fill(0), gW2 = new Array(10).fill(0); let gb2 = 0;
        for (let i = 0; i < n; i++) {
          const h = P.W1.map((w, j) => sig(X[i] * w + P.b1[j]));
          let y = P.b2; for (let j = 0; j < 10; j++) y += h[j] * P.W2[j];
          const d = y - Y[i]; loss += d * d; const dy = 2 * d / n;
          gb2 += dy;
          for (let j = 0; j < 10; j++) { gW2[j] += h[j] * dy; const dz = dy * P.W2[j] * h[j] * (1 - h[j]); gW1[j] += X[i] * dz; gb1[j] += dz; }
        }
        for (let j = 0; j < 10; j++) { P.W1[j] -= lr * gW1[j]; P.b1[j] -= lr * gb1[j]; P.W2[j] -= lr * gW2[j]; }
        P.b2 -= lr * gb2;
      }
      it++; loss /= n; lossHist.push(loss); return loss;
    }
    function draw() {
      $('lrv').textContent = (+$('lr').value).toFixed(2);
      const lin = $('m').value === 'lin';
      const ax = axes(c1, { xMin: 0, xMax: 1, yMin: lin ? 4.5 : -1.2, yMax: lin ? 8 : 2.2, xLabel: 'x', yLabel: 'y', xTicks: [0, .2, .4, .6, .8, 1] });
      c1.fillStyle = C.sky; X.forEach((x, i) => { c1.beginPath(); c1.arc(ax.X(x), ax.Y(Y[i]), 3.6, 0, 7); c1.fill(); });
      c1.save(); c1.beginPath(); c1.rect(ax.L, ax.T, ax.pw, ax.ph); c1.clip();
      c1.strokeStyle = C.accent; c1.lineWidth = 3; c1.beginPath();
      for (let k = 0; k <= 100; k++) { const x = k / 100, y = predict(x); k ? c1.lineTo(ax.X(x), ax.Y(y)) : c1.moveTo(ax.X(x), ax.Y(y)); }
      c1.stroke(); c1.restore();
      const ymax = lossHist.length ? Math.max(0.05, Math.min(lin ? 40 : 2, Math.max.apply(null, lossHist.slice(0, 50)))) : 1;
      const ax2 = axes(c2, { xMin: 0, xMax: Math.max(lin ? 100 : 2000, it), yMin: 0, yMax: ymax, xLabel: '반복 횟수', yLabel: '손실', yFmt: v => v.toFixed(2) });
      polyline(c2, ax2, lossHist, C.accent, 2, 1);
      $('it').textContent = it; $('loss').textContent = lossHist.length ? lossHist[lossHist.length - 1].toFixed(4) : '–';
      $('pw').style.display = lin ? '' : 'none'; if (lin) $('par').textContent = 'W = ' + P.W.toFixed(3) + ', b = ' + P.b.toFixed(3);
    }
    const runner = loop(() => { const lin = $('m').value === 'lin'; for (let k = 0; k < (lin ? 1 : 40); k++) trainStep(); draw(); if (it >= (lin ? 300 : 10000)) { setPlay(false); return false; } });
    function setPlay(on) { on ? runner.start() : runner.stop(); $('play').textContent = on ? '❚❚ 일시정지' : '▶ 학습 시작'; }
    function reset() { setPlay(false); data(); init(); draw(); }
    $('play').onclick = () => setPlay(!runner.on); $('reset').onclick = reset;
    $('m').addEventListener('change', () => { $('lr').value = $('m').value === 'lin' ? 0.1 : 0.2; reset(); });
    $('lr').addEventListener('input', draw);
    if (el.dataset.model) { $('m').value = el.dataset.model; $('lr').value = el.dataset.model === 'lin' ? 0.1 : 0.2; }
    reset();
    return { leave() { setPlay(false); } };
  };

  /* =========================================================
     9. CartPole (ch08) — physics from Gym's CartPole-v0
     ========================================================= */
  Demos.cartpole = function (el) {
    const $ = mount(el, `
      <span class="demo-title">LIVE DEMO · 카트 폴 (CartPole-v0 물리 재현)</span>
      <div class="controls">
        <label>에이전트 <select data-r="mode"><option value="random">무작위 에이전트</option><option value="rule">규칙 기반 (막대가 기운 쪽으로 밀기)</option><option value="human">내가 직접 조종 (A / D 키, 0.5배속)</option></select></label>
        <button class="btn primary" data-r="go">▶ 에피소드 시작</button>
        <span class="hint" data-r="hint"></span>
      </div>
      <div class="row" style="gap:16px;flex-wrap:nowrap;align-items:flex-start">
        <div data-r="c"></div>
        <div style="flex:1">
          <table class="tbl compact" style="font-size:16px"><tr><th>상태 (관측값)</th><th class="num">값</th></tr>
            <tr><td>카트 위치 x</td><td class="num" data-r="s0">–</td></tr><tr><td>카트 속도 ẋ</td><td class="num" data-r="s1">–</td></tr>
            <tr><td>막대 각도 θ</td><td class="num" data-r="s2">–</td></tr><tr><td>막대 각속도 θ̇</td><td class="num" data-r="s3">–</td></tr>
            <tr><td>행동</td><td class="num" data-r="ac">–</td></tr></table>
          <div data-r="h" class="mt1"></div>
        </div>
      </div>
      <div class="stats" style="margin-top:8px"><span class="stat">현재 스텝(=보상 합) <b data-r="t">0</b></span><span class="stat">최근 결과 <b data-r="last">–</b></span><span class="hint">종료: |θ| > 12° 또는 |x| > 2.4 또는 200스텝 달성</span></div>`);
    const ctx = canvas($('c'), 640, 270), hctx = canvas($('h'), 400, 120);
    const G = 9.8, MC = 1.0, MP = 0.1, TM = 1.1, LEN = 0.5, PML = 0.05, FM = 10.0, TAU = 0.02, TH = 12 * 2 * Math.PI / 360, XT = 2.4;
    let st, t, running = false, timer = null, history = [], lastA = null, keyDir = 0, flip = 0;
    function reset() { st = [0, 0, 0, 0].map(() => Math.random() * 0.1 - 0.05); t = 0; lastA = null; }
    function stepPhys(a) {
      let [x, xd, th, thd] = st; const f = a === 1 ? FM : -FM, c = Math.cos(th), s = Math.sin(th);
      const temp = (f + PML * thd * thd * s) / TM;
      const thacc = (G * s - c * temp) / (LEN * (4 / 3 - MP * c * c / TM));
      const xacc = temp - PML * thacc * c / TM;
      x += TAU * xd; xd += TAU * xacc; th += TAU * thd; thd += TAU * thacc; st = [x, xd, th, thd]; t++;
      return Math.abs(x) > XT || Math.abs(th) > TH || t >= 200;
    }
    function policy() {
      const mode = $('mode').value;
      if (mode === 'random') return Math.random() < 0.5 ? 0 : 1;
      if (mode === 'rule') return st[2] + 0.5 * st[3] > 0 ? 1 : 0;
      if (keyDir) return keyDir > 0 ? 1 : 0; flip ^= 1; return flip;
    }
    function draw() {
      const W = ctx.W, H = ctx.H; ctx.clearRect(0, 0, W, H);
      const grd = ctx.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#FFF7EA'); grd.addColorStop(1, '#FFEBD3');
      ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
      const sc = W / (2 * XT * 1.1), cx0 = W / 2, ty = 200;
      ctx.strokeStyle = C.ink2; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(10, ty); ctx.lineTo(W - 10, ty); ctx.stroke();
      ctx.fillStyle = 'rgba(210,75,75,.15)'; ctx.fillRect(0, ty - 120, cx0 - XT * sc, 140); ctx.fillRect(cx0 + XT * sc, ty - 120, W, 140);
      const cx = cx0 + st[0] * sc;
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - 34, ty - 22, 68, 30, 6) : ctx.rect(cx - 34, ty - 22, 68, 30); ctx.fill();
      ctx.save(); ctx.translate(cx, ty - 18); ctx.rotate(st[2]);
      ctx.fillStyle = C.honey; ctx.strokeStyle = '#B9741C'; ctx.lineWidth = 2; ctx.beginPath(); ctx.rect(-6, -2 * LEN * sc, 12, 2 * LEN * sc); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.fillStyle = C.sky; ctx.beginPath(); ctx.arc(cx, ty - 18, 6, 0, 7); ctx.fill();
      if (lastA !== null) { ctx.fillStyle = C.accent; ctx.font = '800 26px ' + FONT; ctx.textAlign = 'center'; ctx.fillText(lastA === 1 ? '→' : '←', cx + (lastA === 1 ? -52 : 52), ty - 2); }
      ctx.fillStyle = C.ink2; ctx.font = '700 15px ' + FONT; ctx.textAlign = 'left'; ctx.fillText('t = ' + t, 14, 24);
      ['s0', 's1', 's2', 's3'].forEach((k, i) => $(k).textContent = (i === 2 ? (st[i] * 180 / Math.PI).toFixed(1) + '°' : st[i].toFixed(3)));
      $('ac').textContent = lastA === null ? '–' : (lastA === 1 ? '1 (오른쪽으로 밀기)' : '0 (왼쪽으로 밀기)'); $('t').textContent = t;
      // history
      const ax = axes(hctx, { xMin: 0, xMax: 20, yMin: 0, yMax: 200, yTicks: [0, 100, 200], noX: true, L: 34, B: 10, T: 8 });
      const bw = ax.pw / 20;
      history.slice(-20).forEach((h, i) => { hctx.fillStyle = h.mode === 'random' ? C.honey : h.mode === 'rule' ? C.sage : C.sky; hctx.fillRect(ax.L + i * bw + 2, ax.Y(h.t), bw - 4, ax.Y(0) - ax.Y(h.t)); });
      hctx.fillStyle = C.ink2; hctx.font = '600 11px ' + FONT; hctx.textAlign = 'left'; hctx.fillText('최근 에피소드 보상 (주황=무작위, 초록=규칙, 파랑=사람)', ax.L + 4, ax.T + 10);
    }
    function stop() { running = false; clearInterval(timer); timer = null; $('go').textContent = '▶ 에피소드 시작'; }
    function start() {
      stop(); reset(); running = true; $('go').textContent = '■ 중지';
      const human = $('mode').value === 'human';
      timer = setInterval(() => {
        lastA = policy(); const done = stepPhys(lastA); draw();
        if (done) { history.push({ t, mode: $('mode').value }); $('last').textContent = t + (t >= 200 ? ' (성공!)' : ''); stop(); draw(); }
      }, human ? 40 : 20);
    }
    const kd = e => { if (!el.closest('.slide').classList.contains('active')) return; if (e.key === 'a' || e.key === 'A') keyDir = -1; if (e.key === 'd' || e.key === 'D') keyDir = 1; };
    const ku = e => { if (e.key === 'a' || e.key === 'A' || e.key === 'd' || e.key === 'D') keyDir = 0; };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    $('go').onclick = () => running ? stop() : start();
    $('mode').addEventListener('change', () => { stop(); hint(); });
    function hint() { $('hint').textContent = $('mode').value === 'human' ? 'A = 왼쪽, D = 오른쪽 (키를 떼면 좌우 번갈아 밀기)' : ''; }
    reset(); hint(); draw();
    return { leave: stop };
  };

  /* =========================================================
     10. REINFORCE with/without baseline on a 3-armed problem (ch09)
     ========================================================= */
  Demos.pgbaseline = function (el) {
    const MU = [5, 6, 7], EP = 500;
    const $ = mount(el, `
      <span class="demo-title">LIVE DEMO · 정책 경사법: 베이스라인의 효과</span>
      <div class="controls">
        <label>학습률 <input type="range" data-r="lr" min="0.005" max="0.06" step="0.005" value="0.02"><span class="val" data-r="lrv"></span></label>
        <button class="btn primary" data-r="run">▶ 1회 학습 (애니메이션)</button>
        <button class="btn sage" data-r="avg">30회 평균 비교</button>
        <span class="hint">행동 3개, 보상 ~ N(5,1) · N(6,1) · N(7,1) — 보상이 모두 양수인 상황</span>
      </div>
      <div class="row" style="gap:16px;flex-wrap:nowrap;align-items:flex-start">
        <div data-r="c"></div>
        <div style="flex:1" data-r="bars"></div>
      </div>`);
    const ctx = canvas($('c'), 720, 330), bctx = canvas($('bars'), 360, 330);
    let A, B, cA, cB, anim = null, avgMode = false;
    const soft = th => { const m = Math.max.apply(null, th), e = th.map(v => Math.exp(v - m)), s = e.reduce((p, c) => p + c, 0); return e.map(v => v / s); };
    function learner(useBase) { return { th: [0, 0, 0], base: 0, n: 0, useBase }; }
    function upd(L, lr) {
      const p = soft(L.th), a = choice(p), G = MU[a] + randn();
      const adv = L.useBase ? G - L.base : G;
      for (let i = 0; i < 3; i++) L.th[i] += lr * adv * ((i === a ? 1 : 0) - p[i]);
      L.n++; L.base += (G - L.base) / L.n;
      return soft(L.th)[2];
    }
    function draw() {
      $('lrv').textContent = (+$('lr').value).toFixed(3);
      const ax = axes(ctx, { xMin: 0, xMax: EP, yMin: 0, yMax: 1, yLabel: 'π(최고 행동)', xLabel: '에피소드', yTicks: [0, .25, .5, .75, 1], yFmt: v => v.toFixed(2) });
      polyline(ctx, ax, cA, C.honey, avgMode ? 3 : 2); polyline(ctx, ax, cB, C.sage, avgMode ? 3 : 2);
      ctx.font = '700 13px ' + FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillStyle = C.honey; ctx.fillRect(ax.L + 10, ax.T + 10, 14, 4); ctx.fillText('베이스라인 없음: G·∇log π', ax.L + 30, ax.T + 4);
      ctx.fillStyle = C.sage; ctx.fillRect(ax.L + 10, ax.T + 30, 14, 4); ctx.fillText('베이스라인 있음: (G − b)·∇log π', ax.L + 30, ax.T + 24);
      if (avgMode) { ctx.fillStyle = C.ink2; ctx.font = '600 12px ' + FONT; ctx.fillText('30회 실행 평균', ax.L + 10, ax.T + 46); }
      // bars of current policies
      const W = bctx.W, H = bctx.H; bctx.clearRect(0, 0, W, H);
      [[A, '베이스라인 없음', C.honey, 10], [B, '베이스라인 있음', C.sage, 175]].forEach(([L, lab, col, y0]) => {
        bctx.fillStyle = C.ink; bctx.font = '700 14px ' + FONT; bctx.textAlign = 'left'; bctx.textBaseline = 'top'; bctx.fillText(lab + (avgMode ? ' (마지막 실행)' : ''), 6, y0);
        const p = L ? soft(L.th) : [1 / 3, 1 / 3, 1 / 3];
        p.forEach((v, i) => {
          const y = y0 + 26 + i * 40; bctx.fillStyle = '#F6EADB'; bctx.fillRect(86, y, 250, 28);
          bctx.fillStyle = col; bctx.fillRect(86, y, 250 * v, 28);
          bctx.fillStyle = C.ink2; bctx.font = '600 13px ' + FONT; bctx.fillText('행동 ' + i + ' (μ=' + MU[i] + ')', 4, y + 7);
          bctx.fillStyle = C.ink; bctx.font = '700 13px ' + MONO; bctx.textAlign = 'right'; bctx.fillText(v.toFixed(2), 332, y + 7); bctx.textAlign = 'left';
        });
      });
    }
    function stopAnim() { if (anim) { clearInterval(anim); anim = null; } }
    function runOne() {
      stopAnim(); avgMode = false; A = learner(false); B = learner(true); cA = []; cB = []; const lr = +$('lr').value;
      anim = setInterval(() => { for (let k = 0; k < 5; k++) { cA.push(upd(A, lr)); cB.push(upd(B, lr)); } draw(); if (cA.length >= EP) stopAnim(); }, 16);
    }
    function runAvg() {
      stopAnim(); avgMode = true; const lr = +$('lr').value, R = 30; cA = new Array(EP).fill(0); cB = new Array(EP).fill(0);
      for (let r = 0; r < R; r++) { A = learner(false); B = learner(true); for (let e = 0; e < EP; e++) { cA[e] += upd(A, lr) / R; cB[e] += upd(B, lr) / R; } }
      draw();
    }
    $('run').onclick = runOne; $('avg').onclick = runAvg; $('lr').addEventListener('input', draw);
    A = null; B = null; cA = []; cB = []; draw();
    return { leave: stopAnim };
  };

  /* =========================================================
     11. Clickable taxonomy (ch10) — nodes carry data-info
     ========================================================= */
  Demos.taxonomy = function (el) {
    const panel = el.querySelector('[data-r="info"]');
    el.querySelectorAll('[data-info]').forEach(n => {
      n.addEventListener('click', () => {
        el.querySelectorAll('[data-info]').forEach(m => m.classList.remove('on'));
        n.classList.add('on'); panel.innerHTML = '<h3>' + n.textContent + '</h3>' + n.dataset.info;
        if (window.renderMathInElement) window.renderMathInElement(panel, { delimiters: [{ left: '$', right: '$', display: false }], throwOnError: false });
      });
    });
    return {};
  };
})();
