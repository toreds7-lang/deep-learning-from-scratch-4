// 레슨의 네 단계: 슬라이드 · 수식과 코드 · 플로차트 · 연습
import { $, $$, h, emit, on, P, STEPS, lessonP, save, toast, reviewMiss, reviewHit } from './util.js';
import { tex, mermaidInto, quizCard, inline } from './render.js';
import { C, mark, showBug, hideBug, stopReplay, pauseReplay, refocus, smooth } from './code.js';

let L = null, tab = 'slides', seg = 'flow';
export const current = () => ({ id: L?.id, tab });
export function markDone(step) { const p = lessonP(L.id); if (!p.done[step]) { p.done[step] = 1; save(); emit('progress'); } }

/* ───────── 단계와 화면 배치 ───────── */
function drawPath() {
  const done = lessonP(L.id).done;
  $('#path').replaceChildren(...STEPS.map(([k, name], i) => h('button' + (done[k] ? '.done' : ''), { role: 'tab', 'aria-selected': String(k === tab), onclick: () => setTab(k) }, h('i', {}, done[k] ? '✓' : String(i + 1)), name)));
}
on('progress', () => L && drawPath());
const SEGS = [['flow', '플로차트'], ['code', '코드'], ['rec', '실제 결과']];
function layout() {
  const s = $('#stage');
  s.dataset.view = bug ? 'bug' : tab; s.dataset.seg = seg;
  for (const [id, show] of [['eq', tab === 'eq'], ['flow', tab === 'flow' && seg !== 'rec'], ['rec', tab === 'flow' && seg === 'rec'], ['practice', tab === 'practice' && !bug], ['bug', !!bug]]) $('#v-' + id).hidden = !show;
  $('#segs').replaceChildren(...SEGS.map(([k, n]) => h('button', { role: 'tab', 'data-k': k, 'aria-selected': String(k === seg), onclick: () => setSeg(k) }, n)));
  const v = tab === 'flow' ? 'flow' : 'eq';
  s.style.setProperty('--h', (P.h[v] || (v === 'flow' ? 50 : 46)) + '%');
}
function setSeg(k) {
  seg = k; if (k === 'rec') pauseReplay();
  layout();
  if (k === 'flow') drawFlow(); else if (k === 'code') refocus();
}
export function setTab(k) {
  if (bug) exitBug();
  if (tab === 'flow' && k !== 'flow') pauseReplay();
  tab = k;
  layout(); drawPath();
  if (k === 'eq') { fitEq(); refocus(); }
  if (k === 'flow') setSeg(seg);
  if (k === 'practice') { drawPractice(); fitTex($('#v-practice')); }
  emit('tab', k);
}

/* 위아래 크기 조절 */
const handle = $('#handle');
function setH(pct) { P.h[tab === 'flow' ? 'flow' : 'eq'] = Math.round(Math.min(78, Math.max(16, pct))); layout(); save(); }
handle.addEventListener('pointerdown', e => {
  const s = $('#stage').getBoundingClientRect();
  handle.setPointerCapture(e.pointerId);
  const mv = m => setH((s.bottom - m.clientY) / s.height * 100);
  const up = () => { handle.removeEventListener('pointermove', mv); };
  handle.addEventListener('pointermove', mv);
  handle.addEventListener('pointerup', up, { once: true }); handle.addEventListener('pointercancel', up, { once: true });
});
handle.addEventListener('keydown', e => { const d = { ArrowUp: 5, ArrowDown: -5 }[e.key]; if (d) { e.preventDefault(); setH((P.h[tab] || 50) + d); } });

