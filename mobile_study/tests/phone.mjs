// 검사용: 헤드리스 Chrome 을 휴대폰 크기의 터치 화면으로 띄운다. 추가 패키지는 필요 없다 (Node 22 이상)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const WWW = fileURLToPath(new URL('../www/', import.meta.url));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2' };
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(p => p && existsSync(p));

export async function phone({ w = 360, h = 780, slot = 0 } = {}) {      // 동시에 여러 개를 띄울 때는 slot 을 다르게
  const missing = [];
  const srv = createServer(async (q, r) => {
    const p = decodeURIComponent(q.url.split('?')[0]);
    try { const b = await readFile(join(WWW, normalize(p === '/' ? '/index.html' : p))); r.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'text/html' }); r.end(b); } catch { if (p !== '/favicon.ico') missing.push(p); r.writeHead(404); r.end(); }
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${srv.address().port}/`, dir = join(tmpdir(), 'rl-phone-' + slot);
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--hide-scrollbars', '--disable-gpu', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsURL = await new Promise((ok, no) => { let s = ''; proc.stderr.on('data', d => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) ok(m[0]); }); proc.on('exit', () => no(new Error('Chrome 이 시작되지 않았습니다.\n' + s))); });
  const ws = new WebSocket(wsURL); await new Promise(ok => { ws.onopen = ok; });
  let n = 0, sid; const wait = new Map(), errors = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { const [ok, no] = wait.get(m.id); wait.delete(m.id); m.error ? no(new Error(JSON.stringify(m.error))) : ok(m.result); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.description || a.value).join(' '));
  };
  const raw = (method, params = {}, s = sid) => new Promise((ok, no) => { wait.set(++n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params, sessionId: s })); });
  const { browserContextId } = await raw('Target.createBrowserContext', {}, undefined);
  const { targetId } = await raw('Target.createTarget', { url: 'about:blank', browserContextId }, undefined);
  sid = (await raw('Target.attachToTarget', { targetId, flatten: true }, undefined)).sessionId;
  await raw('Runtime.enable'); await raw('Page.enable'); await raw('Emulation.setTouchEmulationEnabled', { enabled: true });
  const P = {
    base, errors, missing,
    size: (w, h) => raw('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true, screenWidth: w, screenHeight: h, screenOrientation: w > h ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } }),
    async js(code) {
      const r = await raw('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async until(expr, ms = 15000) { const t = Date.now(); while (!(await P.js(`try{return !!(${expr})}catch{return false}`))) { if (Date.now() - t > ms) throw new Error('시간 초과: ' + expr); await new Promise(r => setTimeout(r, 40)); } },
    async open(path = '') { await raw('Page.navigate', { url: base + path }); await P.until(`document.body.classList.contains('ready')`); },
    touch: (type, x, y) => raw('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }),
    async tap(x, y) { await raw('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await raw('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); },
    async swipe(x0, y0, x1, y1) {
      await raw('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
      for (let k = 1; k <= 8; k++) await raw('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * k / 8, y: y0 + (y1 - y0) * k / 8 }] });
      await raw('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await new Promise(r => setTimeout(r, 350));     // 미는 힘이 남아 있을 때 누르면 '멈춤'으로 처리된다
    },
    async shot(file) { const r = await raw('Page.captureScreenshot', { format: 'png' }); writeFileSync(file, Buffer.from(r.data, 'base64')); },
    async close() { ws.close(); proc.kill(); srv.close(); await new Promise(ok => { proc.exitCode !== null ? ok() : proc.on('exit', ok); }); },
  };
  await P.size(w, h);
  return P;
}
