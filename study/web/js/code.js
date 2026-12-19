// 가운데: 소스 코드, 줄 선택, 편집, 버그 찾기 화면, 실행 재생
import { $, $$, h, emit, on, lessonP, save, toast, P } from './util.js';
import { tex, grid } from './render.js';

export const C = { lesson: null, code: '', view: 'base', sel: null, anchor: null, step: null, seg: 0, i: -1, timer: 0, bug: null, title: '' };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const smooth = () => (calm.matches ? 'auto' : 'smooth');

/* ───────── 코드 그리기 ───────── */
function highlightLines(code) {
  const html = window.hljs.highlight(code, { language: 'python' }).value;
  const open = [];
  return html.split('\n').map(line => {                       // 여러 줄에 걸친 span 을 줄마다 다시 열고 닫는다
    const start = open.join('');
    for (const m of line.matchAll(/<span[^>]*>|<\/span>/g)) m[0] === '</span>' ? open.pop() : open.push(m[0]);
    return start + line + '</span>'.repeat(open.length);
  });
}
const lineEl = n => $(`#code .ln[data-l="${n}"]`);
export const edited = () => C.code.trimEnd() !== C.lesson.source.trimEnd();

export function draw() {
  const box = $('#code');
  if (C.view === 'edit') {
    const ta = h('textarea.editor', { spellcheck: 'false', 'aria-label': '코드 편집' });
    ta.value = C.code;
    const changed = () => { C.code = ta.value; C.title = ''; emit('code'); head(); };
    ta.addEventListener('input', changed);
    ta.addEventListener('keydown', e => {
      if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); ta.setRangeText('    ', ta.selectionStart, ta.selectionEnd, 'end'); changed(); }
      if (e.key === 'Escape') { C.view = 'base'; draw(); }
    });
    box.replaceChildren(ta); paintSel(); head();
    return;
  }
  const code = (C.view === 'bug' ? C.bug.code : C.code).replace(/\n+$/, ''), raw = code.split('\n');
  const base = new Set(C.lesson.source.split('\n')), diff = C.view === 'base' && edited();
  box.replaceChildren(h('div.lines', {}, highlightLines(code).map((l, i) =>
    h('div.ln' + (diff && !base.has(raw[i]) ? '.chg' : ''), { 'data-l': String(i + 1) },
      h('button.no', { type: 'button', tabindex: '-1', 'aria-label': `${i + 1}번 줄 선택` }, String(i + 1)),
      h('code', { html: l || ' ' })))));
  paintSel(); head();
}

function head() {
  const l = C.lesson, el = $('#codehead');
  const kids = C.view === 'bug'
    ? [h('strong', {}, l.file), h('span.tag.rose', {}, '버그가 숨은 코드'), h('span.sp'), h('button.btn.small', { onclick: () => emit('bug-exit') }, '원래 코드로')]
    : [h('strong', {}, l.file), edited() && h('span.tag.honey', {}, C.title || '고친 코드'), h('span.sp'),
      edited() && h('button.btn.small', { onclick: () => setCode(l.source) }, '원본으로'),
      h('button.btn.small', { onclick: () => { C.view = C.view === 'edit' ? 'base' : 'edit'; if (C.view === 'edit') stopReplay(); draw(); if (C.view === 'edit') $('#code textarea').focus(); } }, C.view === 'edit' ? '편집 마치기' : '고쳐 보기')];
  el.replaceChildren(...kids.filter(Boolean));
}

export function setCode(code, title = '') {
  C.code = code; C.title = title; C.view = 'base'; C.sel = null;
  if (code !== C.lesson.source) stopReplay();
  draw(); emit('code');
}
export function showBug(code, line) { stopReplay(); C.view = 'bug'; C.bug = { code, line }; C.sel = null; draw(); $('#code').scrollTop = 0; $('#replay').hidden = true; }
export function hideBug() { if (C.view !== 'bug') return; C.view = 'base'; C.bug = null; draw(); $('#replay').hidden = false; }

/* ───────── 표시(하이라이트) ───────── */
export function clearMarks() {
  $$('#code .ln.mark').forEach(x => x.classList.remove('mark'));
  $$('#code mark.tok').forEach(m => { const p = m.parentNode; m.replaceWith(...m.childNodes); p.normalize(); });
}
/* refs: [{a,b,tok}] — 줄을 칠하고, tok 이 있으면 그 글자만 더 진하게 */
export function mark(refs, { scroll = true } = {}) {
  if (C.view === 'edit') { C.view = 'base'; draw(); }
  clearMarks();
  for (const r of refs) {
    for (let n = r.a; n <= r.b; n++) lineEl(n)?.classList.add('mark');
    if (r.tok) markToken(r.a, r.b, r.tok);
  }
  if (scroll && refs.length) reveal(refs[0].a, refs[0].b);
}
function markToken(a, b, tok) {
  for (let n = a; n <= b; n++) {
    const code = lineEl(n)?.querySelector('code'); if (!code) continue;
    const at = code.textContent.indexOf(tok);
    if (at < 0) continue;
    const w = document.createTreeWalker(code, NodeFilter.SHOW_TEXT), hits = [];
    let pos = 0;
    while (w.nextNode()) {
      const t = w.currentNode, x = Math.max(0, at - pos), y = Math.min(t.length, at + tok.length - pos);
      if (x < y) hits.push([t, x, y]);
      pos += t.length;
    }
    for (const [t, x, y] of hits) { const r = document.createRange(); r.setStart(t, x); r.setEnd(t, y); r.surroundContents(h('mark.tok')); }
    return;
  }
}
export function reveal(a, b = a) {
  const box = $('#code'), e = lineEl(a), z = lineEl(b) || e;
  if (!e) return;
  const top = e.offsetTop, bot = z.offsetTop + z.offsetHeight;
  if (top < box.scrollTop + 24 || bot > box.scrollTop + box.clientHeight - 24) box.scrollTo({ top: Math.max(0, top - box.clientHeight / 3), behavior: smooth() });
}