/* ───────── ② 수식 ↔ 코드 ───────── */
let picked = null;
const lineNames = refs => [...new Set(refs.map(r => (r.a === r.b ? `L${r.a}` : `L${r.a}–${r.b}`)))].join(' ');
function drawEq() {
  picked = null;
  $('#v-eq').replaceChildren(h('p.lead', { html: inline(L.goal) }), h('p.muted', {}, '수식의 기호나 아래 설명을 누르면 그 값을 계산하는 코드가 표시됩니다. 코드 줄을 눌러도 됩니다.'),
    ...L.equations.map(e => {
      const terms = Object.entries(e.terms), body = h('div.eqbody', { html: tex(e.tex, true) });
      const card = h('article.eqcard', { 'data-eq': e.id }, h('h3', {}, e.title), body,
        terms.length > 0 && h('div.terms', {}, terms.map(([id, t]) => h('button.term', { type: 'button', 'data-term': id, onclick: () => pick(e, id, card) },
          h('span.sym', { html: tex(t.tex) }), h('span.desc', { html: inline(t.desc) }), h('span.at', {}, lineNames(t.refs))))),
        e.note && h('p.eqnote', { html: inline(e.note) }));
      body.addEventListener('click', ev => { const x = ev.target.closest('[data-term]'); if (x) pick(e, x.dataset.term, card); });
      return card;
    }), h('div.nextrow', {}, h('button.btn.primary', { onclick: () => { markDone('eq'); setTab('flow'); } }, '플로차트로 ›')));
}
/* 화면보다 넓은 수식은 글자를 줄이고, 그래도 넓으면 옆으로 밀게 한다(오른쪽 끝을 흐리게 표시) */
export function fitTex(root) {
  for (const b of $$('.eqbody, .eqmini', root)) {
    b.style.fontSize = ''; b.classList.remove('more');
    if (b.clientWidth && b.scrollWidth > b.clientWidth) b.style.fontSize = Math.max(0.78, 1.04 * b.clientWidth / b.scrollWidth - 0.01) + 'em';
    b.classList.toggle('more', b.scrollWidth > b.clientWidth + 2);
  }
}
const fitEq = () => fitTex($('#v-eq'));
new ResizeObserver(fitEq).observe($('#v-eq'));
const unlightEq = () => $$('#v-eq .on').forEach(x => x.classList.remove('on'));
function pick(e, id, card) {
  const key = e.id + '.' + id, again = picked === key;
  unlightEq(); stopReplay();
  if (again) { picked = null; mark([]); return; }
  picked = key;
  card.querySelectorAll(`[data-term="${id}"]`).forEach(x => x.classList.add('on'));
  mark(e.terms[id].refs);
  lightNode(null);
  const p = lessonP(L.id);
  if (!p.terms.includes(key)) { p.terms.push(key); save(); }
  if (p.terms.length >= Math.min(4, L.equations.reduce((s, q) => s + Object.keys(q.terms).length, 0))) markDone('eq');
}
/* 코드 줄 → 그 줄이 쓰인 수식 항과 플로차트 상자 */
function lightLine(n, scroll) {
  unlightEq(); picked = null;
  let first = null;
  for (const e of L.equations) for (const [id, t] of Object.entries(e.terms)) {
    if (!t.refs.some(r => n >= r.a && n <= r.b)) continue;
    const els = $$(`#v-eq [data-eq="${e.id}"] [data-term="${id}"]`);
    els.forEach(x => x.classList.add('on')); first ||= els.at(-1);
  }
  if (scroll && first && tab === 'eq') first.scrollIntoView({ block: 'nearest', behavior: smooth() });
  const node = nodeFor(n);
  if (node || scroll || !lit) lightNode(node); else paintShape($(`#v-flow g.node[data-n="${lit}"]`), 'was');   // 재생 중 상자가 없는 줄: 직전 상자를 테두리로만 남긴다
  return { eq: !!first, node: !!node };
}
on('focus-line', n => {
  stopReplay();
  mark([{ a: n, b: n, tok: '' }], { scroll: false });
  const hit = lightLine(n, true);
  if (tab === 'eq' && !hit.eq) toast(`L${n}에 연결된 수식 기호가 없습니다.`);
  if (tab === 'flow' && !wide()) toast(hit.node ? '‘플로차트’를 누르면 해당 상자를 볼 수 있습니다.' : `L${n}에 연결된 상자가 없습니다.`);
});
on('step', st => { if (st) lightLine(st.l, false); else { unlightEq(); lightNode(null); } });

