// 시작점: 홈(학습 · 슬라이드 · 복습), 레슨과 슬라이드 열기, 가로 보기, 뒤로 가기, 설정
import { $, $$, h, on, emit, P, STEPS, save, getJSON, toast, hideToast, dueItems, doneCount, resetProgress, native } from './util.js';
import { pauseReplay, openLesson as openCode } from './code.js';
import * as learn from './learn.js';

let CH = [], ALL = [], DECKS = [], PARTS = [], VER = {};
const cache = {};
const loadLesson = async id => (cache[id] ||= await getJSON('/data/lessons/' + id.replaceAll('/', '_') + '.json'));
const deckOf = file => DECKS.find(d => d.file === file);

/* ───────── 화면 이동: 안드로이드의 뒤로 가기에 맞춘 작은 스택 ───────── */
let here = { s: 'home', tab: 'learn' };                         // {s:'home',tab} | {s:'lesson',id} | {s:'deck',file,n}
const stack = [];
const same = (a, b) => a.s === b.s && a.id === b.id && a.file === b.file;
function nav(to, push = true) {
  if (push && !same(here, to)) stack.push(here);
  here = to;
  return render();
}
async function render() {
  closeOverlay(); pauseReplay(); hideToast();
  if (here.s === 'home') showHome(); else if (here.s === 'lesson') await showLesson(here.id, here.step); else showDeck(here.file, here.n);
  P.last = here.s === 'home' ? P.last : here; save();
  orient();
}
window.appBack = () => {                                        // 안드로이드가 부른다. false 를 돌려주면 앱이 뒤로 물러난다
  if (!$('#overlay').hidden) { closeOverlay(); return true; }
  if (forced) { force(false); return true; }
  if (here.s === 'lesson' && learn.exitBug()) return true;
  if (stack.length) { here = stack.pop(); render(); return true; }
  if (here.s !== 'home' || here.tab !== 'learn') { here = { s: 'home', tab: 'learn' }; render(); return true; }
  return false;
};
$('#btn-back').addEventListener('click', () => { if (!appBack()) nav({ s: 'home', tab: 'learn' }, false); });

/* ───────── 홈 ───────── */
const TABS = [['learn', '학습'], ['decks', '슬라이드'], ['review', '복습']];
function showHome() {
  document.body.dataset.screen = 'home'; $('#home').hidden = false; $('#work').hidden = true;
  $('#deck').contentWindow?.MDeck?.allow(null);
  drawNav();
  const box = $('#homebody');
  box.replaceChildren(...{ learn: homeLearn, decks: homeDecks, review: homeReview }[here.tab]());
  box.scrollTop = here.y || 0;
}
$('#homebody').addEventListener('scroll', e => { if (here.s === 'home') here.y = e.target.scrollTop; }, { passive: true });
function drawNav() {
  const due = dueItems().length;
  $('#nav').replaceChildren(...TABS.map(([k, n]) => h('button', { 'aria-current': here.tab === k ? 'page' : 'false', onclick: () => { here = { s: 'home', tab: k }; stack.length = 0; showHome(); } }, n, k === 'review' && due > 0 && h('b', {}, String(due)))));
}
on('review', () => { if (here.s === 'home') drawNav(); });
const head = (title, ...more) => h('header.hometop', {}, h('h1', {}, title), h('button.icon', { 'aria-label': '설정', onclick: showSettings }, '⚙'), ...more);
const bar = (a, b) => h('div.bar', { role: 'img', 'aria-label': `${b} 가운데 ${a}` }, h('i', { style: `width:${b ? a / b * 100 : 0}%` }));

