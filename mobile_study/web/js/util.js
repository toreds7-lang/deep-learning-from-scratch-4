// 공용 도구: DOM 만들기, 파일 읽기, 학습 기록 저장, 앱(안드로이드) 연결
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

let toastT;
export function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2800);
}

export const hideToast = () => { clearTimeout(toastT); $('#toast').hidden = true; };

/* ───────── 안드로이드 껍데기 (PC 브라우저에서 열면 없다) ───────── */
const N = window.Native;
export const native = { immersive: on => N?.setImmersive(on), rotate: how => N?.rotate(how), has: !!N };

/* ───────── 학습 기록: 이 휴대폰에만 저장 ───────── */
const KEY = 'rl-study';
const blank = () => ({ seen: false, last: null, lessons: {}, review: {}, decks: {}, text: 560, h: {} });
export const P = blank();
try { Object.assign(P, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* 처음 실행 */ }
let saveT;
const flush = () => { clearTimeout(saveT); saveT = 0; localStorage.setItem(KEY, JSON.stringify(P)); };
export function save() { if (!saveT) saveT = setTimeout(flush, 250); }
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
export function resetProgress() { const keep = { seen: true, text: P.text, h: P.h }; for (const k of Object.keys(P)) delete P[k]; Object.assign(P, blank(), keep); flush(); }
export const lessonP = id => (P.lessons[id] ||= { done: {}, solved: {}, slides: [], terms: [], nodes: [] });

export const STEPS = [['slides', '슬라이드'], ['eq', '수식·코드'], ['flow', '플로차트'], ['practice', '연습']];
export const doneCount = id => STEPS.filter(([k]) => P.lessons[id]?.done[k]).length;

/* ───────── 간격 반복 복습 ───────── */
const GAPS = [1, 3, 7, 14];
const DAY = 864e5;
const startOfDay = t => new Date(t).setHours(4, 0, 0, 0);
export const dueItems = () => Object.entries(P.review).filter(([, r]) => r.due <= Date.now()).map(([k]) => k);
export function reviewMiss(key) { P.review[key] = { box: 0, due: startOfDay(Date.now() + DAY) }; save(); }
export function reviewHit(key) {
  const r = P.review[key]; if (!r) return;
  if (r.due > Date.now()) return;                       // 아직 때가 아니면 상자를 올리지 않는다
  r.box += 1;
  if (r.box >= GAPS.length) delete P.review[key]; else r.due = startOfDay(Date.now() + GAPS[r.box] * DAY);
  save();
}

/* ───────── 작은 이벤트 버스 ───────── */
const subs = {};
export const on = (ev, fn) => { (subs[ev] ||= []).push(fn); };
export const emit = (ev, data) => { for (const f of subs[ev] || []) f(data); };
