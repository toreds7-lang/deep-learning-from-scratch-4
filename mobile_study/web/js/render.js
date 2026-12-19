// 수식, 플로차트, 확인 문제, 그리드 월드 그리기 (study/web/js/render.js 에서 AI 답변용 부분을 뺀 것)
import { h, esc } from './util.js';

/* ───────── 수식 ───────── */
export function tex(src, display = false) {
  try {
    return window.katex.renderToString(src, { displayMode: display, throwOnError: false, strict: false, trust: c => c.command === '\\htmlData' });
  } catch { return `<code>${esc(src)}</code>`; }
}

/* ───────── 플로차트: 처음 열 때만 mermaid 를 읽는다 ───────── */
let lib = null, merN = 0;
const loadMermaid = () => (lib ||= new Promise((ok, no) => { document.head.append(h('script', { src: '/vendor/mermaid.min.js', onload: ok, onerror: no })); }).then(async () => {
  window.mermaid.initialize({
    startOnLoad: false, securityLevel: 'strict', theme: 'base', fontFamily: 'Pretendard, sans-serif',
    themeVariables: { fontSize: '15px', primaryColor: '#FFFFFF', primaryBorderColor: '#D9BE9C', primaryTextColor: '#3A2A1F', lineColor: '#A08468', edgeLabelBackground: '#FFFBF5', secondaryColor: '#FFF0D4', tertiaryColor: '#FFFBF5' },
    flowchart: { curve: 'basis', padding: 10, nodeSpacing: 26, rankSpacing: 30, useMaxWidth: false },
  });
  await Promise.all(['500 15px Pretendard', '700 15px Pretendard'].map(f => document.fonts.load(f, '가a')));
}));
export async function mermaidInto(el, src) {
  await loadMermaid();
  const { svg } = await window.mermaid.render('mmd' + (++merN), src);
  el.innerHTML = svg;
  return el.querySelector('svg');
}

/* ───────── 확인 문제 ───────── */
export function quizCard(q, onAnswer) {
  if (!Array.isArray(q.choices) || !(q.answer in q.choices)) throw new Error('quiz');
  const why = h('p.why', { hidden: true });
  const btns = q.choices.map((c, i) => h('button.choice', { type: 'button', onclick: () => pick(i) }, h('i', {}, '①②③④⑤⑥'[i]), h('span', { html: inline(String(c)) })));
  let first = true;
  function pick(i) {
    const ok = i === q.answer;
    btns[i].classList.add(ok ? 'ok' : 'no');
    why.hidden = false;
    why.innerHTML = ok ? '<b>맞아요.</b> ' + inline(q.why || '') : '<b>다시 생각해 보세요.</b>';
    if (ok) btns.forEach(b => { b.disabled = true; }); else btns[i].disabled = true;
    if (first || ok) onAnswer?.(ok, first);
    first = false;
  }
  return h('div.quiz', {}, h('p.q', { html: inline(q.q) }), h('div.choices', {}, btns), why);
}
/* 짧은 글의 인라인 수식·코드 */
export function inline(s) {
  return s.split(/(\$[^$]+\$|`[^`]+`)/).map(p => (p[0] === '$' && p.length > 2 ? tex(p.slice(1, -1)) : p[0] === '`' && p.length > 2 ? `<code>${esc(p.slice(1, -1))}</code>` : esc(p))).join('');
}

/* ───────── SVG ───────── */
const NS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== null) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v);
  e.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false));
  return e;
}

/* ───────── 3×4 그리드 월드 ───────── */
const mix = (a, b, t) => 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',') + ')';
const MID = [255, 253, 248], POS = [95, 167, 127], NEG = [228, 111, 100];
const color = (v, m) => { const t = Math.max(-1, Math.min(1, v / m)); return t >= 0 ? mix(MID, POS, t) : mix(MID, NEG, -t); };
const f2 = v => (Math.abs(v) < 0.005 ? '0' : v.toFixed(2).replace('-', '−'));

export function grid(g, w = 4 * 74) {
  const C = 74, flat = g.d.flat(3).filter(v => typeof v === 'number'), m = Math.max(0.2, ...flat.map(Math.abs));
  const cells = [];
  for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) {
    const X = x * C, Y = y * C, wall = y === 1 && x === 1, goal = y === 0 && x === 3, bomb = y === 1 && x === 3, v = g.d[y][x];
    if (wall) { cells.push(s('rect', { x: X, y: Y, width: C, height: C, class: 'g-wall' })); continue; }
    if (g.k === 'v') {
      cells.push(s('rect', { x: X, y: Y, width: C, height: C, fill: color(v || 0, m), class: 'g-cell' }), s('text', { x: X + C / 2, y: Y + C / 2 + 5, class: 'g-val' }, f2(v || 0)));
    } else if (goal) {
      cells.push(s('rect', { x: X, y: Y, width: C, height: C, class: 'g-goal' }));
    } else {
      const c = [X + C / 2, Y + C / 2], P4 = [[X, Y], [X + C, Y], [X + C, Y + C], [X, Y + C]];
      const tri = [[P4[0], P4[1]], [P4[3], P4[2]], [P4[0], P4[3]], [P4[1], P4[2]]];
      const at = [[C / 2, 17], [C / 2, C - 9], [18, C / 2 + 4], [C - 18, C / 2 + 4]], best = Math.max(...v);
      v.forEach((q, a) => {
        cells.push(s('polygon', { points: [c, ...tri[a]].map(p => p.join(',')).join(' '), fill: color(q, m), class: 'g-tri' }));
        cells.push(s('text', { x: X + at[a][0], y: Y + at[a][1], class: 'g-q' + (q === best && best !== 0 ? ' best' : '') }, f2(q)));
      });
      cells.push(s('rect', { x: X, y: Y, width: C, height: C, class: 'g-line' }));
    }
    if (goal) cells.push(s('text', { x: X + 5, y: Y + 14, class: 'g-tag' }, '목표 +1'));
    if (bomb) cells.push(g.k === 'v' ? s('text', { x: X + 5, y: Y + 14, class: 'g-tag' }, '폭탄 −1')
      : s('g', { transform: `translate(${X + 10},${Y + 12}) scale(.85)`, class: 'g-bomb' }, s('title', {}, '폭탄 −1'), s('circle', { cx: 0, cy: 1.5, r: 6 }), s('path', { d: 'M3 -4 q2 -5 6 -3' })));
  }
  const ring = (p, cls) => p && s('rect', { x: p[1] * C + 2.5, y: p[0] * C + 2.5, width: C - 5, height: C - 5, rx: 6, class: cls });
  return s('svg', { viewBox: `0 0 ${4 * C} ${3 * C}`, width: w, class: 'gridw', role: 'img', 'aria-label': g.k === 'v' ? '상태 가치 그리드' : 'Q 함수 그리드' }, cells, ring(g.n, 'g-next'), ring(g.s, 'g-state'));
}
