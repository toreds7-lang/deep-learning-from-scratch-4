// 레슨 41개를 사람이 하듯 끝까지 밟아 본다: 수식 기호 → 코드 줄, 플로차트 상자, 재생, 빈칸(조각으로), 버그, 개념 문제
// node tests/lessons.mjs [--only ch06] [--w 412]
import { phone } from './phone.mjs';

const arg = (k, d = '') => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const W = +arg('w', 360);

/* 이 함수는 글자로 바뀌어 휴대폰 화면 쪽에서 실행된다 */
async function walk(id) {
  const bad = [], $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], nap = ms => new Promise(r => setTimeout(r, ms));
  const until = async (f, what) => { const t = Date.now(); while (!f()) { if (Date.now() - t > 8000) { bad.push('시간 초과: ' + what); return false; } await nap(20); } return true; };
  const wide = what => { if (document.documentElement.scrollWidth > innerWidth) bad.push(what + ': 화면이 옆으로 넘침'); };
  const l = await (await fetch('/data/lessons/' + id.replaceAll('/', '_') + '.json')).json();
  await App.nav({ s: 'lesson', id });

  /* 슬라이드: 마지막 장의 버튼까지 */
  const D = () => $('#deck').contentWindow;
  if (await until(() => D().MDeck && D().document.documentElement.classList.contains('booted') && D().MDeck.state().deck === l.deck && l.slides.includes(D().MDeck.state().n), '슬라이드 열기')) {
    for (const n of l.slides) { D().MDeck.go(n); if (D().MDeck.state().n !== n) bad.push('슬라이드 ' + n); }
    const next = $('#deckbar .primary');
    if (next.textContent !== '수식으로 ›') bad.push('마지막 슬라이드 버튼: ' + next.textContent);
    next.click();
  }

  /* 수식 ↔ 코드 */
  if (App.learn.current().tab !== 'eq') { bad.push('수식 단계로 넘어가지 않음'); App.learn.setTab('eq'); }
  wide('수식');
  if ($$('#v-eq .katex-error').length) bad.push('그려지지 않은 수식');
  for (const e of l.equations) for (const [t, v] of Object.entries(e.terms)) {
    const name = '기호 ' + e.id + '.' + t;
    $(`#v-eq [data-eq="${e.id}"] .term[data-term="${t}"]`).click();
    const want = new Set(v.refs.flatMap(r => Array.from({ length: r.b - r.a + 1 }, (_, i) => r.a + i)));
    if ($$('#code .ln.mark').length !== want.size) bad.push(name + ': 표시된 줄 수가 다름');
    if (v.refs.some(r => r.tok) && !$('#code mark.tok')) bad.push(name + ': 코드 조각 표시 없음');
  }

  /* 플로차트와 재생 */
  App.learn.setTab('flow');
  if (await until(() => $('#v-flow svg') && $$('#v-flow g.node[data-n]').length, '플로차트')) {
    for (const [n, refs] of Object.entries(l.flow.nodes)) {
      const g = $(`#v-flow g.node[data-n="${n}"]`);
      if (!g) { bad.push('플로차트 상자 없음: ' + n); continue; }
      if (!refs.length) continue;
      g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      if (!$('#replay .peek code')) bad.push('상자 코드 없음: ' + n);
    }
  }
  wide('플로차트');
  let steps = 0;
  for (let s = 0; s < (l.trace?.segments.length || 0); s++) {
    if (l.trace.segments.length > 1) $$('#replay .rsegs .chip')[s].click();
    for (let i = 1; i <= l.trace.segments[s].steps.length; i++, steps++) {
      const r = $('#replay input');
      r.value = i; r.dispatchEvent(new Event('input'));
      if ($('#replay .cnt').textContent !== i + '/' + r.max || !$('#replay .curline')) { bad.push(`재생 ${s}-${i}`); break; }
      if ($('#replay .katex-error')) bad.push(`재생 수식 오류 ${s}-${i}`);
    }
  }
  $('#segs [data-k=rec]').click(); wide('실제 결과');
  await Promise.all($$('#v-rec img').map(i => i.decode().catch(() => bad.push('그림: ' + i.src))));
  if (l.run && !$('#v-rec .card')) bad.push('실행 기록 없음');
  $('#segs [data-k=flow]').click();

  /* 연습: 빈칸은 조각만 눌러서도 정답을 만들 수 있어야 한다 */
  App.learn.setTab('practice'); await nap(30); wide('연습');
  const blanks = $$('#v-practice form.blank');
  if (blanks.length !== l.blanks.length) bad.push('빈칸 수');
  blanks.forEach((c, i) => {
    const find = k => $$('button', c).find(b => b.textContent === k), want = l.blanks[i].answers[0];
    find('조각으로 쓰기').click();
    for (const t of want.match(/[A-Za-z_]\w*|\d+(?:\.\d+)?|\*\*|\/\/|[=!<>]=|\S/g)) {
      const b = $$('.piece', c).find(x => x.textContent === t);
      if (!b) { bad.push(`빈칸 ${i} 조각 없음: ${t}`); return; }
      b.click();
    }
    const typed = $('input.fill', c).value;
    find('확인').click();
    if (!c.classList.contains('solved')) bad.push(`빈칸 ${i} 오답 처리: ${typed} ≠ ${want}`);
  });
  $$('#v-practice .quiz').forEach((q, i) => { $$('.choice', q)[l.quiz[i].answer].click(); if (!$('.choice.ok', q)) bad.push('개념 문제 ' + i); });
  l.bugs.forEach((b, i) => {
    App.learn.startBug(i);
    const line = n => $(`#code .ln[data-l="${n}"]`);
    if (!line(b.line).textContent.includes(b.bad.trim())) bad.push(`버그 ${i}이 코드에 없음`);
    if (i === 0) { line(b.line === 1 ? 2 : b.line - 1).click(); if (!$('#v-bug .bad')) bad.push('오답 안내 없음'); }
    line(b.line).click();
    if (!$('#v-bug .good')) bad.push(`버그 ${i} 정답 처리`);
    App.learn.exitBug();
  });
  wide('버그');
  const left = ['slides', 'eq', 'flow', 'practice'].filter(k => !App.p.lessons[id].done[k]);
  if (left.length) bad.push('끝나지 않은 단계: ' + left);
  return { bad, steps, terms: l.equations.reduce((s, e) => s + Object.keys(e.terms).length, 0) };
}

let bad = 0, n = 0, steps = 0, terms = 0;
const first = await phone({ w: W, slot: 1 });
await first.open();
const ids = (await first.js('return App.lessons.map(l => l.id)')).filter(i => i.startsWith(arg('only')));
async function worker(p) {
  try {
    await p.open(); await p.js(`document.querySelector('.sheet .primary')?.click()`);
    for (let id; (id = ids.shift());) {
      const r = await p.js(`return (${walk})(${JSON.stringify(id)})`), out = [...r.bad, ...p.errors.map(e => '오류: ' + e), ...p.missing.map(m => '없는 파일: ' + m)];
      p.errors.length = p.missing.length = 0;
      n++; bad += out.length; steps += r.steps; terms += r.terms;
      if (out.length) console.log(id + '\n  ' + out.join('\n  '));
    }
  } finally { await p.close(); }
}
await Promise.all([worker(first), phone({ w: W, slot: 2 }).then(worker), phone({ w: W, slot: 3 }).then(worker)]);
console.log(bad ? `문제 ${bad}건` : `모두 정상 · 레슨 ${n}개 · 수식 기호 ${terms}개 · 재생 ${steps}걸음`);
process.exitCode = bad ? 1 : 0;
