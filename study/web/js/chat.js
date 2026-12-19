// 오른쪽: AI 튜터 채팅 + 스트리밍 공용 함수
import { $, h, emit, on, P, save, postJSON, toast, lessonP } from './util.js';
import { markdown } from './render.js';
import { C, stepContext, clearSel, edited } from './code.js';

/* ───────── 스트리밍 요청 (채팅 · 예측 · 채점 공용) ───────── */
const live = new Set();
addEventListener('pagehide', () => { for (const id of live) postJSON('/api/stop', { id }, { keepalive: true }); });   // 창을 닫으면 답변도 멈춰 사용량을 아낀다
export function stream(body, onText) {
  const id = 'q-' + crypto.randomUUID().slice(0, 18), ac = new AbortController();
  let text = '', stopped = false, timer = 0, over = false;
  const paint = () => { if (!timer && !over) timer = setTimeout(() => { timer = 0; if (!over) onText(text); }, 90); };
  live.add(id);
  const done = (async () => {
    try {
      const r = await postJSON('/api/ask', { ...body, id, model: P.model }, { signal: ac.signal });
      if (!r.ok) { const e = await r.json().catch(() => ({})); return { text, error: e.message || '요청을 처리하지 못했습니다.', kind: e.kind }; }
      const rd = r.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let buf = ''; ;) {
        const { value, done: end } = await rd.read();
        if (end) break;
        buf += value;
        for (let k; (k = buf.indexOf('\n\n')) >= 0;) {
          const line = buf.slice(0, k); buf = buf.slice(k + 2);
          if (!line.startsWith('data: ')) continue;
          const ev = JSON.parse(line.slice(6));
          if (ev.type === 'delta') { text += ev.text; paint(); }
          else if (ev.type === 'tool') emit('tool', { ...ev, id });
          else if (ev.type === 'usage') emit('usage', ev);
          else if (ev.type === 'error') return { text, error: ev.message, kind: ev.kind };
          else if (ev.type === 'done') return { text, stopped: stopped || ev.stopped };
        }
      }
      return stopped ? { text, stopped } : { text, error: '답변이 중간에 끊겼습니다. 다시 시도해 주세요.' };
    } catch {
      return stopped ? { text, stopped } : { text, error: '학습 도우미 서버와 연결이 끊겼습니다. 서버 창이 열려 있는지 확인해 주세요.' };
    } finally { over = true; live.delete(id); clearTimeout(timer); }
  })();
  return { id, done, stop() { stopped = true; postJSON('/api/stop', { id }).catch(() => {}); setTimeout(() => { if (!over) ac.abort(); }, 600); } };
}

/* ───────── 채팅 ───────── */
const MODES = [['direct', '바로 답', '질문에 바로 답합니다', '궁금한 것을 물어보세요'], ['hint', '힌트 먼저', '스스로 답을 찾도록 힌트와 질문을 줍니다', '어디에서 막혔나요?'], ['teach', '설명하기', '내가 설명하고 Claude가 질문합니다', '후배에게 설명하듯 써 보세요']];
let L = null, mode = 'direct', job = null, getSlide = () => ({});
export const setSlideSource = f => { getSlide = f; };
const log = () => (P.chats[L.id + (mode === 'teach' ? '#teach' : '')] ||= []);

function drawModes() {
  $('#modes').replaceChildren(...MODES.map(([k, n, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === mode), title: t, onclick: () => setMode(k) }, n)));
  $('#q').placeholder = MODES.find(m => m[0] === mode)[3];
}
export function setMode(k) {
  if (job) { toast('답변이 끝난 뒤 바꿔 주세요.'); return; }
  const was = mode; mode = k; drawModes();
  if ((was === 'teach') !== (k === 'teach')) drawLog();
  drawCtx();
}
on('mode', k => { setMode(k); emit('show-pane', 'chat'); $('#q').focus(); });

