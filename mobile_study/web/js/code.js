// 소스 코드 보기, 줄 표시, 버그 찾기 화면, 한 걸음씩 실행
import { $, $$, h, emit, on, lessonP, save, toast } from './util.js';
import { tex, grid } from './render.js';

export const C = { lesson: null, bug: null, step: null, seg: 0, i: -1, timer: 0 };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const smooth = () => (calm.matches ? 'auto' : 'smooth');

/* ───────── 코드 그리기 ───────── */
function highlightLines(code) {
  const open = [];
  return window.hljs.highlight(code, { language: 'python' }).value.split('\n').map(line => {   // 여러 줄에 걸친 span 을 줄마다 다시 열고 닫는다
    const start = open.join('');
    for (const m of line.matchAll(/<span[^>]*>|<\/span>/g)) m[0] === '</span>' ? open.pop() : open.push(m[0]);
    return start + line + '</span>'.repeat(open.length);
  });
}
let colored = [];                                              // 원본 코드의 색칠된 줄. 재생 패널에서도 쓴다
const lineEl = n => $(`#code .ln[data-l="${n}"]`);
function draw() {
  const lines = C.bug ? highlightLines(C.bug) : colored;
  $('#code').replaceChildren(h('div.lines', {}, lines.map((l, i) => h('div.ln', { 'data-l': String(i + 1) }, h('span.no', {}, String(i + 1)), h('code', { html: l || ' ' })))));
  $('#code').scrollTo(0, 0);
  $('#codehead').replaceChildren(h('strong', {}, C.lesson.file), C.bug ? h('span.tag.rose', {}, '버그가 숨은 코드') : '');
  $('#caution').hidden = !!C.bug || !C.lesson.caution;
}
export function showBug(code) { stopReplay(); C.bug = code.replace(/\n+$/, ''); draw(); }
export function hideBug() { if (!C.bug) return; C.bug = null; draw(); }

/* ───────── 표시(하이라이트) ───────── */
function clearMarks() {
  $$('#code .ln.mark').forEach(x => x.classList.remove('mark'));
  $$('#code mark.tok').forEach(m => { const p = m.parentNode; m.replaceWith(...m.childNodes); p.normalize(); });
}
/* refs: [{a,b,tok}]: 줄을 칠하고, tok 이 있으면 그 글자만 더 진하게 */
export function mark(refs, { scroll = true } = {}) {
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
  if (!e || !box.clientHeight) return;
  const top = e.offsetTop, bot = z.offsetTop + z.offsetHeight, o = { behavior: smooth() };
  if (top < box.scrollTop + 20 || bot > box.scrollTop + box.clientHeight - 20) o.top = Math.max(0, top - box.clientHeight / 3);
  const tok = e.querySelector('mark.tok');                     // 오른쪽에 가려진 조각은 옆으로도 민다
  if (tok) {
    const r = tok.getBoundingClientRect(), v = box.getBoundingClientRect();
    if (r.right > v.right - 8 || r.left < v.left + 40) o.left = Math.max(0, box.scrollLeft + r.left - v.left - 70);
  } else if (box.scrollLeft) o.left = 0;
  if ('top' in o || 'left' in o) box.scrollTo(o);
}
$('#code').addEventListener('click', e => {
  const ln = e.target.closest('.ln');
  if (ln) emit(C.bug ? 'bug-pick' : 'focus-line', +ln.dataset.l);
});

/* ───────── 실행 재생 ───────── */
const segs = () => C.lesson.trace?.segments || [];
const steps = () => segs()[C.seg].steps;
function halt() { clearInterval(C.timer); C.timer = 0; }
function go(i) {
  const st = steps();
  C.i = Math.max(-1, Math.min(st.length - 1, i));
  C.step = st[C.i] || null;
  clearMarks(); unstep();
  if (C.step) {
    const p = lessonP(C.lesson.id);
    p.stepped = (p.stepped || 0) + 1;
    if (p.stepped >= Math.min(10, segs().reduce((s, x) => s + x.steps.length, 0)) && !p.done.flow) { p.done.flow = 1; emit('progress'); }
    save();
    lineEl(C.step.l)?.classList.add('now'); reveal(C.step.l);
  }
  drawReplay(); emit('step', C.step);
}
const unstep = () => $$('#code .ln.now').forEach(x => x.classList.remove('now'));
export function stopReplay() { if (C.i < 0 && !C.timer) return; halt(); C.i = -1; C.step = null; unstep(); drawReplay(); emit('step', null); }
export const pauseReplay = () => { if (C.timer) { halt(); drawReplay(); } };
export const refocus = () => { if (C.step) reveal(C.step.l); else { const m = $('#code .ln.mark'); if (m) reveal(+m.dataset.l); } };
function nextMath() {
  for (let s = C.seg; s < segs().length; s++) {                // 이 구간에 없으면 다음 구간에서 찾는다
    const k = segs()[s].steps.findIndex((x, i) => x.t && (s > C.seg || i > C.i));
    if (k >= 0) { halt(); C.seg = s; go(k); return; }
  }
  toast('마지막 수식까지 모두 보았습니다.');
}
function auto() {
  if (C.timer) { halt(); drawReplay(); return; }
  C.timer = setInterval(() => { if (C.i >= steps().length - 1) { halt(); drawReplay(); } else go(C.i + 1); }, 1100);
  go(C.i >= steps().length - 1 ? 0 : C.i + 1);
}
function lastGrid() { const st = steps(); for (let k = C.i; k >= 0; k--) if (st[k].g) return st[k].g; return null; }
const noteOf = s => (s.call ? `${s.call}() 안으로 들어갑니다.` : s.back ? '함수에서 돌아왔습니다.' : s.r !== undefined ? `반환값 ${s.r}` : '');