/* ───────── ③ 플로차트 ───────── */
const wide = () => document.body.classList.contains('land');
let flowFor = '', lit = null;
async function drawFlow() {
  if (flowFor === L.id) { lightNode(lit); return; }
  flowFor = L.id;
  const box = $('#v-flow'), id = L.id, tmp = h('div.flowin');
  box.replaceChildren(h('p.muted.pad', {}, '플로차트를 그리는 중…'));
  let svg;
  try { svg = await mermaidInto(tmp, L.flow.mermaid); } catch (e) { console.error(e); }
  if (L.id !== id) return;                                      // 그리는 사이 다른 레슨으로 옮겼다
  if (!svg) { flowFor = ''; box.replaceChildren(h('p.muted.pad', {}, '플로차트를 그리지 못했습니다. 다시 열어 주세요.')); return; }
  box.replaceChildren(tmp, h('p.flowhint', {}, '상자를 누르면 해당 코드 줄이 아래에 표시됩니다.')); box.scrollTop = 0;
  sizeFlow();
  for (const g of $$('g.node', tmp)) {
    const nid = /flowchart-n_(.+)-\d+$/.exec(g.id)?.[1];
    if (!nid) continue;
    g.dataset.n = nid;
    if (!L.flow.nodes[nid]?.length) continue;
    g.classList.add('link'); g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button');
    const act = () => {
      stopReplay(); lightNode(nid); mark(L.flow.nodes[nid]); peek(L.flow.nodes[nid]);
      const p = lessonP(L.id);
      if (!p.nodes.includes(nid)) p.nodes.push(nid);
      if (p.nodes.length >= Math.min(3, Object.values(L.flow.nodes).filter(r => r.length).length)) markDone('flow');
      save();
    };
    g.addEventListener('click', act);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
  }
  lightNode(C.step ? nodeFor(C.step.l) : lit);
}
function sizeFlow() {                                            // 글자가 너무 작아지면 줄이지 않고 옆으로 민다
  const svg = $('#v-flow svg'); if (!svg) return;
  const w = svg.viewBox.baseVal.width, room = $('#v-flow').clientWidth - 20;
  svg.removeAttribute('height'); svg.style.maxWidth = 'none'; svg.style.width = Math.min(w, Math.max(room, w * 0.78)) + 'px';
}
new ResizeObserver(sizeFlow).observe($('#v-flow'));
/* 세로 화면에서는 플로차트와 코드를 함께 볼 수 없으니, 누른 상자의 코드 줄을 아래 패널에 바로 보여 준다 */
function peek(refs) {
  if (wide()) return;
  const lines = L.source.split('\n'), out = [];
  for (const r of refs) for (let n = r.a; n <= r.b && out.length < 9; n++) if (lines[n - 1].trim()) out.push([n, lines[n - 1]]);
  const ind = Math.min(...out.map(([, s]) => s.match(/^\s*/)[0].length));
  const body = $('#replay .rbody') || $('#replay');
  body.replaceChildren(h('div.peek', {}, out.map(([n, s]) => h('div.ln', {}, h('span.no', {}, 'L' + n), h('code', { html: window.hljs.highlight(s.slice(ind), { language: 'python' }).value })))));
  $('#replay').classList.add('on');
}
function nodeFor(n) {                                           // 그 줄을 담은 상자 가운데 범위가 가장 좁은 것
  let best = null, size = Infinity;
  for (const [id, refs] of Object.entries(L.flow?.nodes || {})) for (const r of refs) if (n >= r.a && n <= r.b && r.b - r.a < size) { best = id; size = r.b - r.a; }
  return best;
}
function paintShape(g, on) {                                     // mermaid 가 색을 인라인 !important 로 넣어서 같은 방식으로 덮는다
  const s = g?.querySelector('rect,polygon,path,circle'); if (!s) return;
  s.dataset.css ??= s.style.cssText; s.style.cssText = s.dataset.css;
  if (on) for (const [k, v] of [['fill', on === 'was' ? '' : '#FFD0B8'], ['stroke', '#B93F1A'], ['stroke-width', on === 'was' ? '1.5px' : '3px']]) if (v) s.style.setProperty(k, v, 'important');
}
function lightNode(id) {
  lit = id;
  $$('#v-flow g.node.on').forEach(x => { x.classList.remove('on'); paintShape(x, false); });
  const g = id && $(`#v-flow g.node[data-n="${id}"]`);
  if (!g) return;
  g.classList.add('on'); paintShape(g, true);
  const box = $('#v-flow'), a = g.getBoundingClientRect(), b = box.getBoundingClientRect();
  if (!b.height) return;
  const o = { behavior: smooth() };
  if (a.top < b.top + 24 || a.bottom > b.bottom - 24) o.top = box.scrollTop + a.top - b.top - b.height / 2 + a.height / 2;
  if (a.left < b.left || a.right > b.right) o.left = box.scrollLeft + a.left - b.left - b.width / 2 + a.width / 2;
  if ('top' in o || 'left' in o) box.scrollTo(o);
}