function bubble(m, i) {
  if (m.role === 'user') return h('div.msg.me', {}, m.at && h('span.at', {}, m.at), h('p', {}, m.text));
  const body = h('div.md'); markdown(body, m.text);
  return h('div.msg.ai', {}, body, m.stopped && h('p.muted', {}, '여기서 멈췄습니다.'), h('div.acts', {},
    h('button', { onclick: () => navigator.clipboard.writeText(m.text).then(() => toast('복사했습니다.'), () => toast('복사하지 못했습니다.')) }, '복사'),
    h('button', { onclick: () => { P.notes.push({ lesson: L.id, title: L.title, q: log()[i - 1]?.text || '', text: m.text, t: Date.now() }); save(); toast('노트에 저장했습니다.'); } }, '노트에 저장')));
}
function drawLog() {
  const box = $('#msgs'), ms = log();
  if (ms.length) box.replaceChildren(...ms.map(bubble));
  else if (mode === 'teach') box.replaceChildren(h('div.msg.ai', {}, h('div.md', {}, h('p', {}, h('b', {}, '새봄: '), `선배, 오늘 ‘${L.title}’ 배우셨다면서요? 저는 하나도 몰라요. 이게 뭘 하는 건지부터 쉽게 알려 주세요!`))));
  else box.replaceChildren(h('div.empty', {}, h('p', {}, 'Claude가 지금 보는 슬라이드와 코드를 함께 보고 답합니다. 코드의 줄 번호를 누르면 그 줄에 대해 물을 수 있습니다.'), h('div.sugs', {}, L.ask.map(q => h('button.sug', { onclick: () => send(q) }, q)))));
  box.scrollTop = box.scrollHeight;
}

/* 질문에 함께 보내는 맥락 */
let drop = new Set();
function context() {
  const s = getSlide(), st = stepContext(), out = {};
  if (mode === 'teach') return out;                            // 설명하기에서는 학생의 설명만 평가한다
  if (s.slide && !drop.has('slide')) Object.assign(out, s);
  if (C.sel && !drop.has('sel')) out.lines = C.sel;
  if (st && !drop.has('step')) out.step = st;
  if (C.view === 'bug') {
    out.extra = `학생은 버그 찾기 문제를 푸는 중입니다. 화면의 코드는 L${C.bug.line}이 다음처럼 잘못 바뀌어 있습니다: ${C.bug.code.split('\n')[C.bug.line - 1].trim()}\n학생이 정답을 달라고 분명히 말하지 않으면 버그가 있는 줄이나 고칠 내용을 알려 주지 말고, 어디를 살펴볼지 힌트만 주세요.`;
  } else if (edited()) {
    const a = new Set(C.lesson.source.split('\n'));
    out.extra = '학생이 고친 코드에서 원본과 달라진 줄:\n' + C.code.split('\n').map((l, i) => (a.has(l) ? null : `L${i + 1}: ${l}`)).filter(Boolean).slice(0, 40).join('\n');
  }
  return out;
}
const lines = ([a, b]) => (a === b ? `L${a}` : `L${a}–${b}`);
function drawCtx() {
  if (!L) return;
  const c = context();
  const chip = (k, t) => h('span.cx', {}, t, h('button', { type: 'button', 'aria-label': t + ' 빼기', onclick: () => { if (k === 'sel') clearSel(); else drop.add(k); drawCtx(); } }, '✕'));
  $('#ctx').replaceChildren(...[h('span.cx.fix', {}, '함께 보냄:'), h('span.cx.fix', {}, L.title), c.slide && chip('slide', `슬라이드 ${c.slide}`), c.lines && chip('sel', lines(c.lines)), c.step && chip('step', `실행 위치 L${C.step.l}`), c.extra && h('span.cx.fix', {}, C.view === 'bug' ? '버그 찾기' : '고친 코드')].filter(Boolean));
}
for (const e of ['sel', 'step', 'ctx', 'tab', 'code']) on(e, drawCtx);

