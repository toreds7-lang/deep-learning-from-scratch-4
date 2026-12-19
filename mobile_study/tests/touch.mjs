// 손가락과 휴대폰 동작: 밀기, 뒤로 가기, 눕히기, 앱 다시 열기, 복습 일정, 데모 누르기
// node tests/touch.mjs [--shots 폴더]
import { phone } from './phone.mjs';

const i = process.argv.indexOf('--shots'), shots = i > 0 ? process.argv[i + 1] : '';
const p = await phone({ slot: 5 });
let bad = 0, n = 0;
const ok = (what, pass, got) => { n++; if (!pass) { bad++; console.log('✗ ' + what + (got === undefined ? '' : ' → ' + JSON.stringify(got))); } };
const shot = name => (shots ? p.shot(`${shots}/${name}.png`) : null);
const deck = () => p.js(`const w = document.querySelector('#deck').contentWindow; return w.MDeck.state()`);
const deckReady = (file, n) => p.until(`(w => w.MDeck && w.document.documentElement.classList.contains('booted') && w.MDeck.state().deck === '${file}' ${n ? `&& w.MDeck.state().n === ${n}` : ''})(document.querySelector('#deck').contentWindow)`);
const at = async sel => p.js(`const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`);
const inDeck = async sel => p.js(`await Promise.all(document.querySelector('#deck').contentDocument.getAnimations().map(a => a.finished.catch(() => {}))); const f = document.querySelector('#deck'), o = f.getBoundingClientRect(), e = f.contentDocument.querySelector(${JSON.stringify('.slide.active ' + sel)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [o.x + r.x + r.width / 2, o.y + r.y + r.height / 2]`);
const tap = async sel => p.tap(...await at(sel));
const screen = () => p.js(`return { s: document.body.dataset.screen, tab: document.querySelector('#nav [aria-current=page]')?.textContent, title: document.querySelector('#title').textContent }`);
const back = () => p.js(`return appBack()`);
const day = 864e5;

