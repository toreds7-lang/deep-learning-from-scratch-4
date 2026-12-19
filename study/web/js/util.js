// 공용 도구: DOM 만들기, 서버 호출, 학습 기록 저장
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function h(tag, attrs, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'class') el.className += ' ' + v;
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false));
  return el;
}
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' → ' + r.status);
  return r.json();
}
export const postJSON = (url, body, opt) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), ...opt });

let toastT;
export function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200);
}

export function hash(s) { let a = 5381; for (let i = 0; i < s.length; i++) a = ((a << 5) + a + s.charCodeAt(i)) | 0; return (a >>> 0).toString(36); }

/* ───────── 학습 기록: study/data/progress.json 에 저장 ───────── */
export const P = { last: null, seen: false, model: 'sonnet', lessons: {}, review: {}, notes: [], predictions: {}, chats: {} };
let saveT, dirty = false;
export async function loadProgress() { Object.assign(P, await getJSON('/api/progress')); }   // 실패하면 시작을 멈춘다. 빈 기록으로 덮어쓰지 않기 위해서다
const flush = () => { if (!dirty) return; dirty = false; postJSON('/api/progress', P, { keepalive: JSON.stringify(P).length < 60000 }).catch(() => { dirty = true; }); };
export function save() { dirty = true; clearTimeout(saveT); saveT = setTimeout(flush, 500); }
addEventListener('pagehide', flush);
export const lessonP = id => (P.lessons[id] ||= { done: {}, solved: {}, slides: [], terms: [] });

export const STEPS = [
  ['slides', '슬라이드'], ['eq', '수식 ↔ 코드'], ['flow', '플로차트'], ['predict', '실행 예측'], ['practice', '연습'], ['teach', '설명하기'],
];

/* ───────── 간격 반복 복습 ───────── */
const GAPS = [1, 3, 7, 14];
const DAY = 864e5;
export const dueItems = () => Object.entries(P.review).filter(([, r]) => r.due <= Date.now()).map(([k]) => k);
export function reviewMiss(key) { P.review[key] = { box: 0, due: startOfDay(Date.now() + DAY) }; save(); }
export function reviewHit(key) {
  const r = P.review[key]; if (!r) return;
  if (r.due > Date.now()) return;                       // 아직 때가 아니면 상자를 올리지 않는다
  r.box += 1;
  if (r.box >= GAPS.length) delete P.review[key]; else r.due = startOfDay(Date.now() + GAPS[r.box] * DAY);
  save();
}
const startOfDay = t => new Date(t).setHours(4, 0, 0, 0);

/* ───────── 작은 이벤트 버스 ───────── */
const subs = {};
export const on = (ev, fn) => { (subs[ev] ||= []).push(fn); };
export const emit = (ev, data) => { for (const f of subs[ev] || []) f(data); };