function homeLearn() {
  const got = ALL.reduce((s, l) => s + doneCount(l.id), 0), total = ALL.length * STEPS.length, last = P.last;
  const at = last?.s === 'lesson' ? ALL.find(l => l.id === last.id) : null, dk = last?.s === 'deck' ? deckOf(last.file) : null;
  const go = at ? [at.ch, at.title, () => nav({ ...last })] : dk ? [dk.no ? dk.no + '장 슬라이드' : '슬라이드', `${dk.title} · ${P.decks[dk.file]?.n || 1}번`, () => nav({ s: 'deck', file: dk.file })] : ['1장', ALL[0].title, () => nav({ s: 'lesson', id: ALL[0].id })];
  const openNo = at?.no || (dk && dk.no) || '1';
  return [head('RL 스터디', h('p.sub', {}, '밑바닥부터 시작하는 딥러닝 4')),
    h('button.resume', { onclick: go[2] }, h('span', {}, at || dk ? '이어서 하기' : '시작하기'), h('b', {}, go[1]), h('em', {}, go[0])),
    h('div.total', {}, bar(got, total), h('span', {}, `${total}단계 중 ${got}단계 완료`)),
    ...CH.map(c => h('details.chap', { open: c.no === openNo }, h('summary', {}, h('b', {}, c.no), h('span', {}, c.title), h('em', {}, `${c.lessons.filter(l => doneCount(l.id) === STEPS.length).length}/${c.lessons.length}`)),
      c.lessons.map(l => h('button.les' + (doneCount(l.id) === STEPS.length ? '.full' : ''), { onclick: () => nav({ s: 'lesson', id: l.id }) }, h('b', {}, l.title), h('span.f', {}, l.file),
        h('span.pips', { role: 'img', 'aria-label': `4단계 가운데 ${doneCount(l.id)}단계 완료` }, STEPS.map(([k]) => h('i' + (P.lessons[l.id]?.done[k] ? '.on' : '')))))))),
  ];
}
function homeDecks() {
  const seen = f => P.decks[f]?.seen.length || 0;
  return [head('슬라이드'),
    ...DECKS.filter(d => d.no).map(d => h('button.deckcard', { onclick: () => nav({ s: 'deck', file: d.file }) }, h('b.no', {}, d.no), h('span.t', {}, d.title), h('span.d', {}, d.desc),
      h('span.m', {}, bar(seen(d.file), d.n), `${seen(d.file)}/${d.n}`, d.demos > 0 && h('span.tag.sage', {}, d.demos > 1 ? `데모 ${d.demos}` : '데모')))),
    ...DECKS.filter(d => !d.no).map(d => h('section.card', {}, h('h3', {}, d.title), h('p.muted', {}, d.desc),
      h('div.links', {}, d.links.map(([t, href]) => h('button.chip', { onclick: () => link(href) }, t))))),
    h('h2.sec', {}, '학습 순서'), ...PARTS.map(([t, p]) => h('section.card', {}, h('h3', {}, t), h('p.muted', {}, p))),
    h('h2.sec', {}, '책 목차'), h('p.muted', {}, '오른쪽 숫자는 책의 쪽 번호입니다.'),
    ...DECKS.filter(d => d.toc?.length).map(d => h('details.toc', {}, h('summary', {}, `${d.no}장 ${d.title}`), h('ul', {}, d.toc.map(([c, t, pg]) => h('li.' + c, {}, h('span', {}, t), h('i', {}, pg))))))];
}
function homeReview() {
  const items = dueItems(), waiting = Object.keys(P.review).length - items.length, box = h('div.review');
  if (!items.length) {
    const next = Math.min(...Object.values(P.review).map(r => r.due));
    box.append(h('section.card', {}, h('p', {}, waiting ? `오늘 복습할 문제가 없습니다. 예약된 문제 ${waiting}개 중 가장 빠른 것은 ${new Date(next).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}에 나옵니다.`
      : '아직 복습할 문제가 없습니다. 연습에서 틀린 문제가 하루, 3일, 7일, 14일 간격으로 여기에 다시 나옵니다.')));
    return [head('복습'), box];
  }
  let k = 0;
  const show = async () => {
    if (k >= items.length) { drawNav(); box.replaceChildren(h('section.card', {}, h('p', {}, `오늘 복습 ${items.length}문제를 마쳤습니다.`))); return; }
    const [id, q] = items[k].split('#'), i = +q.slice(1), skip = () => { delete P.review[items[k]]; save(); k++; return show(); };
    let l; try { l = await loadLesson(id); } catch { return skip(); }
    const next = h('button.btn', { onclick: () => { k++; show(); } }, '건너뛰기'), after = () => { next.textContent = k + 1 < items.length ? '다음 문제' : '마치기'; next.classList.add('primary'); };
    if (!{ q: l.quiz, b: l.blanks, g: l.bugs }[q[0]]?.[i]) return skip();     // 콘텐츠가 바뀌어 사라진 문제
    const card = q[0] === 'q' ? learn.quizItem(l, i, after) : q[0] === 'b' ? learn.blankCard(l, i, after)
      : h('article.card', {}, h('p', {}, h('b', {}, '버그 찾기: '), l.bugs[i].symptom), h('div.row', {}, h('button.btn.primary.small', { onclick: async () => { await nav({ s: 'lesson', id, step: 'practice' }); learn.startBug(i); } }, '코드에서 찾기')));
    queueMicrotask(() => learn.fitTex(box));
    box.replaceChildren(h('p.muted', {}, `${k + 1} / ${items.length} · ${l.title}`), card, h('div.row.foot', {}, h('button.btn', { onclick: () => nav({ s: 'lesson', id }) }, '레슨 열기'), next));
  };
  show();
  return [head('복습'), box];
}