try {
  /* 첫 실행 안내와 홈 */
  await p.open();
  ok('첫 실행 안내', await p.js(`return !!document.querySelector('.sheet ol.steps')`));
  await tap('.sheet .primary');
  ok('안내 닫기', await p.js(`return document.querySelector('#overlay').hidden`));
  await tap('.resume');
  await p.until(`document.body.dataset.screen === 'work'`);
  const first = await p.js(`return App.lessons[0]`);
  ok('시작하기 → 첫 레슨', (await screen()).title === first.title, await screen());

  /* 뒤로 가기: 레슨 → 홈 → 앱 밖으로 */
  ok('뒤로: 레슨에서 홈', await back() === true && (await screen()).s === 'home', await screen());
  ok('뒤로: 홈에서는 앱이 물러난다', await back() === false);

  /* 슬라이드 밀기 */
  await p.js(`App.nav({ s: 'deck', file: 'ch03_bellman.html', n: 6 })`); await deckReady('ch03_bellman.html', 6);
  await p.swipe(300, 600, 60, 600); await deckReady('ch03_bellman.html', 7);
  await p.swipe(60, 600, 300, 600); await deckReady('ch03_bellman.html', 6);
  const eq = await inDeck('.eq .sx.more');
  await p.swipe(eq[0] + 120, eq[1], eq[0] - 120, eq[1]); await new Promise(r => setTimeout(r, 400));
  ok('긴 수식 위에서 밀면 수식만 움직인다', (await deck()).n === 6 && await p.js(`return document.querySelector('#deck').contentDocument.querySelector('.slide.active .eq .sx.more').scrollLeft > 20`), await deck());
  await p.js(`App.nav({ s: 'deck', file: 'ch01_bandit.html', n: 4 })`); await deckReady('ch01_bandit.html', 4);
  const y0 = await p.js(`return document.querySelector('#deck').contentWindow.scrollY`);
  await p.swipe(180, 600, 185, 250); await new Promise(r => setTimeout(r, 400));
  ok('위아래로 밀면 읽기만 한다', (await deck()).n === 4 && await p.js(`return document.querySelector('#deck').contentWindow.scrollY > ${y0} + 50`));
  await p.swipe(60, 400, 300, 400); await deckReady('ch01_bandit.html', 3);
  await p.js(`document.querySelector('#deck').contentWindow.MDeck.go(1)`);
  await p.swipe(60, 400, 300, 400);
  ok('첫 장에서 되밀면 안내', (await deck()).n === 1 && await p.js(`return !document.querySelector('#toast').hidden`));

  /* 슬라이드 안의 버튼: 비교 덱으로 가고, 뒤로 가면 돌아온다 */
  await p.js(`document.querySelector('#deck').contentWindow.MDeck.go(30)`);
  await p.tap(...await inDeck('a.btn-next.ghost')); await p.until(`document.querySelector('#title').textContent.includes('장과 장')`); await deckReady('bridge.html');
  ok('1장과 2장 비교로 이동', (await deck()).n === 4, await deck());
  await back(); await deckReady('ch01_bandit.html', 30);
  await p.tap(...await inDeck('a.btn-next')); await deckReady('ch02_mdp.html', 1);
  await back(); await deckReady('ch01_bandit.html', 30);

  /* 데모: 손가락으로 누르면 실제로 돈다 */
  await p.js(`App.nav({ s: 'deck', file: 'ch06_td.html', n: 20 })`); await deckReady('ch06_td.html', 20);
  const btn = t => p.js(`const d = document.querySelector('#deck').contentDocument; [...d.querySelectorAll('.slide.active [data-demo] button')].find(b => b.textContent.includes('${t}')).id = 'x${t.replace(/\W/g, '')}'`);
  const stat = () => p.js(`return document.querySelector('#deck').contentDocument.querySelector('.slide.active .stat b').textContent`);
  await btn('+1000'); await p.tap(...await inDeck('#x1000')); await new Promise(r => setTimeout(r, 300));
  ok('6장 데모 1000 에피소드', (await stat()).replace(/\D/g, '') === '1000', await stat());
  await shot('demo_q');

  /* 눕히기: 원본 슬라이드가 꽉 차고, 다시 세우면 같은 장으로 돌아온다 */
  await p.size(780, 360); await p.until(`document.body.classList.contains('stagemode') && document.querySelector('#deck').contentWindow.MDeck.state().mode === 'stage'`);
  const full = await p.js(`const r = document.querySelector('#deck').getBoundingClientRect(); return [r.width, r.height]`);
  ok('눕히면 꽉 찬다', full[0] === 780 && full[1] === 360, full);
  await shot('stage_demo');
  await p.swipe(700, 340, 500, 340); await deckReady('ch06_td.html', 21);
  await p.tap(400, 200); await p.until(`!document.querySelector('#stagebar').hidden`); await shot('stage_bar');
  await p.size(360, 780); await p.until(`!document.body.classList.contains('stagemode') && document.querySelector('#deck').contentWindow.MDeck.state().mode === 'read'`);
  ok('다시 세우면 같은 장', (await deck()).n === 21, await deck());

  /* 자동 회전이 꺼져 있어도 버튼으로 가로 보기, 뒤로 가기로 나온다 */
  await p.js(`[...document.querySelectorAll('#deckbar .btn')].find(b => b.textContent === '가로로 보기').click()`);
  ok('가로로 보기 버튼', (await deck()).mode === 'stage');
  ok('뒤로 → 세로로', await back() === true && (await deck()).mode === 'read' && (await screen()).s === 'work');

  /* 레슨을 눕혀서 보기 */
  await p.js(`await App.nav({ s: 'lesson', id: 'ch06/q_learning' }); App.learn.setTab('eq')`);
  await p.size(780, 360); await p.until(`document.body.classList.contains('land')`); await new Promise(r => setTimeout(r, 200));
  for (const t of ['eq', 'flow', 'practice']) {
    await p.js(`App.learn.setTab('${t}')`); if (t === 'flow') await p.until(`document.querySelector('#v-flow svg')`);
    await new Promise(r => setTimeout(r, 300)); await shot('land_' + t);
    const panes = await p.js(`return ['#main', '#codepane', '#replay'].map(s => document.querySelector(s)).filter(e => e.offsetParent !== null).map(e => { const r = e.getBoundingClientRect(); return [e.id, Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; })`);
    const apart = (a, b) => a[3] <= b[1] || b[3] <= a[1] || a[4] <= b[2] || b[4] <= a[2];
    ok('가로 ' + t + ': 칸이 화면 안에서 겹치지 않는다', panes.length === { eq: 2, flow: 3, practice: 1 }[t] && panes.every(r => r[1] >= 0 && r[3] <= 780 && r[4] <= 360 && r[3] - r[1] >= 380 && r[4] - r[2] >= 90) && panes.every((a, i) => panes.slice(i + 1).every(b => apart(a, b))), panes);
  }
  await p.size(360, 780); await p.until(`!document.body.classList.contains('land')`);

  /* 위아래 크기 조절 손잡이 */
  await p.js(`App.learn.setTab('eq')`);
  const h0 = await p.js(`return document.querySelector('#codepane').clientHeight`), g = await at('#handle');
  await p.swipe(g[0], g[1], g[0], g[1] - 150); await new Promise(r => setTimeout(r, 100));
  const h1 = await p.js(`return document.querySelector('#codepane').clientHeight`);
  ok('손잡이로 코드 창 키우기', h1 - h0 > 100, [h0, h1]);

  /* 틀린 문제 → 내일 복습 → 맞히면 간격이 늘어난다 */
  await p.js(`App.learn.setTab('practice')`);
  const wrong = await p.js(`const q = document.querySelector('#v-practice .quiz'), l = await (await fetch('/data/lessons/ch06_q_learning.json')).json(); q.querySelectorAll('.choice')[l.quiz[0].answer ? 0 : 1].click(); return App.p.review['ch06/q_learning#q0']`);
  ok('틀리면 복습 예약', wrong?.box === 0 && wrong.due > Date.now() && wrong.due <= Date.now() + 1.2 * day, wrong);
  await p.js(`App.nav({ s: 'home', tab: 'review' })`);
  ok('아직 때가 아니면 나오지 않는다', await p.js(`return document.querySelector('.review').textContent.includes('오늘 복습할 문제가 없습니다')`));
  await shot('review_wait');
  await p.js(`App.p.review['ch06/q_learning#q0'].due = Date.now() - 1; App.p.review['ch06/q_learning#b0'] = { box: 0, due: Date.now() - 1 }; App.p.review['ch06/q_learning#g0'] = { box: 0, due: Date.now() - 1 }; App.nav({ s: 'home', tab: 'review' })`);
  await p.until(`document.querySelector('.review .quiz')`); await new Promise(r => setTimeout(r, 100)); await shot('review');
  ok('복습 개수 표시', await p.js(`return document.querySelector('#nav b')?.textContent`) === '3');
  const hit = await p.js(`const l = await (await fetch('/data/lessons/ch06_q_learning.json')).json(); document.querySelectorAll('.review .choice')[l.quiz[0].answer].click(); return App.p.review['ch06/q_learning#q0']`);
  ok('맞히면 3일 뒤로', hit?.box === 1 && hit.due > Date.now() + 2 * day, hit);
  await p.js(`document.querySelector('.review .foot .primary').click()`); await p.until(`document.querySelector('.review form.blank')`); await shot('review_blank');
  await p.js(`[...document.querySelectorAll('.review .foot .btn')].at(-1).click()`); await p.until(`document.querySelector('.review .card')?.textContent.includes('버그 찾기')`);
  await tap('.review .card .primary'); await p.until(`!document.querySelector('#v-bug').hidden`);
  ok('복습에서 버그 찾기로', (await screen()).s === 'work'); await shot('review_bug');
  ok('뒤로: 버그 → 연습', await back() === true && await p.js(`return !document.querySelector('#v-practice').hidden`));
  ok('뒤로: 연습 → 복습', await back() === true && (await screen()).tab?.startsWith('복습'), await screen());

  /* 앱을 껐다 켜도 진도가 남는다 */
  await p.js(`App.nav({ s: 'lesson', id: 'ch06/q_learning' }); await new Promise(r => setTimeout(r, 400))`);
  const before = await p.js(`return JSON.stringify(App.p.lessons)`);
  await p.open();
  ok('다시 열면 진도가 그대로', await p.js(`return JSON.stringify(App.p.lessons)`) === before);
  ok('안내는 한 번만', await p.js(`return document.querySelector('#overlay').hidden`));
  ok('이어서 하기', await p.js(`return document.querySelector('.resume').textContent`).then(t => t.includes('이어서') && t.includes('Q 러닝')), await p.js(`return document.querySelector('.resume').textContent`));
  await shot('home_resume');

  /* 설정: 글자 크기와 초기화 */
  await tap('.hometop .icon'); await shot('settings');
  await p.js(`[...document.querySelectorAll('.sheet .seg button')].find(b => b.textContent === '크게').click()`);
  ok('글자 크기 저장', await p.js(`return App.p.text`) === 480);
  await p.js(`[...document.querySelectorAll('.sheet .btn')].find(b => b.textContent.includes('처음부터')).click()`);
  ok('지우기 전에 묻는다', await p.js(`return !!document.querySelector('.sheet .danger') && Object.keys(App.p.lessons).length > 0`));
  await p.js(`document.querySelector('.sheet .danger').click()`);
  ok('초기화', await p.js(`return Object.keys(App.p.lessons).length === 0 && App.p.text === 480`));
  await p.js(`App.nav({ s: 'deck', file: 'ch01_bandit.html', n: 9 })`); await deckReady('ch01_bandit.html', 9); await new Promise(r => setTimeout(r, 300)); await shot('big_text');

  ok('스크립트 오류 없음', !p.errors.length, p.errors); ok('없는 파일 없음', !p.missing.length, p.missing);
} catch (e) { bad++; console.log('✗ 중단: ' + e.message); await shot('stopped'); } finally { await p.close(); }
console.log(bad ? `문제 ${bad}건 (${n}개 확인)` : `모두 정상 · ${n}개 확인`);
process.exitCode = bad ? 1 : 0;
