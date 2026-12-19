// 모든 슬라이드를 앱 안에서 한 장씩 열어 본다: 스크립트 오류, 없는 파일, 화면 밖으로 넘친 요소
// node tests/slides.mjs [--only ch01] [--shots 폴더]      세로 360 · 세로 412 · 가로를 차례로 검사한다
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { phone } from './phone.mjs';

const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : ''; };
const only = arg('only'), shots = arg('shots');
const files = readdirSync(fileURLToPath(new URL('../www/slides/', import.meta.url))).filter(f => /^(ch\d\d|bridge).*html$/.test(f) && f.startsWith(only));
const VIEWS = [{ name: 'read', w: 360, h: 780, shot: true }, { name: 'wide', w: 412, h: 891 }, { name: 'stage', w: 832, h: 384, shot: true }];
const jobs = VIEWS.flatMap(v => files.map(f => ({ ...v, f })));
let bad = 0, seen = 0;

async function check(p, { name, w, h, shot, f }) {
  const out = [], stage = name === 'stage';
  p.errors.length = p.missing.length = 0;
  await p.size(w, h); await p.open();
  await p.js(`document.querySelector('.sheet .primary')?.click(); App.nav({ s: 'deck', file: '${f}', n: 1 }); window.W = () => document.querySelector('#deck').contentWindow;`);
  await p.until(`W().MDeck && W().document.documentElement.classList.contains('booted') && W().location.pathname.endsWith('${f}')`);
  await p.js(`await W().document.fonts.ready`);
  const { total, mode } = await p.js(`return W().MDeck.state()`);
  if (mode !== (stage ? 'stage' : 'read')) out.push('보기 방식이 다름: ' + mode);
  for (let n = 1; n <= total; n++, seen++) {
    const r = await p.js(`const w = W(), d = w.document; w.MDeck.go(${n});
      await Promise.all([...d.querySelectorAll('.slide.active img')].map(i => i.decode().catch(() => {})));
      d.getAnimations().forEach(a => { try { a.finish(); } catch {} });
      ${stage ? `d.querySelectorAll('.slide.active .frag').forEach(f => f.classList.add('visible'));` : ''}
      return { o: w.MDeck.overflow(), h: d.documentElement.scrollHeight, iw: w.innerWidth, frame: document.querySelector('#deck').clientHeight }`);
    if (r.iw !== w) out.push(`${n}: 화면 폭이 ${r.iw}`);
    if (r.o.length) out.push(`${n}: 넘침 ${r.o.slice(0, 4).join(' | ')}`);
    if (shots && shot) {
      if (!stage) await p.size(w, Math.max(h, r.h + h - r.frame));
      await p.shot(`${shots}/${name}_${f.slice(0, 4)}_${String(n).padStart(2, '0')}.png`);
      if (!stage) { await p.size(w, h); await p.until(`innerHeight === ${h} && W().document.documentElement.style.getPropertyValue('--vh') === W().innerHeight * 560 / W().document.documentElement.clientWidth + 'px'`); }
    }
  }
  out.push(...p.errors.map(e => '오류: ' + e), ...p.missing.map(m => '없는 파일: ' + m));
  bad += out.length;
  console.log(`${name.padEnd(5)} ${f} ${total}장 ${out.length ? '\n  ' + out.join('\n  ') : '정상'}`);
}
async function worker(slot) {
  const p = await phone({ slot });
  try { for (let j; (j = jobs.shift());) await check(p, j); } finally { await p.close(); }
}
await Promise.all(Array.from({ length: Math.min(4, Math.max(1, availableParallelism() >> 1), jobs.length) }, (_, i) => worker(i + 1)));
console.log(bad ? `문제 ${bad}건` : `모두 정상 · ${seen}번 확인`);
process.exitCode = bad ? 1 : 0;
