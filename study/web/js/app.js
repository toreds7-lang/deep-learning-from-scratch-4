// 시작점: 레슨 열기, 학습 지도, 복습, 노트, 설정, 화면 배치
import { $, $$, h, on, P, STEPS, loadProgress, save, lessonP, getJSON, toast, dueItems } from './util.js';
import { markdown } from './render.js';
import * as code from './code.js';
import * as learn from './learn.js';
import * as chat from './chat.js';

let CH = [], ALL = [], cur = null, status = null, usage = null;
const cache = {};
const loadLesson = async id => (cache[id] ||= await getJSON('/api/lesson/' + id));
const unitName = no => (/^\d/.test(no) ? no + '장' : no);

/* ───────── 레슨 열기 ───────── */
async function open(id, push = true) {
  const i = ALL.findIndex(l => l.id === id);
  if (i < 0 || cur === id) return;
  let l;
  try { l = await loadLesson(id); } catch { toast('레슨을 불러오지 못했습니다. 서버 창이 열려 있는지 확인해 주세요.'); return; }
  cur = id; P.last = id; lessonP(id); save();
  code.openLesson(l); chat.openLesson(l); learn.openLesson(l);
  $('#crumb-ch').textContent = ALL[i].ch; $('#crumb-title').textContent = l.title;
  $('#btn-prev').disabled = i === 0; $('#btn-next').disabled = i === ALL.length - 1;
  document.title = l.title + ' · RL 스터디';
  if (push) history.pushState(null, '', '#' + id); else history.replaceState(null, '', '#' + id);
}
const step = d => { const n = ALL[ALL.findIndex(l => l.id === cur) + d]; if (n) open(n.id); };
$('#btn-prev').addEventListener('click', () => step(-1));
$('#btn-next').addEventListener('click', () => step(1));
on('next-lesson', () => step(1));
addEventListener('popstate', () => open(location.hash.slice(1), false));

