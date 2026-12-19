// 마크다운 + 수식 + 플로차트 + 그래프 + 그리드 + 확인 문제 렌더링
import { h, esc, emit } from './util.js';

/* ───────── 수식 ───────── */
export function tex(src, display = false) {
  try {
    return window.katex.renderToString(src, { displayMode: display, throwOnError: false, strict: false, trust: c => c.command === '\\htmlData' });
  } catch { return `<code>${esc(src)}</code>`; }
}
const aiTex = (src, display) => window.katex.renderToString(src, { displayMode: display, throwOnError: false, strict: false });  // AI가 쓴 수식은 trust 없이

/* ───────── 마크다운 ───────── */
const BLOCKS = new Set(['mermaid', 'chart', 'grid', 'quiz']);
let ready = false;
function setup() {
  if (ready) return; ready = true;
  window.marked.use({
    gfm: true, breaks: false,
    renderer: {
      html(t) { return esc(t.text); },                       // 원시 HTML은 글자로만 보여 준다
      image(t) { return esc(t.text || ''); },
      link(t) {
        const ok = /^https?:\/\//i.test(t.href);
        const body = this.parser.parseInline(t.tokens);
        return ok ? `<a href="${esc(t.href)}" target="_blank" rel="noopener noreferrer">${body}</a>` : body;
      },
      code(t) {
        const lang = (t.lang || '').trim().split(/\s/)[0].toLowerCase();
        if (BLOCKS.has(lang)) return `<div class="blk" data-kind="${lang}" data-closed="${/```\s*$/.test(t.raw) ? 1 : 0}" data-src="${esc(t.text)}"></div>`;
        let body = esc(t.text);
        if (window.hljs?.getLanguage(lang) && lang !== 'text') body = window.hljs.highlight(t.text, { language: lang }).value;
        return `<pre class="md"><code>${body}</code></pre>`;
      },
    },
  });
}
const SPLIT = /(```[\s\S]*?(?:```|$)|`[^`\n]+`)|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?![\s$])((?:[^$\n\\]|\\.)+?)(?<!\s)\$(?!\d)/g;

export function markdown(el, text, { final = true } = {}) {
  setup();
  const math = [];
  const src = text.replace(SPLIT, (m, code, d1, d2, i1, i2) => {
    if (code) return code;
    const display = d1 ?? d2;
    math.push(aiTex(display ?? i1 ?? i2, display !== undefined));
    return `${math.length - 1}`;
  });
  el.innerHTML = window.marked.parse(src).replace(/(\d+)/g, (_, i) => math[i]);
  linkLines(el);
  for (const b of el.querySelectorAll('.blk')) {
    if (!final || b.dataset.closed !== '1') { b.classList.add('wait'); b.textContent = { mermaid: '플로차트', chart: '그래프', grid: '그리드', quiz: '확인 문제' }[b.dataset.kind] + ' 그리는 중…'; }
    else hydrate(b);
  }
}

/* L34, L26-31 → 누르면 코드로 이동 */
const LINE = /\bL(\d{1,3})(?:\s?[-–~]\s?L?(\d{1,3}))?(?!\w)/g;
function linkLines(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentElement.closest('pre,a,.katex,.blk,button') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
  for (const n of nodes) {
    LINE.lastIndex = 0; if (!LINE.test(n.data)) continue;
    const f = document.createDocumentFragment(); let last = 0;
    n.data.replace(LINE, (m, a, b, i) => {
      f.append(n.data.slice(last, i), lineRef(+a, +(b || a))); last = i + m.length; return m;
    });
    f.append(n.data.slice(last)); n.replaceWith(f);
  }
}
export const lineRef = (a, b = a) => h('button.lref', { type: 'button', title: '코드에서 보기', onclick: () => emit('lines', { a, b }) }, a === b ? `L${a}` : `L${a}–${b}`);

/* ───────── 블록 ───────── */
function hydrate(b) {
  const { kind, src } = b.dataset;
  b.textContent = '';
  try {
    if (kind === 'mermaid') { mermaidInto(b, src); return; }
    const d = JSON.parse(src);
    if (kind === 'chart') b.append(chart(d));
    if (kind === 'grid') b.append(h('figure.gridfig', {}, d.title && h('figcaption', {}, d.title), grid(checkGrid({ k: d.kind, d: d.data }))));
    if (kind === 'quiz') b.append(quizCard(d));
  } catch (e) {
    b.append(h('pre.md', {}, src), h('p.muted', {}, '그림으로 바꾸지 못해 원문을 보여 드립니다.'));
  }
}
function checkGrid(g) {
  const ok = Array.isArray(g.d) && g.d.length === 3 && g.d.every(r => r.length === 4 && r.every(c => (g.k === 'q' ? Array.isArray(c) && c.length === 4 : typeof c === 'number' || c === null)));
  if (!ok) throw new Error('grid');
  return g;
}

let merReady = false, merN = 0;
export async function mermaidInto(el, src) {
  if (!merReady) {
    merReady = true;
    window.mermaid.initialize({
      startOnLoad: false, securityLevel: 'strict', theme: 'base', fontFamily: 'Pretendard, "Malgun Gothic", sans-serif',
      themeVariables: { fontSize: '15px', primaryColor: '#FFFFFF', primaryBorderColor: '#D9BE9C', primaryTextColor: '#3A2A1F', lineColor: '#A08468', edgeLabelBackground: '#FFFBF5', secondaryColor: '#FFF0D4', tertiaryColor: '#FFFBF5' },
      flowchart: { curve: 'basis', padding: 10, nodeSpacing: 34, rankSpacing: 34, useMaxWidth: false },
    });
    await Promise.all(['500 15px Pretendard', '700 15px Pretendard'].map(f => document.fonts.load(f, '가a')));
  }
  const id = 'mmd' + (++merN);
  try {
    const { svg } = await window.mermaid.render(id, src);
    el.innerHTML = svg;
    return el.querySelector('svg');
  } catch (e) {
    document.getElementById('d' + id)?.remove();
    el.replaceChildren(h('pre.md', {}, src), h('p.muted', {}, '플로차트 문법 오류로 원문을 보여 드립니다.'));
    return null;
  }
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
  return s.split(/(\$[^$]+\$|`[^`]+`)/).map(p => (p[0] === '$' && p.length > 2 ? aiTex(p.slice(1, -1), false) : p[0] === '`' && p.length > 2 ? `<code>${esc(p.slice(1, -1))}</code>` : esc(p))).join('');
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