/* ───────── 줄 선택 → 질문 ───────── */
function paintSel() {
  $$('#code .ln.sel').forEach(x => x.classList.remove('sel'));
  const bar = $('#selbar');
  if (!C.sel || C.view !== 'base') { bar.hidden = true; emit('sel'); return; }
  const [a, b] = C.sel, name = a === b ? `L${a}` : `L${a}-${b}`;
  for (let n = a; n <= b; n++) lineEl(n)?.classList.add('sel');
  const q = (label, text) => h('button.btn.small', { onclick: () => emit('ask', { text }) }, label);
  bar.hidden = false;
  bar.replaceChildren(h('b', {}, name),
    q('설명', `${name}에서 하는 일을 한 줄씩 설명해 줘.`),
    q('수식과 연결', `${name}은 어떤 수식에 해당해? 항마다 짝지어 줘.`),
    q('플로차트', `${name}의 흐름을 플로차트로 그려 줘.`),
    q('이게 없다면?', `${name}이 없거나 잘못되면 학습에 어떤 일이 생겨?`),
    h('button.icon', { 'aria-label': '선택 해제', onclick: clearSel }, '✕'));
  emit('sel');
}
export function clearSel() { C.sel = null; paintSel(); }

$('#code').addEventListener('click', e => {
  const ln = e.target.closest('.ln');
  if (!ln) return;
  const n = +ln.dataset.l;
  if (C.view === 'bug') { emit('bug-pick', n); return; }
  if (String(getSelection()).trim()) return;
  if (e.target.closest('.no')) {
    if (e.shiftKey && C.anchor) C.sel = [Math.min(C.anchor, n), Math.max(C.anchor, n)];
    else if (C.sel && C.sel[0] === n && C.sel[1] === n) C.sel = null;
    else { C.sel = [n, n]; C.anchor = n; }
    paintSel();
  } else if (!edited()) emit('focus-line', n);
});
$('#code').addEventListener('mouseup', () => {                 // 드래그로 고른 여러 줄도 선택으로 바꾼다
  const s = getSelection();
  if (C.view !== 'base' || s.isCollapsed || !s.rangeCount) return;
  const up = x => (x.nodeType === 1 ? x : x.parentElement)?.closest('.ln');
  const a = up(s.anchorNode), b = up(s.focusNode);
  if (!a || !b || a === b) return;
  C.sel = [+a.dataset.l, +b.dataset.l].sort((p, q) => p - q);
  C.anchor = C.sel[0];
  paintSel();
});

/* ───────── 실행 재생 ───────── */
const segs = () => C.lesson.trace?.segments || [];
const steps = () => segs()[C.seg].steps;

function halt() { clearInterval(C.timer); C.timer = 0; }
function go(i) {
  const st = steps();
  if (edited() || C.view !== 'base') { C.code = C.lesson.source; C.title = ''; C.view = 'base'; C.sel = null; draw(); emit('code'); }
  C.i = Math.max(-1, Math.min(st.length - 1, i));
  C.step = st[C.i] || null;
  clearMarks(); unstep();
  if (C.step) {
    const p = lessonP(C.lesson.id);
    p.stepped = (p.stepped || 0) + 1;
    if (p.stepped >= 10 && !p.done.flow) { p.done.flow = 1; emit('progress'); }
    save();
    lineEl(C.step.l)?.classList.add('now'); reveal(C.step.l);
  }
  drawReplay(); emit('step', C.step);
}
const unstep = () => $$('#code .ln.now').forEach(x => x.classList.remove('now'));
export function stopReplay() { if (C.i < 0 && !C.timer) return; halt(); C.i = -1; C.step = null; unstep(); drawReplay(); emit('step', null); }
function nextMath() {
  for (let s = C.seg; s < segs().length; s++) {                // 이 구간에 없으면 다음 구간에서 찾는다
    const k = segs()[s].steps.findIndex((x, i) => x.t && (s > C.seg || i > C.i));
    if (k >= 0) { halt(); C.seg = s; go(k); return; }
  }
  toast('마지막 수식까지 모두 보았습니다.');
}
function auto() {
  if (C.timer) { halt(); drawReplay(); return; }
  C.timer = setInterval(() => { if (C.i >= steps().length - 1) { halt(); drawReplay(); } else go(C.i + 1); }, 1000);
  go(C.i >= steps().length - 1 ? 0 : C.i + 1);
}
function lastGrid() { const st = steps(); for (let k = C.i; k >= 0; k--) if (st[k].g) return st[k].g; return null; }
const noteOf = s => (s.call ? `${s.call}() 안으로 들어갑니다.` : s.back ? '함수에서 돌아왔습니다.' : s.r !== undefined ? `반환값 ${s.r}` : '');