/* ───────── 레슨 ───────── */
let L = null, slide = 1;
async function showLesson(id, step) {
  const i = ALL.findIndex(l => l.id === id);
  let l;
  try { l = await loadLesson(id); } catch { toast('레슨을 불러오지 못했습니다.'); return; }
  L = l; work(ALL[i].ch, l.title);
  $('#path').hidden = false;
  $('#btn-prev').hidden = $('#btn-next').hidden = false; $('#btn-prev').disabled = i === 0; $('#btn-next').disabled = i === ALL.length - 1;
  openCode(l); learn.openLesson(l, step || 'slides');
  const n = here.n && l.slides.includes(here.n) ? here.n : l.slides.find(x => !P.lessons[id].slides.includes(x)) || l.slides[0];
  openDeck(l.deck, n);
}
const hop = d => { const n = ALL[ALL.findIndex(l => l.id === L?.id) + d]; if (n) { here = { s: 'lesson', id: n.id }; render(); } };
$('#btn-prev').addEventListener('click', () => hop(-1));
$('#btn-next').addEventListener('click', () => hop(1));
on('next-lesson', () => hop(1));
on('tab', k => { hideToast(); if (here.s === 'lesson') { here.step = k; save(); } if (k !== 'slides' && forced) force(false); orient(); });
function work(crumb, title) {
  document.body.dataset.screen = 'work'; $('#home').hidden = true; $('#work').hidden = false;
  $('#crumb').textContent = crumb; $('#title').textContent = title;
}