/* ───────── 꺾은선 그래프 (dataviz 검증 팔레트, 고정 순서) ───────── */
const SERIES = ['#E35D35', '#2A7FB8', '#3E9A6B', '#8E5BA8'];
const nf = v => { const a = Math.abs(v); return a >= 1000 ? Math.round(v).toLocaleString() : String(+v.toFixed(a >= 10 ? 1 : 3)); };
function ticks(a, b, n = 4) {
  const raw = (b - a) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= raw);
  const out = []; for (let v = Math.ceil(a / st) * st; v <= b + st * 1e-6; v += st) out.push(Math.abs(v) < st * 1e-6 ? 0 : v); return out;
}
export function chart(d) {
  const series = (d.series || []).slice(0, 4).map(z => ({ name: String(z.name || ''), pts: (z.points || []).map(p => [+p[0], +p[1]]).filter(p => p.every(Number.isFinite)).sort((a, b) => a[0] - b[0]) })).filter(z => z.pts.length);
  if (!series.length) throw new Error('chart');
  const W = 460, H = 250, L = 46, R = 22, T = 12, B = 40, all = series.flatMap(z => z.pts);
  let [x0, x1] = [Math.min(...all.map(p => p[0])), Math.max(...all.map(p => p[0]))], [y0, y1] = [Math.min(0, ...all.map(p => p[1])), Math.max(...all.map(p => p[1]))];
  if (x0 === x1) x1 = x0 + 1;
  if (y0 === y1) y1 = y0 + 1;
  y1 += (y1 - y0) * 0.06;
  const X = v => L + (v - x0) / (x1 - x0) * (W - L - R), Y = v => H - B - (v - y0) / (y1 - y0) * (H - T - B);
  const cross = s('line', { y1: T, y2: H - B, class: 'c-cross', visibility: 'hidden' }), dots = series.map((z, i) => s('circle', { r: 4.5, fill: SERIES[i], class: 'c-dot', visibility: 'hidden' }));
  const tip = h('div.c-tip', { hidden: true });
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': d.title || '그래프' },
    ticks(y0, y1).map(v => [s('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'c-grid' }), s('text', { x: L - 7, y: Y(v) + 4, class: 'c-ty' }, nf(v))]),
    ticks(x0, x1, 5).map(v => s('text', { x: X(v), y: H - B + 17, class: 'c-tx' }, nf(v))),
    s('text', { x: (L + W - R) / 2, y: H - 5, class: 'c-lab' }, d.xlabel || ''), s('text', { x: 12, y: (T + H - B) / 2, class: 'c-lab', transform: `rotate(-90 12 ${(T + H - B) / 2})` }, d.ylabel || ''),
    series.map((z, i) => (z.pts.length > 1 ? s('polyline', { points: z.pts.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' '), stroke: SERIES[i], class: 'c-line' }) : s('circle', { cx: X(z.pts[0][0]), cy: Y(z.pts[0][1]), r: 5, fill: SERIES[i] }))),
    cross, dots);
  const near = (pts, x) => pts.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), vx = x0 + ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * (x1 - x0), p0 = near(series.flatMap(z => z.pts), vx);
    cross.setAttribute('x1', X(p0[0])); cross.setAttribute('x2', X(p0[0])); cross.setAttribute('visibility', 'visible');
    tip.replaceChildren(h('b', {}, `${d.xlabel || 'x'} ${nf(p0[0])}`), ...series.map((z, i) => {
      const p = near(z.pts, p0[0]); dots[i].setAttribute('cx', X(p[0])); dots[i].setAttribute('cy', Y(p[1])); dots[i].setAttribute('visibility', 'visible');
      return h('div', {}, h('i', { style: 'background:' + SERIES[i] }), series.length > 1 ? z.name + ' ' : '', nf(p[1]));
    }));
    tip.hidden = false; tip.style.left = Math.min(r.width - 140, Math.max(0, X(p0[0]) / W * r.width + 10)) + 'px';
  });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; [cross, ...dots].forEach(c => c.setAttribute('visibility', 'hidden')); });
  const xs = [...new Set(all.map(p => p[0]))].sort((a, b) => a - b);
  const table = h('details.c-table', {}, h('summary', {}, '표로 보기'), h('table', {}, h('tr', {}, h('th', {}, d.xlabel || 'x'), series.map(z => h('th', {}, z.name || d.ylabel || '값'))), xs.map(x => h('tr', {}, h('td', {}, nf(x)), series.map(z => h('td', {}, (p => (p ? nf(p[1]) : '–'))(z.pts.find(q => q[0] === x))))))));
  return h('figure.chartfig', {}, d.title && h('figcaption', {}, d.title), series.length > 1 && h('div.legend', {}, series.map((z, i) => h('span', {}, h('i', { style: 'background:' + SERIES[i] }), z.name))), h('div.c-wrap', {}, svg, tip), table);
}
