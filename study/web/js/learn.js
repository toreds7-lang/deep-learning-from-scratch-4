// 왼쪽: 학습 단계(슬라이드 · 수식 · 플로차트 · 예측 · 연습 · 설명하기)
import { $, $$, h, emit, on, P, STEPS, lessonP, save, toast, hash, reviewMiss, reviewHit } from './util.js';
import { tex, mermaidInto, markdown, quizCard, lineRef, inline } from './render.js';
import { C, mark, setCode, edited, showBug, hideBug, reveal, stopReplay, smooth } from './code.js';
import { stream } from './chat.js';

let L = null, tab = 'slides', slide = 1, deckTimer = 0;
export const slideInfo = () => (L && tab === 'slides' ? { deck: L.deck, slide } : {});

export function markDone(step) { const p = lessonP(L.id); if (!p.done[step]) { p.done[step] = 1; save(); emit('progress'); } }

function drawPath() {
  const done = lessonP(L.id).done;
  $('#path').replaceChildren(...STEPS.map(([k, name], i) => h('button' + (done[k] ? '.done' : ''), { role: 'tab', 'aria-selected': String(k === tab), onclick: () => setTab(k) }, h('i', {}, done[k] ? '✓' : String(i + 1)), name)));
}
export function setTab(k) {
  if (tab === 'practice' && k !== 'practice') exitBug();
  tab = k;
  if (k !== 'slides') document.body.classList.remove('wide');
  $$('#stage .view').forEach(v => { v.hidden = v.dataset.view !== k; });
  drawPath();
  if (k === 'slides') $('#deck').contentWindow?.dispatchEvent(new Event('resize'));
  if (k === 'eq') fitEq();
  if (k === 'flow') drawFlow();
  if (k === 'practice') drawPractice();
  emit('tab', k);
}
on('progress', () => L && drawPath());

/* ───────── ① 슬라이드 ───────── */
const deckGo = n => { $('#deck').contentWindow.location.hash = '#' + n; };
function openDeck() {
  const f = $('#deck');
  slide = L.slides[0];
  if (f.dataset.deck === L.deck) deckGo(slide);
  else { f.dataset.deck = L.deck; f.src = `/slides/${L.deck}#${slide}`; }
  f.onload = drawDeckbar;
  clearInterval(deckTimer);
  deckTimer = setInterval(watchDeck, 400);
  drawDeckbar();
}
function watchDeck() {                                          // 덱은 replaceState 로 이동해서 hashchange 가 오지 않는다
  let loc;
  try { loc = $('#deck').contentWindow.location; } catch { return; }
  const n = parseInt(loc.hash.slice(1), 10), deck = loc.pathname.split('/').pop(), p = lessonP(L.id);
  if (deck !== L.deck || !n || tab !== 'slides') return;
  if (n === slide && (p.slides.includes(n) || !L.slides.includes(n))) return;
  slide = n;
  if (L.slides.includes(n) && !p.slides.includes(n)) {
    p.slides.push(n); save();
    if (p.slides.length >= L.slides.length * 0.7) markDone('slides');
  }
  drawDeckbar(); emit('ctx');
}
function noteText(n) {                                          // 슬라이드에 들어 있는 발표자 노트
  try { return $('#deck').contentDocument.querySelectorAll('section.slide')[n - 1]?.querySelector('aside.notes')?.textContent.trim() || ''; } catch { return ''; }
}
function drawDeckbar() {
  const note = noteText(slide), q = (label, text) => h('button.btn.small', { onclick: () => emit('ask', { text }) }, label);
  $('#notebox').replaceChildren(...[h('h4', {}, note ? '강의 노트' : '이 레슨의 핵심'), h('p', { html: inline(note || L.goal) }), h('div.row', {}, h('span.muted', {}, '이 슬라이드를'),
    q('쉽게 풀어서', '이 슬라이드 내용을 처음 배우는 사람에게 말하듯 쉽게 풀어서 설명해 줘.'), q('숫자 예로', '이 슬라이드 내용을 아주 작은 숫자 예로 직접 계산해서 보여 줘.'), q('코드에서 찾기', '이 슬라이드의 내용이 이 레슨 코드의 어느 줄에 해당하는지 짝지어 줘.'))].filter(Boolean));
  const seen = lessonP(L.id).slides, i = L.slides.indexOf(slide), last = i === L.slides.length - 1;
  const wide = document.body.classList.contains('wide');
  $('#deckbar').replaceChildren(
    h('button.btn.small', { onclick: () => { document.body.classList.toggle('wide'); drawDeckbar(); } }, wide ? '코드도 보기' : '크게 보기'),
    h('button.btn.small', { disabled: i === 0, onclick: () => deckGo(i > 0 ? L.slides[i - 1] : L.slides[0]) }, '‹ 이전'),
    h('div.dots', {}, L.slides.map(n => h('button' + (n === slide ? '.on' : seen.includes(n) ? '.seen' : ''), { 'aria-label': `${n}번 슬라이드`, title: `${n}번 슬라이드`, onclick: () => deckGo(n) }))),
    last ? h('button.btn.small.primary', { onclick: () => { markDone('slides'); setTab('eq'); } }, '수식으로 ›')
      : h('button.btn.small', { onclick: () => deckGo(i >= 0 ? L.slides[i + 1] : L.slides[0]) }, i >= 0 ? '다음 ›' : '이 레슨 슬라이드로'));
}