/* ───────── 슬라이드 ───────── */
function showDeck(file, n) {
  const d = deckOf(file);
  L = null; work(d.no ? d.no + '장' : '비교', d.title);
  $('#path').hidden = true; $('#btn-prev').hidden = $('#btn-next').hidden = true;
  $('#stage').dataset.view = 'slides';
  openDeck(file, n || P.decks[file]?.n || 1);
}
const D = () => $('#deck').contentWindow?.MDeck;
const allowed = () => (here.s === 'lesson' ? L.slides : null);
let loaded = '';
function openDeck(file, n) {
  if (loaded === file && D()) { D().allow(allowed()); if (/^\d+$/.test(n)) { D().setMode(stageMode() ? 'stage' : 'read'); D().go(+n); return; } }
  loaded = file;
  const f = $('#deck');
  f.classList.add('loading');
  f.contentWindow.location.replace(`/slides/${file}?${Date.now() % 1e6}#${n}`);     // ?뒤 숫자: 같은 묶음의 다른 이름표로 갈 때도 새로 연다
}
window.DeckHost = {
  width: () => P.text, allowed, mode: () => (stageMode() ? 'stage' : 'read'), viewport: () => window.visualViewport,
  ready: () => { $('#deck').classList.remove('loading'); },
  changed(s) {
    slide = s.n;
    const p = P.decks[s.deck] ||= { n: 1, seen: [] };
    p.n = s.n; if (!p.seen.includes(s.n)) p.seen.push(s.n);
    here.n = s.n; save();
    if (here.s === 'lesson') learn.slideSeen(s.n);
    drawDeckbar();
  },
  edge(d) {
    if (d < 0) { toast('첫 슬라이드입니다.'); return; }
    if (here.s !== 'lesson') { toast('마지막 슬라이드입니다.'); return; }
    learn.markDone('slides'); learn.setTab('eq');
  },
  link, tap: () => { if (stageMode()) showStagebar(); },
};
function link(href) {
  const m = /([\w]+\.html)(?:#(\w+))?/.exec(href);
  if (!m) return;
  if (m[1] === 'index.html') { stack.length = 0; here = { s: 'home', tab: 'decks' }; render(); return; }
  if (here.s === 'deck' && here.file === m[1]) { here.n = m[2] || 1; openDeck(m[1], here.n); return; }
  nav({ s: 'deck', file: m[1], n: m[2] || 1 });
}
function drawDeckbar() {
  const list = allowed(), total = list ? list.length : D().state().total, at = list ? list.indexOf(slide) + 1 : slide;
  const last = list && at === total;
  $('#deckbar').replaceChildren(
    h('button.btn', { 'aria-label': '이전 슬라이드', disabled: at === 1, onclick: () => D().prev() }, '‹'),
    h('button.btn.pos', { 'aria-label': '슬라이드 목록', onclick: showList }, h('span', {}, `${at || '–'} / ${total}`), bar(at, total)),
    h('button.btn', { onclick: () => force(true) }, '가로로 보기'),
    last ? h('button.btn.primary', { onclick: () => DeckHost.edge(1) }, '수식으로 ›') : h('button.btn.primary', { 'aria-label': '다음 슬라이드', disabled: !list && at === total, onclick: () => D().next() }, '›'));
  if (!$('#stagebar').hidden) showStagebar();
}
function showList() {
  const titles = D().titles, list = allowed() || titles.map((_, i) => i + 1), seen = P.decks[loaded]?.seen || [];
  sheet(here.s === 'lesson' ? '이 레슨의 슬라이드' : '슬라이드 목록', h('div.list', {}, list.map(n => h('button' + (n === slide ? '.on' : seen.includes(n) ? '.seen' : ''), { onclick: () => { closeOverlay(); D().go(n); } }, h('i', {}, String(n)), titles[n - 1]))));
  $('.list .on')?.scrollIntoView({ block: 'center' });
}

/* ───────── 가로 보기: 휴대폰을 눕히거나 버튼을 누르면 원본 슬라이드를 꽉 채운다 ───────── */
let forced = false;
const land = () => screen.width > screen.height;
const onSlides = () => here.s === 'deck' || (here.s === 'lesson' && learn.current().tab === 'slides');
const stageMode = () => onSlides() && (land() || forced);
function force(v) { forced = v; native.rotate(v ? 'land' : 'auto'); orient(); }
function orient() {
  const st = stageMode();
  document.body.classList.toggle('land', land());
  if (document.body.classList.contains('stagemode') !== st) { document.body.classList.toggle('stagemode', st); native.immersive(st); $('#stagebar').hidden = true; if (st && !P.hintStage) { P.hintStage = 1; save(); toast('옆으로 밀면 다음 슬라이드, 한 번 누르면 메뉴가 나옵니다.'); } }
  D()?.setMode(st ? 'stage' : 'read');
}
addEventListener('resize', orient);
screen.orientation?.addEventListener('change', () => setTimeout(orient, 60));
let barT;
function showStagebar() {
  const b = $('#stagebar'), s = D().state();
  b.hidden = false;
  b.replaceChildren(h('button.btn', { onclick: () => { if (forced) force(false); else appBack(); } }, forced ? '세로로 보기' : '나가기'), h('button.btn', { onclick: showList }, `${s.n} / ${s.total}`), h('span.sp'), h('button.btn', { 'aria-label': '이전', onclick: () => D().prev() }, '‹'), h('button.btn.primary', { 'aria-label': '다음', onclick: () => D().next() }, '›'));
  clearTimeout(barT); barT = setTimeout(() => { b.hidden = true; }, 3500);
}

/* ───────── 덮개 창 · 설정 ───────── */
function sheet(title, ...body) {
  const o = $('#overlay');
  o.replaceChildren(h('div.sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('header', {}, h('h2', {}, title), h('button.icon', { 'aria-label': '닫기', onclick: closeOverlay }, '✕')), h('div.sbody', {}, body)));
  o.hidden = false;
}
function closeOverlay() { $('#overlay').hidden = true; $('#overlay').replaceChildren(); }
$('#overlay').addEventListener('click', e => { if (e.target.id === 'overlay') closeOverlay(); });
on('zoom', src => sheet('실행 결과 그림', h('div.zoom', {}, h('img', { src, alt: '실제 실행에서 그려진 그림' }))));

function showSettings() {
  const sizes = [[640, '작게'], [560, '보통'], [480, '크게']];
  const seg = h('div.seg', { role: 'radiogroup', 'aria-label': '슬라이드 글자 크기' }, sizes.map(([w, n]) => h('button', { role: 'radio', 'aria-checked': String(P.text === w), onclick: () => { P.text = w; save(); D()?.setWidth(w); showSettings(); } }, n)));
  const wipe = h('button.btn', { onclick: () => wipe.replaceWith(h('div.row', {}, h('span', {}, '모든 진도와 복습을 지울까요? 되돌릴 수 없습니다.'), h('button.btn.danger', { onclick: () => { resetProgress(); stack.length = 0; here = { s: 'home', tab: 'learn' }; render(); toast('진도를 지웠습니다.'); } }, '지우기'), h('button.btn', { onclick: showSettings }, '취소'))) }, '진도 처음부터 다시 시작');
  sheet('설정', h('h3', {}, '슬라이드 글자 크기'), seg, h('p.muted', {}, '세로로 볼 때만 적용됩니다.'),
    h('h3', {}, '진도'), h('p.muted', {}, '진도와 복습 일정은 이 휴대폰에만 저장됩니다. 앱을 지우면 함께 지워집니다.'), wipe,
    h('h3', {}, '앱 정보'), h('p.muted', {}, `버전 ${VER.name}. 인터넷을 쓰지 않습니다. 책의 그림은 사내 스터디용이니 앱 파일을 밖으로 공유하지 마세요.`));
}
function welcome() {
  P.seen = true; save();
  sheet('RL 스터디', h('p', {}, '레슨마다 네 단계를 순서대로 밟습니다.'),
    h('ol.steps', {}, [['슬라이드', '옆으로 밀어 넘깁니다. 휴대폰을 눕히면 원본 크기로 보입니다.'], ['수식·코드', '수식의 기호를 누르면 그 값을 계산하는 코드가 표시됩니다.'], ['플로차트', '코드를 한 줄씩 재생하며 상자와 변수 값이 바뀌는 것을 봅니다.'], ['연습', '빈칸, 버그, 개념 문제를 풉니다. 틀린 문제는 복습에 다시 나옵니다.']].map(([a, b]) => h('li', {}, h('b', {}, a), ' ', b))),
    h('button.btn.primary', { onclick: closeOverlay }, '시작하기'));
}

/* ───────── 시작 ───────── */
async function start() {
  let d;
  [CH, d, VER] = await Promise.all([getJSON('/data/curriculum.json'), getJSON('/data/decks.json'), getJSON('/data/version.json')]);
  DECKS = d.decks; PARTS = d.parts;
  ALL = CH.flatMap(c => c.lessons.map(l => ({ ...l, no: c.no, ch: c.no + '장' })));
  if (P.last && !(P.last.s === 'lesson' ? ALL.some(l => l.id === P.last.id) : deckOf(P.last.file))) P.last = null;
  await render();
  document.body.classList.add('ready');
  if (!P.seen) welcome();
  window.App = { nav, learn, p: P, decks: DECKS, lessons: ALL };      // 자동 검사에서 쓴다
}
start().catch(e => { console.error(e); toast('화면을 준비하지 못했습니다. 앱을 다시 열어 주세요.'); });