function drawReplay() {
  const el = $('#replay');
  el.hidden = C.view === 'bug';
  if (!segs().length) { el.replaceChildren(h('p.muted.pad', {}, '이 레슨에는 실행 재생 기록이 없습니다. 플로차트와 실행 예측을 이용해 주세요.')); return; }
  const n = steps().length, st = C.step, open = !P.replayMin;
  const focusId = document.activeElement?.dataset?.r;
  const b = (id, label, fn, dis, cls = '') => h('button.btn.small' + cls, { 'data-r': id, disabled: dis, onclick: fn }, label);
  const kids = [h('div.rbar', {},
    b('next', st ? '다음 ▸' : '한 걸음씩 실행 ▸', () => { halt(); go(C.i + 1); }, C.i >= n - 1, '.primary'),
    b('prev', '◂ 이전', () => { halt(); go(C.i - 1); }, C.i < 0),
    b('math', '다음 수식', nextMath, !segs().some(s => s.steps.some(x => x.t))),
    b('auto', C.timer ? '멈춤' : '자동', auto),
    h('input', { type: 'range', 'data-r': 'range', min: '0', max: String(n), value: String(C.i + 1), 'aria-label': '실행 위치', oninput: e => { halt(); go(+e.target.value - 1); } }),
    h('span.cnt', {}, `${C.i + 1}/${n}`),
    h('button.icon', { 'data-r': 'min', 'aria-label': open ? '재생 패널 접기' : '재생 패널 펴기', onclick: () => { P.replayMin = open; save(); drawReplay(); } }, open ? '▾' : '▴'))];
  if (open && segs().length > 1) kids.push(h('div.rsegs', {}, segs().map((x, i) => h('button.chip' + (i === C.seg ? '.on' : ''), { onclick: () => { halt(); C.seg = i; C.i = -1; go(0); } }, x.label))));
  if (open && !st) kids.push(h('p.muted.pad', {}, '원본 코드를 실제로 실행한 기록을 한 줄씩 재생합니다. 변수 값과 수식에 들어간 숫자를 볼 수 있습니다.'));
  if (open && st) {
    const g = lastGrid(), vars = Object.entries(st.v || {}), note = noteOf(st);
    kids.push(h('div.rbody', {},
      h('div.rinfo', {},
        st.t && h('div.live', { html: tex(st.t.replace(/((?:[-+]|\\times)\s*)\((\d+(?:\.\d+)?)\)/g, '$1$2'), true) }),
        note && h('p.rnote', {}, note),
        vars.length > 0 && h('table.vars', {}, vars.map(([k, v]) => h('tr' + (st.c?.includes(k) ? '.chg' : ''), {}, h('th', {}, k), h('td', {}, v)))),
        !vars.length && !st.t && !note && h('p.muted', {}, '이 줄에서 보여 줄 변수가 없습니다.')),
      g && h('div.rgrid', {}, grid(g, 232), g.s && h('div.key', {}, h('i.ks'), ' 지금 상태', g.n && [h('i.kn'), ' 다음 상태']))));
  }
  el.replaceChildren(...kids);
  if (focusId) el.querySelector(`[data-r="${focusId}"]`)?.focus();
}
export function stepContext() {
  if (!C.step) return null;
  const s = C.step, vars = Object.entries(s.v || {}).map(([k, v]) => `${k}=${v}`).join(', ');
  return `구간 "${segs()[C.seg].label}"의 ${C.i + 1}번째 걸음, L${s.l} (${s.f}) 실행 직후. 변수: ${vars || '없음'}${s.t ? '\n수식 대입: ' + s.t : ''}`;
}

export function openLesson(l) {
  halt();
  Object.assign(C, { lesson: l, code: l.source, view: 'base', sel: null, anchor: null, bug: null, title: '', seg: 0, i: -1, step: null });
  $('#caution').hidden = !l.caution;
  $('#caution').replaceChildren(h('details', {}, h('summary', {}, '이 코드를 읽을 때 주의할 점'), h('p', {}, l.caution || '')));
  draw(); drawReplay();
  $('#code').scrollTop = 0;
}
on('lines', ({ a, b }) => {
  if (C.view === 'bug') emit('bug-exit');
  stopReplay();
  mark([{ a, b, tok: '' }]);
  emit('show-pane', 'code');
});