/* ───────── 덮개 창 ───────── */
let back = null;
function overlay(title, body, cls = '') {
  const o = $('#overlay');
  if (o.hidden) back = document.activeElement;
  o.replaceChildren(h('div.sheet' + cls, { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('header', {}, h('h2', {}, title), h('button.icon', { 'aria-label': '닫기', onclick: close }, '✕')), h('div.sbody', {}, body)));
  o.hidden = false; $('.sheet .icon', o).focus();
}
function close() { $('#overlay').hidden = true; $('#overlay').replaceChildren(); back?.focus(); }
$('#overlay').addEventListener('click', e => { if (e.target.id === 'overlay') close(); });
addEventListener('keydown', e => {
  const o = $('#overlay');
  if (o.hidden) return;
  if (e.key === 'Escape') close();
  if (e.key === 'Tab') {                                        // 창 밖으로 초점이 나가지 않게 한다
    const f = $$('button:not(:disabled),a[href],input:not(:disabled),select,textarea', o), a = f[0], z = f.at(-1);
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
});

/* ───────── 학습 지도 ───────── */
const doneCount = id => Object.keys(P.lessons[id]?.done || {}).length;
function showMap() {
  const total = ALL.length * STEPS.length, got = ALL.reduce((s, l) => s + doneCount(l.id), 0), full = ALL.filter(l => doneCount(l.id) === STEPS.length).length;
  overlay('학습 지도', [
    h('p.muted', {}, `레슨 ${ALL.length}개 가운데 ${full}개를 끝까지 마쳤습니다. 전체 단계의 ${Math.round(got / total * 100)}%를 했습니다.`),
    h('div.map', {}, CH.map(c => h('section', {}, h('h3', {}, unitName(c.no) + ' ' + c.title), c.lessons.map(l => {
      const d = P.lessons[l.id]?.done || {}, n = doneCount(l.id);
      return h('button.mapl' + (l.id === cur ? '.cur' : '') + (n === STEPS.length ? '.full' : ''), { onclick: () => { close(); open(l.id); } },
        h('b', {}, l.title), h('span.f', {}, l.file),
        h('span.pips', { role: 'img', 'aria-label': `6단계 가운데 ${n}단계 완료` }, STEPS.map(([k, name]) => h('i' + (d[k] ? '.on' : ''), { title: name + (d[k] ? ' 완료' : '') }))));
    })))),
  ], '.wide');
}
$('#btn-map').addEventListener('click', showMap);

/* ───────── 복습 ───────── */
function drawDue() { const n = dueItems().length; $('#review-n').textContent = n; $('#btn-review').classList.toggle('has', n > 0); }
on('review', drawDue);
async function showReview() {
  const items = dueItems(), waiting = Object.keys(P.review).length - items.length;
  if (!items.length) {
    const next = Math.min(...Object.values(P.review).map(r => r.due));
    overlay('복습', h('p', {}, waiting ? `오늘 복습할 문제가 없습니다. 예약된 문제 ${waiting}개 중 가장 빠른 것은 ${new Date(next).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}에 나옵니다.` : '아직 복습할 문제가 없습니다. 연습에서 틀린 문제가 하루, 3일, 7일, 14일 간격으로 여기에 다시 나옵니다.'));
    return;
  }
  let k = 0;
  const box = h('div.review');
  const show = async () => {
    if (k >= items.length) { box.replaceChildren(h('p', {}, `오늘 복습 ${items.length}문제를 마쳤습니다.`), h('button.btn.primary', { onclick: close }, '닫기')); return; }
    const [id, q] = items[k].split('#'), i = +q.slice(1);
    let l; try { l = await loadLesson(id); } catch { delete P.review[items[k]]; k++; return show(); }
    const nextBtn = h('button.btn', { onclick: () => { k++; show(); } }, '건너뛰기'), after = () => { nextBtn.textContent = k + 1 < items.length ? '다음 문제' : '마치기'; nextBtn.classList.add('primary'); };
    const list = { q: l.quiz, b: l.blanks, g: l.bugs }[q[0]];
    if (!list?.[i]) { delete P.review[items[k]]; save(); k++; return show(); }     // 콘텐츠가 바뀌어 사라진 문제
    const card = q[0] === 'q' ? learn.quizItem(l, i, after) : q[0] === 'b' ? learn.blankCard(l, i, after)
      : h('article.card', {}, h('p', {}, h('b', {}, '버그 찾기: '), l.bugs[i].symptom), h('button.btn.primary.small', { onclick: async () => { close(); await open(id); learn.setTab('practice'); } }, '이 레슨에서 찾아보기'));
    box.replaceChildren(h('p.muted', {}, `${k + 1} / ${items.length} · ${l.title}`), card, h('div.row', {}, nextBtn, h('button.btn', { onclick: () => { close(); open(id); } }, '레슨 열기')));
  };
  overlay('복습', box);
  show();
}
$('#btn-review').addEventListener('click', showReview);

/* ───────── 노트 ───────── */
function showNotes() {
  const list = h('div.notes');
  const draw = () => {
    list.replaceChildren(...(P.notes.length ? P.notes.map((n, i) => {
      const body = h('div.md'); markdown(body, n.text);
      return h('article.card', {}, h('div.row', {}, h('b', {}, n.title), h('span.muted', {}, new Date(n.t).toLocaleDateString('ko-KR')), h('span.sp'), h('button.btn.small', { onclick: () => { const [x] = P.notes.splice(i, 1); save(); draw(); toast('노트를 지웠습니다. '); $('#toast').append(h('button', { onclick: () => { P.notes.splice(i, 0, x); save(); draw(); $('#toast').hidden = true; } }, '되돌리기')); } }, '지우기')), n.q && h('p.nq', {}, n.q), body);
    }).reverse() : [h('p.muted', {}, '저장한 노트가 없습니다. 튜터의 답변 아래에 있는 ‘노트에 저장’을 누르면 여기에 모입니다.')]));
  };
  draw();
  const down = () => {
    const md = '# RL 스터디 노트\n\n' + P.notes.map(n => `## ${n.title}\n\n${n.q ? '> ' + n.q.replace(/\n/g, '\n> ') + '\n\n' : ''}${n.text}\n`).join('\n');
    const a = h('a', { href: URL.createObjectURL(new Blob([md], { type: 'text/markdown' })), download: 'rl-study-notes.md' });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  overlay('노트', [P.notes.length > 0 && h('button.btn', { onclick: down }, '마크다운 파일로 내려받기'), list]);
}
$('#btn-notes').addEventListener('click', showNotes);

/* ───────── 설정 · Claude 연결 상태 ───────── */
async function checkAI() {
  $('#ai-label').textContent = 'Claude 확인 중'; $('#ai-dot').className = 'dot';
  try { status = await getJSON('/api/status'); } catch { status = { installed: false, ready: false, offline: true }; }
  drawAI();
}
function drawAI() {
  const ok = status?.ready, u = usage?.five_hour;
  $('#ai-dot').className = 'dot ' + (ok ? 'ok' : 'no');
  $('#ai-label').textContent = !status ? 'Claude 확인 중' : status.offline ? '서버 연결 끊김' : !status.installed ? 'Claude 설치 필요' : !ok ? 'Claude 로그인 필요' : u !== undefined && u !== null ? `Claude ${Math.round(u * 100)}% 사용` : 'Claude 연결됨';
}
on('usage', u => { usage = u; drawAI(); });
on('ai-trouble', async () => { await checkAI(); if (!status.ready) showSettings(); });

function showSettings() {
  const cmd = t => h('div.cmd', {}, h('code', {}, t), h('button.btn.small', { onclick: () => navigator.clipboard.writeText(t).then(() => toast('복사했습니다.'), () => toast('복사하지 못했습니다.')) }, '복사'));
  const s = status || {};
  const days = s.expires ? Math.ceil((new Date(s.expires) - Date.now()) / 864e5) : null;
  const ai = s.offline ? [h('p.err', {}, '학습 도우미 서버와 연결이 끊겼습니다. start.bat(또는 start.sh)을 다시 실행해 주세요.')]
    : !s.installed ? [h('p', {}, 'AI 튜터는 이 PC에 설치된 Claude Code로 동작합니다. 터미널에서 아래 명령으로 설치하세요.'), h('p.muted', {}, 'Windows (PowerShell)'), cmd('irm https://claude.ai/install.ps1 | iex'), h('p.muted', {}, 'macOS · Linux'), cmd('curl -fsSL https://claude.ai/install.sh | bash'), h('p.muted', {}, '설치한 뒤 이 프로그램을 다시 실행하고 로그인하세요.')]
      : !s.ready ? [h('p', {}, '터미널에서 아래 명령을 실행하고, 열리는 브라우저에서 본인 계정으로 로그인하세요. Claude 유료 구독(Pro 이상)이나 API 키가 필요합니다.'), cmd('claude auth login')]
        : [h('p', {}, `연결되어 있습니다.${s.plan ? ` 요금제: ${s.plan[0].toUpperCase() + s.plan.slice(1)}.` : ''}${s.version ? ` Claude Code ${s.version}.` : ''}`), days !== null && days <= 7 && h('p.warn', {}, `로그인이 ${days <= 0 ? '곧' : days + '일 뒤'} 만료됩니다. 터미널에서 claude auth login 을 실행하면 연장됩니다.`)];
  if (usage?.resetsAt) ai.push(h('p.muted', {}, `5시간 사용량의 ${Math.round((usage.five_hour || 0) * 100)}%를 썼고, ${new Date(usage.resetsAt * 1000).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}에 초기화됩니다. 다른 곳에서 쓴 양도 포함됩니다.`));
  const model = h('select', { onchange: e => { P.model = e.target.value; save(); } }, [['sonnet', 'Sonnet (기본)'], ['haiku', 'Haiku (빠르고 사용량이 적음)'], ['opus', 'Opus (가장 깊이 생각함, 사용량이 많음)']].map(([v, n]) => h('option', { value: v }, n)));
  model.value = P.model;
  overlay('설정', [h('h3', {}, 'Claude 연결'), ...ai, h('button.btn.small', { onclick: async () => { await checkAI(); showSettings(); } }, '다시 확인'),
    h('h3', {}, '답변 모델'), model,
    h('h3', {}, '내 자료'), h('p.muted', {}, '진도, 노트, 대화는 이 PC의 study/data/progress.json에만 저장됩니다. 질문할 때는 질문과 함께 레슨 내용, 보고 있는 슬라이드와 코드가 본인의 Claude 계정으로 전송됩니다.')]);
}
$('#btn-settings').addEventListener('click', showSettings);

/* ───────── 화면 배치 ───────── */
function pane(p) { document.body.dataset.pane = p; $$('#tabs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pane === p))); }
$$('#tabs button').forEach(b => b.addEventListener('click', () => pane(b.dataset.pane)));
on('show-pane', pane);

function setSize(k, v) { const w = $('#work').clientWidth; v = Math.min(w * 0.6, Math.max(260, v)); (P.size ||= {})[k] = Math.round(v); $('#work').style.setProperty('--' + k, Math.round(v) + 'px'); }
for (const s of $$('.split')) {
  const k = s.dataset.split, val = () => $(k === 'a' ? '.learn' : '.chat').getBoundingClientRect().width;
  s.addEventListener('pointerdown', e => {
    const x0 = e.clientX, w0 = val();
    s.setPointerCapture(e.pointerId); document.body.classList.add('dragging');
    const move = m => setSize(k, w0 + (k === 'a' ? m.clientX - x0 : x0 - m.clientX));
    const up = () => { s.removeEventListener('pointermove', move); document.body.classList.remove('dragging'); save(); };
    s.addEventListener('pointermove', move); s.addEventListener('pointerup', up, { once: true }); s.addEventListener('pointercancel', up, { once: true });
  });
  s.addEventListener('keydown', e => { const d = { ArrowLeft: -24, ArrowRight: 24 }[e.key]; if (d) { e.preventDefault(); setSize(k, val() + (k === 'a' ? d : -d)); save(); } });
}

/* ───────── 시작 ───────── */
function welcome() {
  overlay('RL 스터디에 오신 것을 환영합니다', [
    h('p', {}, '책의 소스 코드와 강의 슬라이드로 강화 학습을 혼자 공부하는 곳입니다. 레슨마다 여섯 단계를 순서대로 밟습니다.'),
    h('ol.steps', {}, [['슬라이드', '개념을 읽습니다.'], ['수식 ↔ 코드', '수식의 기호를 누르면 그 값을 계산하는 코드가 표시됩니다.'], ['플로차트', '코드를 한 줄씩 재생하며 상자, 변수, 그리드가 함께 바뀌는 것을 봅니다.'], ['실행 예측', '결과를 먼저 예상하고 AI 예측, 실제 기록과 비교합니다. 이 PC에서 코드를 실행하지는 않습니다.'], ['연습', '빈칸 채우기, 버그 찾기, 개념 문제를 풉니다.'], ['설명하기', '처음 배우는 후배 역할을 하는 Claude에게 설명합니다.']].map(([a, b]) => h('li', {}, h('b', {}, a), ' ', b))),
    h('p', {}, '모르는 것이 있으면 언제든 오른쪽에서 Claude에게 물어보세요.'),
    h('button.btn.primary', { onclick: close }, '시작하기')]);
  P.seen = true; save();
}

async function start() {
  [CH] = await Promise.all([getJSON('/api/curriculum'), loadProgress()]);
  ALL = CH.flatMap(c => c.lessons.map(l => ({ ...l, ch: unitName(c.no) })));
  for (const k of ['a', 'b']) if (P.size?.[k]) setSize(k, P.size[k]);
  chat.setSlideSource(learn.slideInfo);
  pane('learn'); drawDue(); checkAI();
  const want = location.hash.slice(1);
  await open(ALL.some(l => l.id === want) ? want : ALL.some(l => l.id === P.last) ? P.last : ALL[0].id, false);
  document.body.classList.add('ready');
  if (!P.seen) welcome();
}
const tabs = new BroadcastChannel('rl-study');                 // 두 탭이 같은 진도 파일을 번갈아 덮어쓰는 일을 막는다
tabs.onmessage = e => { if (e.data === 'hello') tabs.postMessage('here'); else toast('다른 탭에서도 열려 있습니다. 진도가 섞이지 않도록 한 탭만 사용해 주세요.'); };
tabs.postMessage('hello');
start().catch(e => { console.error(e); toast('화면을 준비하지 못했습니다. 서버 창이 열려 있는지 확인하고 새로 고쳐 주세요.'); });