/* 실제 결과: 원본과, 조건을 바꾼 실험을 PC에서 미리 실행해 둔 기록 */
function drawRec() {
  const part = (stdout, figs, extra) => [
    stdout?.trim() && h('pre.out', {}, stdout.trimEnd()),
    figs?.length > 0 && h('div.figs', {}, figs.map(n => h('img', { src: '/img/' + n, alt: '실제 실행에서 그려진 그림', onclick: () => emit('zoom', '/img/' + n) }))),
    extra && h('details', {}, h('summary', {}, '실행이 끝난 뒤 변수 값'), h('pre.out', {}, extra)),
    !stdout?.trim() && !figs?.length && !extra && h('p.muted', {}, '화면에 나오는 출력이 없습니다.')];
  const run = r => part((r.stdout || '') + (r.error ? '\n' + r.error : ''), r.figs, r.summary);
  const cards = [];
  if (L.run) cards.push(h('article.card', {}, h('h3', {}, '원본 코드'), h('p.muted.mono', {}, L.file), run(L.run)));
  else if (L.notebook) cards.push(h('article.card', {}, h('h3', {}, '원본 코드'), h('p.muted', {}, `notebooks/${L.notebook.notebook}에 저장된 출력`), part(L.notebook.stdout, L.notebook.figs)));
  for (const x of L.experiments) if (x.run) cards.push(h('article.card', {}, h('h3', {}, x.title),
    h('div.diff', {}, x.edits.map(e => [h('code.del', {}, '− ' + e.from.trim()), h('code.add', {}, '+ ' + e.to.trim())])),
    h('p.watch', { html: '<b>볼 것</b> ' + inline(x.watch) }), h('details.hold', {}, h('summary', {}, '결과를 먼저 짐작해 보고 열기'), run(x.run))));
  $('#v-rec').replaceChildren(h('p.lead', {}, '코드를 실제로 실행한 기록'), h('p.muted', {}, cards.length ? 'PC에서 미리 실행해 저장한 결과입니다. 이 휴대폰에서 코드를 실행하지는 않습니다.' : '이 레슨에는 저장된 실행 기록이 없습니다.'), ...cards);
}