let shape = '';                                                // 같은 구간을 넘기는 동안에는 막대를 다시 만들지 않는다(끌던 손잡이가 끊긴다)
function drawReplay() {
  const el = $('#replay'), st = C.step;
  el.classList.toggle('on', !!st);
  if (!segs().length) { el.replaceChildren(h('p.muted.pad', {}, '이 레슨에는 실행 재생 기록이 없습니다. 상자나 코드 줄을 눌러 서로 어디에 해당하는지 확인해 보세요.')); shape = ''; return; }
  const n = steps().length, key = C.lesson.id + C.seg;
  if (shape !== key || !el.querySelector('.rbar')) {
    shape = key;
    const b = (id, label, fn, cls = '') => h('button.btn' + cls, { 'data-r': id, onclick: fn }, label);
    el.replaceChildren(
      h('div.rbar', {}, b('prev', '‹', () => { halt(); go(C.i - 1); }), b('next', '', () => { halt(); go(C.i + 1); }, '.primary'), b('math', '다음 수식', nextMath), b('auto', '자동', auto)),
      h('div.rpos', {}, h('input', { type: 'range', min: '0', max: String(n), value: '0', 'aria-label': '실행 위치', oninput: e => { halt(); go(+e.target.value - 1); } }), h('span.cnt')),
      segs().length > 1 && h('div.rsegs', {}, segs().map((x, i) => h('button.chip' + (i === C.seg ? '.on' : ''), { onclick: () => { halt(); C.seg = i; C.i = -1; go(0); } }, x.label))) || '',
      h('div.rbody'));
  }
  const at = id => el.querySelector(`[data-r="${id}"]`);
  at('prev').disabled = C.i < 0; at('prev').setAttribute('aria-label', '이전');
  at('next').disabled = C.i >= n - 1; at('next').textContent = st ? '다음 ›' : '한 걸음씩 실행 ›';
  at('math').disabled = !segs().some(s => s.steps.some(x => x.t));
  at('auto').textContent = C.timer ? '멈춤' : '자동';
  el.querySelector('input').value = String(C.i + 1);
  el.querySelector('.cnt').textContent = `${C.i + 1}/${n}`;
  const body = el.querySelector('.rbody');
  if (!st) { body.replaceChildren(h('p.muted', {}, '원본 코드를 실제로 실행한 기록을 한 줄씩 재생합니다. 변수 값과 수식에 들어간 숫자를 볼 수 있습니다.')); return; }
  const g = lastGrid(), vars = Object.entries(st.v || {}), note = noteOf(st);
  body.replaceChildren(...[
    h('div.curline', {}, h('span.no', {}, 'L' + st.l), h('code', { html: (colored[st.l - 1] || '').replace(/^(<span[^>]*>)?\s+/, '$1') })),
    st.t && h('div.live', { html: tex(st.t.replace(/((?:[-+]|\\times)\s*)\((\d+(?:\.\d+)?)\)/g, '$1$2'), true) }),
    note && h('p.rnote', {}, note),
    vars.length > 0 && h('table.vars', {}, vars.map(([k, v]) => h('tr' + (st.c?.includes(k) ? '.chg' : ''), {}, h('th', {}, k), h('td', {}, v)))),
    !vars.length && !st.t && !note && h('p.muted', {}, '이 줄에서 보여 줄 변수가 없습니다.'),
    g && h('div.rgrid', {}, grid(g, 296), g.s && h('div.key', {}, h('i.ks'), ' 지금 상태', g.n && [h('i.kn'), ' 다음 상태'])),
  ].filter(Boolean));
  const live = body.querySelector('.live');                    // 넘치는 식은 조금 줄여 본다
  if (live && live.scrollWidth > live.clientWidth) live.style.fontSize = Math.max(0.78, live.clientWidth / live.scrollWidth - 0.01) + 'em';
}

export function openLesson(l) {
  halt();
  Object.assign(C, { lesson: l, bug: null, seg: 0, i: -1, step: null });
  colored = highlightLines(l.source.replace(/\n+$/, ''));
  shape = '';
  $('#caution').replaceChildren(h('details', {}, h('summary', {}, '이 코드를 읽을 때 주의할 점'), h('p', {}, l.caution || '')));
  draw(); drawReplay();
}