/* ───────── ② 수식 ↔ 코드 ───────── */
let picked = null;
const lineNames = refs => [...new Set(refs.map(r => (r.a === r.b ? `L${r.a}` : `L${r.a}–${r.b}`)))].join(' ');
function drawEq() {
  picked = null;
  $('#v-eq').replaceChildren(h('p.lead', { html: inline(L.goal) }), h('p.muted', {}, '수식의 기호를 누르면 그 값을 계산하는 코드가 표시됩니다. 반대로 코드 줄을 눌러도 됩니다.'),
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
function fitEq() {                                               // 패널보다 넓은 수식은 글자를 줄여 한눈에 보이게 한다
  for (const b of $$('#v-eq .eqbody')) {
    b.style.fontSize = '';
    if (b.clientWidth && b.scrollWidth > b.clientWidth) b.style.fontSize = Math.max(0.72, 1.06 * b.clientWidth / b.scrollWidth - 0.01) + 'em';
  }
}
new ResizeObserver(fitEq).observe($('#v-eq'));
const unlightEq = () => $$('#v-eq .on').forEach(x => x.classList.remove('on'));
function pick(e, id, card) {
  const key = e.id + '.' + id, again = picked === key;
  unlightEq(); exitBug(); stopReplay();
  if (again) { picked = null; mark([]); return; }
  picked = key;
  card.querySelectorAll(`[data-term="${id}"]`).forEach(x => x.classList.add('on'));
  if (edited()) { setCode(L.source); toast('원본 코드로 되돌려 연결을 표시했습니다.'); }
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
    els.forEach(x => x.classList.add('on')); first ||= els[0];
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
  if ((tab === 'eq' && !hit.eq) || (tab === 'flow' && !hit.node)) toast(`L${n}에 연결된 ${tab === 'eq' ? '수식 항' : '상자'}이 없습니다. 줄 번호를 누르면 튜터에게 물어볼 수 있습니다.`);
});
on('step', st => { if (st) lightLine(st.l, false); else { unlightEq(); lightNode(null); } });

/* ───────── ③ 플로차트 ───────── */
let flowFor = '', lit = null;
async function drawFlow() {
  if (flowFor === L.id) { lightNode(lit); return; }
  flowFor = L.id;
  const box = $('#v-flow'), id = L.id;
  if (!L.flow) { box.replaceChildren(h('p.muted.pad', {}, '이 레슨에는 플로차트가 없습니다.')); return; }
  box.replaceChildren(h('p.muted.pad', {}, '플로차트를 그리는 중…'));
  const tmp = h('div.flowin');
  await mermaidInto(tmp, L.flow.mermaid);
  if (L.id !== id) return;                                      // 그리는 사이 다른 레슨으로 옮겼다
  box.replaceChildren(tmp); box.scrollTop = 0;
  const svg = $('svg', tmp);
  if (svg) {                                                    // 원래 크기를 넘지 않으면서 패널 너비에 맞춘다
    const vb = svg.viewBox.baseVal;
    svg.style.maxWidth = vb.width + 'px'; svg.style.width = '100%'; svg.removeAttribute('height');
  }
  for (const g of $$('g.node', tmp)) {
    const nid = /flowchart-n_(.+)-\d+$/.exec(g.id)?.[1];
    if (!nid) continue;
    g.dataset.n = nid;
    if (!L.flow.nodes[nid]?.length) continue;
    g.classList.add('link'); g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button');
    const act = () => { exitBug(); stopReplay(); if (edited()) setCode(L.source); lightNode(nid); mark(L.flow.nodes[nid]); const p = lessonP(L.id); (p.nodes ||= []).includes(nid) || p.nodes.push(nid); if (p.nodes.length >= 3) markDone('flow'); save(); };
    g.addEventListener('click', act);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
  }
  lightNode(C.step ? nodeFor(C.step.l) : lit);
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
  if (tab !== 'flow') return;
  const box = $('#v-flow'), a = g.getBoundingClientRect(), b = box.getBoundingClientRect();
  if (a.top < b.top + 30 || a.bottom > b.bottom - 30) box.scrollTo({ top: box.scrollTop + a.top - b.top - b.height / 2 + a.height / 2, behavior: smooth() });
}

/* ───────── ④ 실행 예측 ───────── */
let predJob = null;
function realRecord() {                                         // 지금 코드와 정확히 같은 코드의 실제 기록만 보여 준다
  if (!edited()) return L.run || L.notebook ? { run: L.run, nb: L.notebook } : null;
  const x = L.experiments.find(e => e.code.trimEnd() === C.code.trimEnd());
  return x?.run ? { run: x.run, title: x.title } : null;
}
function recordView(mine, predicted) {
  const r = realRecord();
  if (!r) return h('p.muted', {}, '이 코드는 실제로 실행한 기록이 없습니다. AI 예측은 틀릴 수 있으니 확인이 꼭 필요하면 Python 환경에서 직접 실행해 보세요.');
  const part = (title, stdout, figs, extra) => h('section.real', {}, h('h4', {}, title),
    stdout?.trim() && h('pre.md', {}, stdout.trimEnd()),
    figs?.length > 0 && h('div.figs', {}, figs.map(n => h('img', { src: '/img/' + n, alt: '실제 실행에서 그려진 그림', loading: 'lazy' }))),
    extra && h('details', {}, h('summary', {}, '실행이 끝난 뒤 변수 값'), h('pre.md', {}, typeof extra === 'string' ? extra : Object.entries(extra).map(([k, v]) => `${k} = ${v}`).join('\n'))),
    !stdout?.trim() && !figs?.length && !extra && h('p.muted', {}, '화면에 나오는 출력이 없습니다.'));
  return h('div.realbox', {}, h('p.badge.real', {}, '실제 실행 기록'),
    r.run && part(`${L.file}${r.title ? ' · ' + r.title : ''}`, (r.run.stdout || '') + (r.run.error ? '\n' + r.run.error : ''), r.run.figs, r.run.summary),
    r.nb && part(`notebooks/${r.nb.notebook}에 저장된 출력`, r.nb.stdout, r.nb.figs),
    r.run && r.nb && h('p.muted', {}, '두 기록은 난수가 달라서 값이 조금씩 다를 수 있습니다.'),
    predicted && h('button.btn.askwhy', { onclick: () => emit('ask', { text: `${mine ? '내 예상과 ' : ''}AI 예측이 실제 기록과 어디에서 왜 달랐는지 설명해 줘.`, extra: `[학생의 예상]\n${mine || '(적지 않음)'}\n\n[AI 예측]\n${predicted.slice(0, 3000)}\n\n[실제 실행 기록${r.title ? ': ' + r.title : ''}]\n${[r.run?.stdout, r.run?.summary, r.run?.error, !r.run && r.nb?.stdout].filter(Boolean).join('\n').slice(0, 3500)}` }) }, '왜 달랐는지 묻기'));
}
function drawPredict() {
  const root = $('#v-predict'), p = lessonP(L.id), l = L;
  const guess = h('textarea', { rows: '3', placeholder: '예: 10번 안에 0.8을 넘고, 그 뒤로는 거의 변하지 않을 것 같다', 'aria-label': '내 예상' });
  guess.value = p.guess || '';
  guess.addEventListener('input', () => { p.guess = guess.value; save(); });
  const state = h('p.pstate'), go = h('button.btn.primary', { onclick: run }), out = h('div.pout', { 'aria-live': 'polite' });
  const exps = L.experiments.map(x => h('button.exp', { onclick: () => {
    setCode(x.code, x.title); out.replaceChildren();
    const a = l.source.split('\n'), at = x.code.split('\n').findIndex((s, k) => s !== a[k]); reveal(at + 1);
  } }, h('b', {}, x.title), h('span', { html: '볼 것: ' + inline(x.watch) })));
  let warned = false;

  const refresh = () => {
    if (L !== l) return;
    exps.forEach((b, i) => b.classList.toggle('on', l.experiments[i].code.trimEnd() === C.code.trimEnd()));
    state.textContent = !edited() ? '원본 코드의 결과를 예측합니다.'
      : realRecord() ? `고친 코드(${C.title || '실험'})의 결과를 예측합니다. 실제 기록과 비교할 수 있습니다.` : '직접 고친 코드의 결과를 예측합니다. 비교할 실제 기록은 없습니다.';
    go.textContent = predJob ? '멈추기' : '실행 예측'; go.classList.toggle('primary', !predJob);
  };
  async function run() {
    if (predJob) { predJob.stop(); return; }
    const mine = guess.value.trim();
    if (!mine && !warned) { warned = true; toast('예상을 한 줄이라도 적으면 훨씬 많이 배웁니다. 그냥 보려면 한 번 더 누르세요.'); guess.focus(); return; }
    const code = C.code, key = l.id + ':' + hash(code.trimEnd() + '\0' + mine), body = h('div.md'), real = h('div');
    const offer = said => real.replaceChildren(h('button.btn', { onclick: () => real.replaceChildren(recordView(mine, said)) }, '실제 기록과 비교하기'));
    out.replaceChildren(h('p.badge', {}, 'AI 예측 · 실제로 실행한 결과가 아닙니다'), body, real);
    if (P.predictions[key]) {
      markdown(body, P.predictions[key]); offer(P.predictions[key]);
      out.append(h('p.muted', {}, '저장된 예측입니다. ', h('button.linkish', { onclick: () => { delete P.predictions[key]; run(); } }, '다시 예측하기')));
      return;
    }
    body.append(h('p.muted.pulse', {}, '코드를 한 줄씩 따라가며 예측하는 중…'));
    predJob = stream({ kind: 'predict', lesson: l.id, code, guess: mine }, t => markdown(body, t, { final: false }));
    refresh();
    const r = await predJob.done;
    predJob = null; refresh();
    if (r.error) { body.replaceChildren(h('p.err', {}, r.error)); if (realRecord()) offer(); return; }
    markdown(body, r.text || '_멈췄습니다._');
    if (!r.stopped) {
      P.predictions[key] = r.text;
      for (const k of Object.keys(P.predictions).slice(0, -60)) delete P.predictions[k];
      lessonP(l.id).done.predict = 1; save(); emit('progress');
    }
    offer(r.text);
  }
  root.replaceChildren(h('p.lead', {}, '먼저 예상하고, AI의 예측과 실제 기록을 차례로 비교합니다.'),
    h('article.card', {}, h('h3', {}, '내 예상'), h('p', { html: inline(l.predict) }), guess),
    h('article.card', {}, h('h3', {}, '조건 바꿔 보기'), exps.length ? h('div.exps', {}, exps) : null, h('p.muted', {}, `${exps.length ? '직접 바꾸고 싶다면' : '값을 바꿔 보고 싶다면'} 코드 위의 ‘고쳐 보기’를 누르세요.`)),
    h('article.card', {}, h('div.row', {}, go, state), out));
  root._refresh = refresh; refresh();
}
on('code', () => $('#v-predict')._refresh?.());

/* ───────── ⑤ 연습 ───────── */
const balanced = s => { let d = 0; for (const c of s) { if (c === '(') d++; if (c === ')' && --d < 0) return false; } return d === 0; };
const norm = s => { let t = s.replace(/\s+/g, '').replace(/"/g, "'"); while (/^\(.*\)$/.test(t) && balanced(t.slice(1, -1))) t = t.slice(1, -1); return t; };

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

export function blankCard(l, i, after) {
  const b = l.blanks[i], key = `${l.id}#b${i}`, eqn = l.equations.find(e => e.id === b.eq);
  let first = true, hint = 0, busy = false;
  const inp = h('input.fill', { type: 'text', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', 'aria-label': '빈칸에 들어갈 코드', size: String(Math.min(46, Math.max(12, b.answers[0].length + 2))) });
  const fb = h('div.fb', { 'aria-live': 'polite' }), hints = h('ol.hints');
  const hintBtn = h('button.btn.small', { type: 'button', onclick: () => { hints.append(h('li', { html: inline(b.hints[hint++]) })); hintBtn.disabled = hint >= b.hints.length; } }, '힌트');
  const finish = (ok, node) => { settle(key, ok, first); first = false; fb.replaceChildren(node); if (ok) { inp.disabled = true; card.classList.add('solved'); } after?.(ok); };
  const check = async e => {
    e.preventDefault();
    const v = inp.value;
    if (!v.trim() || inp.disabled || busy) return;
    if (b.answers.some(a => norm(a) === norm(v))) { finish(true, h('p.good', {}, h('b', {}, '맞아요. '), '원래 코드는 ', h('code', {}, b.answers[0]), '입니다. ', l === L && lineRef(b.line))); return; }
    busy = true; fb.replaceChildren(h('p.muted.pulse', {}, '정해진 답과 표현이 달라 Claude가 같은 뜻인지 확인하는 중…'));
    const r = await stream({ kind: 'grade', lesson: l.id, blank: i, text: v }, () => {}).done;
    busy = false;
    if (r.error) { fb.replaceChildren(h('p.bad', {}, '정해진 답과 글자가 다릅니다. 지금은 Claude가 채점할 수 없어 맞고 틀림을 확정하지 못했습니다. 정답 보기로 비교해 보세요.'), h('p.muted', {}, r.error)); return; }
    const ok = /^[\s*#]*맞음/.test(r.text), d = h('div.md');
    markdown(d, r.text.replace(/^[\s*#]*(맞음|아직)[\s*.:,—-]*/, ''));
    finish(ok, h(ok ? 'div.good' : 'div.bad', {}, h('b', {}, ok ? '맞아요.' : '아직이에요.'), d));
  };
  const show = h('button.btn.small', { type: 'button', onclick: () => { if (inp.disabled) return; inp.value = b.answers[0]; inp.disabled = true; settle(key, false, true); first = false; fb.replaceChildren(h('p.bad', {}, '정답을 넣었습니다. 내일 복습 목록에 다시 나옵니다.')); after?.(false); } }, '정답 보기');
  const card = h('form.card.blank', { onsubmit: check }, solvedTag(l, 'b' + i),
    eqn && h('div.eqmini', { html: tex(eqn.tex, true) }),
    h('div.codeline', {}, h('span.no', {}, 'L' + b.line), h('code', {}, b.pre.trimStart()), inp, h('code', {}, b.post)),
    h('div.row', {}, h('button.btn.primary.small', { type: 'submit' }, '확인'), b.hints.length > 0 && hintBtn, show), hints, fb);
  return card;
}
export function quizItem(l, i, after) {
  return h('article.card', {}, solvedTag(l, 'q' + i), quizCard(l.quiz[i], (ok, first) => { settle(`${l.id}#q${i}`, ok, first); after?.(ok); }));
}

let bug = null;
function exitBug() { bug = null; hideBug(); }
on('bug-exit', exitBug);
on('bug-pick', n => bug?.(n));
function bugCard(i) {
  const b = L.bugs[i], l = L, key = `${L.id}#g${i}`, fb = h('div.fb', { 'aria-live': 'polite' }), lines = L.source.split('\n');
  const indent = lines[b.line - 1].match(/^\s*/)[0], bad = indent + b.bad.trim();
  let first = true, tries = 0;
  const solve = () => {
    card.classList.add('solved'); bug = null;
    fb.replaceChildren(h('div.good', {}, h('b', {}, `L${b.line}입니다. `), h('span', { html: inline(b.why) })),
      h('div.diff', {}, h('code.del', {}, '− ' + b.bad.trim()), h('code.add', {}, '+ ' + lines[b.line - 1].trim())),
      h('button.btn.small', { onclick: () => { exitBug(); mark([{ a: b.line, b: b.line, tok: '' }]); } }, '원래 코드에서 보기'));
  };
  const start = () => {
    tries = 0;
    bug = n => {
      if (n === b.line) { settle(key, true, first); first = false; solve(); checkPractice(); return; }
      tries++;
      if (first) { settle(key, false, true); first = false; }
      const span = tries === 1 ? 24 : tries === 2 ? 10 : 4, lo = Math.max(1, Math.min(lines.length - span, b.line - ((b.line * 7) % (span + 1)))), hi = Math.min(lines.length, lo + span);
      fb.replaceChildren(h('p.bad', {}, `L${n}은 괜찮습니다. 버그는 L${lo}~L${hi} 사이에 있습니다.`), h('button.btn.small', { onclick: solve }, '정답 보기'));
    };
    showBug([...lines.slice(0, b.line - 1), bad, ...lines.slice(b.line)].join('\n'), b.line);
    fb.replaceChildren(h('p', {}, '가운데 코드에서 잘못된 줄을 찾아 누르세요.'));
    emit('show-pane', 'code');
  };
  const card = h('article.card.bug', {}, solvedTag(l, 'g' + i), h('p', {}, h('b', {}, '증상: '), h('span', { html: inline(b.symptom) })), h('div.row', {}, h('button.btn.primary.small', { onclick: start }, '버그 찾기 시작')), fb);
  return card;
}
let practiceFor = null;
function drawPractice(force) {
  if (practiceFor === L.id && !force) return;
  practiceFor = L.id;
  const after = () => checkPractice(), sec = (t, d, items) => (items.length ? [h('h2.sec', {}, t), h('p.muted', {}, d), ...items] : []);
  $('#v-practice').replaceChildren(
    ...sec('수식을 코드로', '빈칸에 들어갈 파이썬 코드를 쓰세요. 표현이 달라도 뜻이 같으면 정답입니다.', L.blanks.map((_, i) => blankCard(L, i, after))),
    ...sec('버그 찾기', '한 줄을 잘못 고친 코드입니다. 증상을 읽고 원인이 되는 줄을 찾으세요.', L.bugs.map((_, i) => bugCard(i))),
    ...sec('개념 확인', '틀린 문제는 내일부터 간격을 두고 복습에 다시 나옵니다.', L.quiz.map((_, i) => quizItem(L, i, after))),
    h('div.nextrow', {}, h('button.btn', { onclick: () => emit('ask', { text: '이 레슨의 확인 문제를 새로 2개 내 줘. 코드를 읽어야 풀 수 있는 것으로.' }) }, 'Claude에게 문제 더 받기'), h('button.btn.primary', { onclick: () => setTab('teach') }, '설명하기로 ›')));
}

/* ───────── ⑥ 설명하기 ───────── */
function drawTeach() {
  const seen = new Set(), terms = L.equations.flatMap(e => Object.values(e.terms)).filter(t => !seen.has(t.tex) && seen.add(t.tex)).slice(0, 7);
  $('#v-teach').replaceChildren(h('p.lead', {}, '남에게 설명할 수 있으면 이해한 것입니다.'),
    h('article.card', {}, h('h3', {}, '후배에게 설명하기'), h('p', {}, 'Claude가 강화 학습을 처음 배우는 후배 ‘새봄’이 되어 듣고, 빠진 부분을 질문합니다. 다 설명했다면 “평가해 줘”라고 말하세요.'),
      h('div.row', {}, h('button.btn.primary', { onclick: () => emit('mode', 'teach') }, '설명 시작하기'))),
    terms.length > 0 && h('article.card', {}, h('h3', {}, '설명에 담아 볼 내용'), h('ul.check', {}, terms.map(t => h('li', {}, h('label', {}, h('input', { type: 'checkbox' }), h('span.sym', { html: tex(t.tex) }), h('span', { html: inline(t.desc) })))))),
    h('div.nextrow', {}, h('button.btn', { onclick: () => emit('next-lesson') }, '다음 레슨 ›')));
}

export function openLesson(l) {
  exitBug(); predJob?.stop(); predJob = null;
  L = l; picked = null; flowFor = ''; lit = null; practiceFor = null;
  $('#v-predict').scrollTop = $('#v-eq').scrollTop = $('#v-practice').scrollTop = 0;
  openDeck(); drawEq(); drawPredict(); drawTeach();
  setTab(tab === 'teach' ? 'slides' : tab);
}