/* ───────── ④ 연습 ───────── */
const balanced = s => { let d = 0; for (const c of s) { if (c === '(') d++; if (c === ')' && --d < 0) return false; } return d === 0; };
const norm = s => { let t = s.replace(/\s+/g, '').replace(/["“”‘’]/g, "'").replace(/[−–]/g, '-'); while (/^\(.*\)$/.test(t) && balanced(t.slice(1, -1))) t = t.slice(1, -1); return t; };   // 휴대폰 자판의 굽은 따옴표도 받아 준다

function settle(key, ok, first) {                               // 정답·오답 기록 + 복습 예약
  const [id, k] = key.split('#');
  if (ok) lessonP(id).solved[k] = 1;
  if (first) ok ? reviewHit(key) : reviewMiss(key);
  save(); emit('review');
}
function checkPractice() {
  const s = lessonP(L.id).solved;
  if ([...L.blanks.map((_, i) => 'b' + i), ...L.quiz.map((_, i) => 'q' + i), ...L.bugs.map((_, i) => 'g' + i)].every(k => s[k])) markDone('practice');
}
const solvedTag = (l, k) => lessonP(l.id).solved[k] && h('span.tag.sage', {}, '푼 문제');

/* 휴대폰 자판으로 코드를 치기 어려우므로 조각을 눌러 답을 만들 수도 있다 */
const tokens = s => s.match(/[A-Za-z_]\w*|\d+(?:\.\d+)?|\*\*|\/\/|[=!<>]=|\S/g) || [];
function pieces(l, b) {
  const mine = tokens(b.answers[0]), have = new Set([...mine, ...tokens(b.pre + b.post)]);
  const extra = [...new Set(l.source.split('\n').slice(Math.max(0, b.line - 12), b.line + 8).flatMap(x => tokens(x.split('#')[0])))].filter(t => /^[A-Za-z_]\w+$/.test(t) && !have.has(t)).slice(0, 3);
  return [...new Set([...mine, ...extra])].sort((x, y) => (/\w/.test(y[0]) - /\w/.test(x[0])) || x.localeCompare(y));   // 순서가 정답의 힌트가 되지 않게 정렬한다
}
export function blankCard(l, i, after) {
  const b = l.blanks[i], key = `${l.id}#b${i}`, eqn = l.equations.find(e => e.id === b.eq);
  let first = true, hint = 0, over = false;
  const inp = h('input.fill', { type: 'text', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', enterkeyhint: 'done', placeholder: '빈칸에 들어갈 코드', 'aria-label': '빈칸에 들어갈 코드' });
  const fb = h('div.fb', { 'aria-live': 'polite' }), hints = h('ol.hints');
  const hintBtn = h('button.btn.small', { type: 'button', onclick: () => { hints.append(h('li', { html: inline(b.hints[hint++]) })); hintBtn.disabled = hint >= b.hints.length; } }, '힌트');
  const put = t => {
    const a = inp.selectionStart ?? inp.value.length, z = inp.selectionEnd ?? a, gap = /\w$/.test(inp.value.slice(0, a)) && /^\w/.test(t) ? ' ' : '';
    inp.setRangeText(gap + t, a, z, 'end');
  };
  const bank = h('div.bank', { hidden: true }, pieces(l, b).map(t => h('button.piece', { type: 'button', onclick: () => put(t) }, t)),
    h('button.piece.ctl', { type: 'button', 'aria-label': '한 조각 지우기', onclick: () => { const s = inp.value; inp.value = s.replace(/(\w+|\*\*|\/\/|[=!<>]=|\S)\s*$/, '').trimEnd(); inp.setSelectionRange(inp.value.length, inp.value.length); } }, '⌫'));
  const bankBtn = h('button.btn.small', { type: 'button', onclick: () => { bank.hidden = !bank.hidden; bankBtn.textContent = bank.hidden ? '조각으로 쓰기' : '조각 닫기'; } }, '조각으로 쓰기');
  const finish = (ok, ...msg) => {
    settle(key, ok, first); first = false; over = true;
    inp.disabled = true; bank.hidden = true; inp.blur();
    if (ok) card.classList.add('solved');
    fb.replaceChildren(h(ok ? 'p.good' : 'p.bad', {}, ...msg)); after?.(ok);
  };
  const answer = () => h('code', {}, b.answers[0]);
  const check = e => {
    e.preventDefault();
    if (!inp.value.trim() || over) return;
    if (b.answers.some(a => norm(a) === norm(inp.value))) { finish(true, h('b', {}, '맞아요. '), '원래 코드는 ', answer(), '입니다.'); return; }
    fb.replaceChildren(h('div.bad', {}, h('p', {}, h('b', {}, '정해진 답과 다릅니다. '), '고쳐서 다시 확인하거나, 정답과 비교해 보세요.'),
      h('div.row', {}, h('button.btn.small', { type: 'button', onclick: () => {
        fb.replaceChildren(h('div.bad', {}, h('p', {}, '원래 코드: ', answer()), h('p', {}, '내 답도 같은 뜻인가요?'), h('div.row', {},
          h('button.btn.small', { type: 'button', onclick: () => finish(true, h('b', {}, '표현만 달랐네요. '), '원래 코드는 ', answer(), '입니다.') }, '같은 뜻이에요'),
          h('button.btn.small', { type: 'button', onclick: () => finish(false, '내일 복습에 다시 나옵니다. 원래 코드는 ', answer(), '입니다.') }, '달라요'))));
      } }, '정답과 비교'))));
  };
  const card = h('form.card.blank', { onsubmit: check }, solvedTag(l, 'b' + i),
    eqn && h('div.eqmini', { html: tex(eqn.tex, true) }),
    h('div.codeline', {}, h('span.no', {}, 'L' + b.line), h('code', {}, b.pre.trimStart(), h('mark.gap', {}, '빈칸'), b.post)), inp, bank,
    h('div.row', {}, h('button.btn.primary.small', { type: 'submit' }, '확인'), bankBtn, b.hints.length > 0 && hintBtn), hints, fb);
  return card;
}
export const quizItem = (l, i, after) => h('article.card', {}, solvedTag(l, 'q' + i), quizCard(l.quiz[i], (ok, first) => { settle(`${l.id}#q${i}`, ok, first); after?.(ok); }));

let bug = null;
export function exitBug() { if (!bug) return false; bug = null; hideBug(); layout(); return true; }
on('bug-pick', n => bug?.(n));
export function startBug(i) {
  const b = L.bugs[i], key = `${L.id}#g${i}`, lines = L.source.replace(/\n+$/, '').split('\n'), fb = h('div.fb', { 'aria-live': 'polite' }, h('p', {}, '아래 코드에서 잘못된 줄을 찾아 누르세요.'));
  let first = true, tries = 0;
  const back = h('button.btn.small', { onclick: () => { exitBug(); drawPractice(true); } }, '연습으로 돌아가기');
  const solve = () => {
    bug = () => {};
    mark([{ a: b.line, b: b.line, tok: '' }]);
    fb.replaceChildren(h('div.good', {}, h('b', {}, `L${b.line}입니다. `), h('span', { html: inline(b.why) })), h('div.diff', {}, h('code.del', {}, '− ' + b.bad.trim()), h('code.add', {}, '+ ' + lines[b.line - 1].trim())), h('div.row', {}, back));
  };
  bug = n => {
    if (n === b.line) { settle(key, true, first); solve(); checkPractice(); return; }
    tries++;
    if (first) { settle(key, false, true); first = false; }
    const span = tries === 1 ? 24 : tries === 2 ? 10 : 4, lo = Math.max(1, Math.min(lines.length - span, b.line - ((b.line * 7) % (span + 1)))), hi = Math.min(lines.length, lo + span);
    fb.replaceChildren(h('p.bad', {}, `L${n}은 괜찮습니다. 버그는 L${lo}~L${hi} 사이에 있습니다.`), h('div.row', {}, h('button.btn.small', { onclick: solve }, '정답 보기')));
  };
  showBug([...lines.slice(0, b.line - 1), lines[b.line - 1].match(/^\s*/)[0] + b.bad.trim(), ...lines.slice(b.line)].join('\n'));
  $('#v-bug').replaceChildren(h('p', {}, h('b', {}, '증상: '), h('span', { html: inline(b.symptom) })), fb);
  layout();
  $('#code').scrollTo(0, 0);                                     // 버그가 있는 자리를 미리 보여 주지 않는다
}
let practiceFor = null;
function drawPractice(force) {
  if (practiceFor === L.id && !force) return;
  practiceFor = L.id;
  queueMicrotask(() => fitTex($('#v-practice')));
  const after = () => checkPractice(), sec = (t, d, items) => (items.length ? [h('h2.sec', {}, t), h('p.muted', {}, d), ...items] : []);
  $('#v-practice').replaceChildren(
    ...sec('수식을 코드로', '빈칸에 들어갈 파이썬 코드를 쓰세요.', L.blanks.map((_, i) => blankCard(L, i, after))),
    ...sec('버그 찾기', '한 줄을 잘못 고친 코드입니다. 증상을 읽고 원인이 되는 줄을 찾으세요.', L.bugs.map((b, i) => h('article.card', {}, solvedTag(L, 'g' + i), h('p', {}, h('b', {}, '증상: '), h('span', { html: inline(b.symptom) })), h('div.row', {}, h('button.btn.primary.small', { onclick: () => startBug(i) }, '버그 찾기 시작'))))),
    ...sec('개념 확인', '틀린 문제는 내일부터 간격을 두고 복습에 다시 나옵니다.', L.quiz.map((_, i) => quizItem(L, i, after))),
    h('div.nextrow', {}, h('button.btn.primary', { onclick: () => emit('next-lesson') }, '다음 레슨 ›')));
}

export function openLesson(l, step) {
  exitBug();
  L = l; picked = null; flowFor = ''; lit = null; practiceFor = null; seg = 'flow';
  for (const v of $$('#main .view')) v.scrollTop = 0;
  drawEq(); drawRec();
  $('#v-flow').replaceChildren();
  setTab(step);
}
export function slideSeen(n) {
  const p = lessonP(L.id);
  if (!L.slides.includes(n) || p.slides.includes(n)) return;
  p.slides.push(n); save();
  if (p.slides.length >= L.slides.length * 0.7) markDone('slides');
}