export async function send(text, extra) {
  text = text.trim();
  if (!text) return;
  if (job) { toast('지금 답변이 끝난 뒤 다시 눌러 주세요.'); return; }
  emit('show-pane', 'chat');
  const ms = log(), c = context(); if (extra) c.extra = extra;
  const box = $('#msgs'), l = L, m = mode;
  const at = [c.slide && `슬라이드 ${c.slide}`, c.lines && lines(c.lines), c.step && '실행 위치'].filter(Boolean).join(' · ');
  const history = ms.slice(-8).map(x => ({ role: x.role, text: x.text }));
  if (!ms.length && m !== 'teach') box.replaceChildren();
  ms.push({ role: 'user', text, at });
  const tools = h('p.tools', { hidden: true }), body = h('div.md', {}, h('p.muted.pulse', {}, '생각하는 중…')), mine = bubble(ms.at(-1)), wait = h('div.msg.ai', {}, tools, body);
  box.append(mine, wait); box.scrollTop = box.scrollHeight; drop = new Set(); drawCtx();
  const keepDown = fn => { const s = box.scrollHeight - box.scrollTop - box.clientHeight < 90; fn(); if (s) box.scrollTop = box.scrollHeight; };
  job = stream({ kind: 'chat', lesson: l.id, mode: m, text, history, ...c }, t => keepDown(() => markdown(body, t, { final: false })));
  job.tools = tools; sendBtn();
  const r = await job.done;
  job = null; sendBtn();
  if (r.error) {
    ms.pop(); save();
    body.replaceChildren(h('p.err', {}, r.error), h('button.btn.small', { onclick: () => { mine.remove(); wait.remove(); send(text, extra); } }, '다시 시도'));
    if (r.kind === 'login' || r.kind === 'install') emit('ai-trouble');
    return;
  }
  ms.push({ role: 'assistant', text: r.text || '(답변이 비어 있습니다)', stopped: !!r.stopped });
  if (ms.length > 40) ms.splice(0, ms.length - 40);
  if (m === 'teach' && ms.filter(x => x.role === 'user').length >= 2) { lessonP(l.id).done.teach = 1; emit('progress'); }
  save();
  if (wait.isConnected) keepDown(() => wait.replaceWith(bubble(ms.at(-1), ms.length - 1)));
}
on('tool', e => { if (job?.id !== e.id) return; job.tools.hidden = false; job.tools.textContent = `${{ Read: '파일 읽는 중', Grep: '코드 찾는 중', Glob: '파일 찾는 중' }[e.name] || e.name}: ${e.what}`; });
on('ask', ({ text, extra }) => { if (mode === 'teach') setMode('direct'); send(text, extra); });

function sendBtn() { const b = $('#send'); b.textContent = job ? '멈추기' : '보내기'; b.classList.toggle('primary', !job); }
const grow = () => { const q = $('#q'); q.style.height = 'auto'; q.style.height = Math.min(180, q.scrollHeight + 2) + 'px'; };
$('#ask').addEventListener('submit', e => {
  e.preventDefault();
  if (job) { job.stop(); return; }
  const q = $('#q'), t = q.value;
  if (!t.trim()) return;
  q.value = ''; grow(); send(t);
});
$('#q').addEventListener('input', grow);
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!job) $('#ask').requestSubmit(); } });
$('#chat-clear').addEventListener('click', () => {
  const ms = log();
  if (job || !ms.length) return;
  const keep = ms.splice(0), undo = h('button', { onclick: () => { ms.unshift(...keep); drawLog(); save(); $('#toast').hidden = true; } }, '되돌리기');
  drawLog(); save(); toast('대화를 지웠습니다. '); $('#toast').append(undo);
});

export function openLesson(l) { job?.stop(); L = l; drop = new Set(); if (mode === 'teach') mode = 'direct'; drawModes(); drawLog(); drawCtx(); }
