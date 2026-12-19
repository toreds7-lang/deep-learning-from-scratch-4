"use strict";
/* 오목 토너먼트 화면.
   서버는 경기를 미리 계산하고, 이 화면은 그 기록을 대회처럼 한 수씩 보여 줍니다.
   한 라운드의 경기를 작은 판으로 모아 보다가, 하나를 골라 크게 볼 수 있습니다.
   아직 보여 주지 않은 경기의 결과는 어디에도 표시하지 않습니다.
   window.RECORDED가 있으면 서버 없이 기록만 다시 보는 파일입니다. */

const $ = (sel, el = document) => el.querySelector(sel);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const half = n => Number.isInteger(n) ? String(n) : n.toFixed(1);
const RECORDED = window.RECORDED || null;
const SIZE = 9;

let S = null;                 // 서버가 보낸 상태
let tab = null;
const opened = new Set();     // 자세히 보기를 펼친 참가자
const setup = { games: 6, seeding: "check", third: true };

/* 내용이 바뀐 곳만 다시 그립니다. 누르던 버튼의 초점도 유지합니다. */
function paint(el, html) {
  if (el._html === html) return false;
  const key = el.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const scrolls = [...el.querySelectorAll("[data-scroll]")].map(x => [x.dataset.scroll, x.scrollTop, x.scrollLeft]);
  el._html = html;
  el.innerHTML = html;
  if (key) el.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  for (const [k, top, left] of scrolls) {
    const x = el.querySelector(`[data-scroll="${k}"]`);
    if (x) { x.scrollTop = top; x.scrollLeft = left; }
  }
  return true;
}

let toastTimer;
function toast(text) {
  const el = $("#toast");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4500);
}

async function post(path, body) {
  const raw = body instanceof Blob;
  try {
    const res = await fetch(path, { method: "POST", headers: { "X-Gomoku": "1" }, body: raw ? body : JSON.stringify(body || {}) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  } catch (e) {
    toast(e instanceof TypeError ? "서버와 연결이 끊겼습니다. 검은 창이 켜져 있는지 확인하세요." : e.message);
    return null;
  }
}

/* ───────── 대회 정보 ───────── */
const T = () => S?.tournament;
const match = id => T().matches[id];
const player = id => T().players[id];
const show = { seen: new Set(), phase: "idle", playing: false, live: false, speed: 1, mode: "grid", size: null, scope: "" };
/* 화면에서 함께 움직이는 판들. 판마다 { mid 경기, g 몇째 판, ply 보여 준 수, ended, phase, rest 다음 변화까지 남은 시간, only 이 판만 } */
let tiles = [];
let view = null;              // 크게 보는 판. null이면 모아 보기
const pool = new Map();       // 진행 중인 경기의 판. 다시 보기를 다녀와도 보던 곳에서 이어집니다
const showKey = () => `gomoku-show-${T().id}`;
const shown = id => match(id).by === "bye" || show.seen.has(id);
const finished = () => !!T() && T().order.every(shown) && T().ranking.length > 0;
const allDone = () => !!T() && Object.values(T().matches).every(m => m.status === "done");
const settled = t => t.phase === "matchEnd" || t.phase === "done";

function reveal(ids) {
  for (const id of ids) show.seen.add(id);
  localStorage.setItem(showKey(), JSON.stringify([...show.seen]));
}

/* 이번에 보여 줄 경기. 모아 보기에서는 같은 라운드의 경기를 함께 보여 줍니다. */
function stage() {
  const next = T().order.find(id => !shown(id));
  if (!next || show.mode === "one") return next ? [next] : [];
  return T().order.filter(id => match(id).name === match(next).name && (!shown(id) || pool.has(id)));
}

/* 앞 경기를 공개한 뒤에만 다음 경기의 선수 이름을 보여 줍니다. */
function known(m, side) {
  if (!m.from) return m[side] && player(m[side]);
  return shown(m.from["ab".indexOf(side)]) && m[side] ? player(m[side]) : null;
}

function matchTitle(m) {
  const peers = T().order.filter(id => match(id).name === m.name);
  return peers.length > 1 ? `${m.name} ${peers.indexOf(m.id) + 1}경기` : m.name;
}

const BY = {
  extra: "연장 끝에 승리",
  moves: "점수가 같아, 더 적은 수로 이긴 쪽이 올라갑니다",
  seed: "점수와 수가 모두 같아, 시드가 높은 쪽이 올라갑니다",
};
const BY_SHORT = { extra: "연장 승리", moves: "동점, 더 적은 수로 승리", seed: "동점, 높은 시드 승리" };

/* ───────── 화면 전환 ───────── */
function go(name) {
  tab = name;
  for (const el of document.querySelectorAll("main > section")) el.hidden = el.id !== name;
  for (const b of document.querySelectorAll("nav button")) {
    b.toggleAttribute("aria-current", b.dataset.tab === name);
    if (b.dataset.tab === name) b.setAttribute("aria-current", "page");
  }
  history.replaceState(null, "", "#/" + name);
  render();
}

function render() {
  if (!S) return;
  const nav = t => $(`nav [data-tab="${t}"]`);
  nav("people").hidden = !!RECORDED;
  nav("draw").disabled = !T();
  nav("game").disabled = !T() || !tiles.length && (show.playing || !show.seen.size);
  nav("rank").disabled = !finished();
  if ((tab === "draw" && !T()) || (tab === "game" && !tiles.length) || (tab === "rank" && !finished()))
    return go(T() ? "draw" : "people");
  renderStatus();
  ({ people: renderPeople, draw: renderDraw, game: renderGame, rank: renderRank })[tab]();
}

function renderStatus() {
  let text = "";
  if (!RECORDED) {
    const busy = S.entries.filter(e => ["queued", "running"].includes(e.status)).length;
    if (T() && !allDone()) {
      const real = T().order.map(match);
      text = `경기 계산 중 ${real.filter(m => m.status === "done").length}/${real.length}`;
    } else if (busy) text = `예선 진행 중, ${busy}명 남음`;
  } else text = `${T().id.slice(0, 10)} 대회 기록`;
  $("#status").textContent = text;
  $(".top [data-do=reset]").hidden = !!RECORDED || !T() && !S.entries.length && !S.problems.length;
  const banner = $("#banner");
  banner.hidden = !S.error;
  banner.textContent = S.error ? `진행 프로그램에 오류가 났습니다. 프로그램을 다시 켜면 이어서 진행합니다.\n${S.error}` : "";
}

/* ───────── 참가자 ───────── */
function verdict(e) {
  if (e.status === "review") return ["warn", "코드 확인 필요"];
  if (e.status === "queued" || e.status === "running") return ["", e.progress || "대기 중"];
  if (e.status === "error") return ["bad", "실행 안 됨"];
  if (!e.weights) return ["warn", "weights.pt 없음"];
  if (e.twin === "기본 에이전트") return ["warn", "기본 에이전트 그대로"];
  if (e.check.vs.untrained < S.rules.learned) return ["warn", "학습 효과 불분명"];
  if (e.check.faults.length) return ["warn", `반칙패 ${e.check.faults.length}판`];
  return ["ok", "통과"];
}

const REASON = { illegal: "둘 수 없는 자리", timeout: "시간 초과", error: "실행 오류", start: "불러오기 실패" };

function details(e) {
  const out = [];
  if (e.notes.length) {
    out.push(`<p class="sub">${e.status === "review" ? "오목을 두는 데 필요 없어 보이는 코드가 있어 아직 실행하지 않았습니다. 읽어 보고 문제가 없으면 실행을 허용하세요." : "확인이 필요했던 코드"}</p>
      <pre>${e.notes.map(([f, n, t]) => esc(`${f}${n ? `:${n}` : ""}  ${t}`)).join("\n")}</pre>`);
    if (e.status === "review") out.push(`<p style="margin-top:.6rem"><button class="btn small" data-do="approve" data-id="${esc(e.id)}" data-key="ap-${esc(e.id)}">읽어 봤고, 실행을 허용합니다</button></p>`);
  }
  if (e.check?.error) out.push(`<pre>${esc(e.check.error)}</pre>`);
  if (e.check?.faults.length) {
    const seen = [...new Set(e.check.faults.map(f => `[${REASON[f.reason]}] ${f.detail}`))];
    out.push(`<pre>${esc(seen.join("\n\n"))}</pre>`);
  }
  if (e.check && !e.check.error && !e.weights) out.push(`<p class="sub">학습한 신경망이 들어 있지 않습니다. 빠뜨린 것인지, 손으로 쓴 규칙이나 탐색만 쓴 것인지 확인하세요.</p>`);
  if (e.check && e.weights && e.check.vs.untrained < S.rules.learned)
    out.push(`<p class="sub">학습 전 자신을 상대로 ${S.rules.checkGames}판 중 ${half(e.check.vs.untrained)}점입니다. 학습한 신경망보다 탐색이나 손으로 쓴 규칙에 의존할 수 있으니 코드를 읽어 보세요.</p>`);
  if (e.twin && e.twin !== "기본 에이전트") out.push(`<p class="sub">${esc(e.twin)}의 제출물과 파일이 완전히 같습니다.</p>`);
  return out.join("");
}

function renderPeople() {
  const list = S.entries, joined = list.filter(e => e.include && e.status !== "error");
  const max = S.rules.checkGames, cell = (e, k) => e.check?.vs[k] === undefined ? "–" : half(e.check.vs[k]);
  const rows = list.map(e => {
    const [kind, label] = verdict(e), more = details(e), open = more && (opened.has(e.id) || e.status === "review");
    return `<tr class="${e.include ? "" : "out"} ${open ? "has-more" : ""}">
      <td><input type="checkbox" data-do="include" data-id="${esc(e.id)}" data-key="in-${esc(e.id)}" aria-label="${esc(e.name)} 참가" ${e.include && e.status !== "error" ? "checked" : ""} ${e.status === "error" || T() ? "disabled" : ""}></td>
      <td><strong>${esc(e.name)}</strong><span class="sub">${esc(e.check?.about || "")}</span></td>
      <td class="n">${cell(e, "starter")}</td><td class="n">${cell(e, "rule")}</td><td class="n">${cell(e, "untrained")}</td>
      <td class="n">${e.check && !e.check.error ? `${e.check.slowest.toFixed(2)}초` : "–"}</td>
      <td><span class="tag ${kind}">${esc(label)}</span></td>
      <td class="n">${more && e.status !== "review" ? `<button class="btn small" data-do="more" data-id="${esc(e.id)}" data-key="mo-${esc(e.id)}" aria-expanded="${!!open}">${open ? "접기" : "자세히"}</button>` : ""}
        ${["ok", "error"].includes(e.status) && !T() && kind !== "ok" ? `<button class="btn small" data-do="recheck" data-id="${esc(e.id)}" data-key="re-${esc(e.id)}">다시 검사</button>` : ""}</td>
    </tr>${open ? `<tr class="more"><td></td><td colspan="7">${more}</td></tr>` : ""}`;
  }).join("");

  const table = list.length ? `<div class="scroll" data-scroll="people"><table>
      <thead><tr><th></th><th>이름</th><th class="n">기본 에이전트</th><th class="n">규칙 봇</th><th class="n">학습 전 자신</th><th class="n">가장 오래 걸린 수</th><th>상태</th><th></th></tr></thead>
      <tbody>${rows}</tbody></table></div>
      <p class="sub" style="margin-top:.8rem">숫자는 예선 ${max}판에서 얻은 점수입니다. 이기면 1점, 비기면 0.5점입니다.</p>`
    : `<div class="empty"><p><strong>학생들의 zip 파일을 이 화면에 끌어다 놓으세요.</strong></p>
        <p class="sub">LMS에서 한꺼번에 내려받은 zip도 됩니다. assignment/submissions 폴더에 넣고 ‘폴더 다시 읽기’를 눌러도 됩니다.</p>
        <button class="btn" data-do="demo" data-on="1" data-key="demo">예시 참가자로 시험해 보기</button></div>`;
  const problems = S.problems.length ? `<p class="sub" style="margin-top:1rem">읽지 못한 파일</p><pre>${S.problems.map(p => esc(`${p.file}: ${p.detail}`)).join("\n")}</pre>` : "";

  paint($("#people"), `<div class="card"><div class="row"><h2>참가자 ${list.length ? `${list.length}명` : ""}</h2>
      ${S.demo ? `<button class="btn" data-do="demo" data-on="" data-key="demo">예시 참가자 빼기</button>` : ""}
      <button class="btn" data-do="rescan" data-key="rescan">폴더 다시 읽기</button>
      <button class="btn" data-do="pick" data-key="pick">zip 파일 고르기</button></div>${table}${problems}</div>
    <div class="card">${T() ? `<div class="setup"><h2>진행 중인 대회가 있습니다</h2>
        <p class="sub">참가자를 바꾸려면 새 대회를 준비하세요. 지금까지의 기록은 assignment/results 폴더에 남습니다.</p>
        <button class="btn main" data-do="tab" data-to="draw" data-key="todraw">대진표로 가기</button>
        <button class="btn" data-do="close" data-key="close">새 대회 준비하기</button></div>` : setupPanel(joined)}</div>`);
}

function setupPanel(joined) {
  const n = joined.length, waiting = joined.filter(e => e.status !== "ok").length;
  const odd = joined.filter(e => e.status === "ok" && verdict(e)[0] === "warn");
  let size = 2;
  while (size < n) size *= 2;
  const byes = size - n, first = n - size / 2;
  const name = s => ({ 2: "결승", 4: "준결승" }[s] || `${s}강`);
  const plan = n < 2 ? "두 명 이상이 필요합니다." : byes
    ? `${name(size)}에서 ${first}경기를 치르고, ${byes}명은 부전승으로 올라갑니다. ${name(size / 2)}부터는 ${size / 2}명으로 짝이 맞습니다.`
    : `${name(size)}부터 시작하고 부전승은 없습니다.`;
  return `<div class="setup"><h2>대진표 만들기</h2>
    <div><p class="big num">${n}명 참가</p><p class="sub">${n === 2 ? "바로 결승을 치릅니다." : plan}</p></div>
    <fieldset><legend>시드와 부전승</legend>
      <label class="radio"><input type="radio" name="seeding" value="check" data-set="seeding" data-key="s1" ${setup.seeding === "check" ? "checked" : ""}>예선 성적순<small>성적이 좋은 사람이 부전승을 받고, 강한 사람끼리는 늦게 만납니다.</small></label>
      <label class="radio"><input type="radio" name="seeding" value="lot" data-set="seeding" data-key="s2" ${setup.seeding === "lot" ? "checked" : ""}>추첨<small>부전승과 자리를 모두 제비뽑기로 정합니다.</small></label></fieldset>
    <label>한 경기의 판 수<select data-set="games" data-key="games">${[2, 4, 6, 10].map(g => `<option ${g === setup.games ? "selected" : ""} value="${g}">${g}판</option>`).join("")}</select>
      <small>흑과 백을 번갈아 잡습니다. 동점이면 연장을 둡니다.</small></label>
    <label class="check"><input type="checkbox" data-set="third" data-key="third" ${setup.third ? "checked" : ""}>3·4위전</label>
    ${odd.length ? `<p class="heed"><strong>확인이 필요한 참가자 ${odd.length}명</strong><br>${odd.map(e => `${esc(e.name)}: ${esc(verdict(e)[1])}`).join("<br>")}<br>그대로 두면 대회에 나갑니다. 빼려면 왼쪽에서 체크를 푸세요.</p>` : ""}
    <button class="btn main" data-do="create" data-key="create" ${n < 2 || waiting ? "disabled" : ""}>대진표 만들기</button>
    ${waiting ? `<p class="sub">${waiting}명의 검사가 끝나면 만들 수 있습니다.</p>` : ""}</div>`;
}

/* ───────── 대진표 ───────── */
const CARD = 186, GAP = 34, ROW = 78, HEAD = 34;

function renderDraw() {
  const t = T(), ids = stage().filter(id => !shown(id)), next = ids.length ? match(ids[0]) : null;
  const started = show.seen.size > 0 || pool.size > 0, on = show.playing && show.live;
  const byes = t.rounds[0].filter(id => match(id).by === "bye").length;
  const lead = next
    ? `<button class="btn main" data-do="play" data-key="play">${on ? "경기 보기" : started ? "이어서 진행" : "대회 시작"}</button>
       ${on ? `<button class="btn" data-do="pause" data-key="pause">멈추기</button>` : ""}
       <div class="seg" role="group" aria-label="진행 방식">${[["grid", "모아 보기"], ["one", "한 경기씩"]].map(([v, label]) => `<button data-do="mode" data-v="${v}" data-key="mode-${v}" aria-pressed="${show.mode === v}">${label}</button>`).join("")}</div>
       <span>다음: <strong>${ids.length > 1 ? `${esc(next.name)} ${ids.length}경기를 함께` : esc(matchTitle(next))}</strong></span>`
    : `<button class="btn main" data-do="tab" data-to="rank" data-key="torank" ${finished() ? "" : "disabled"}>결과 보기</button>`;
  const past = show.seen.size && !on ? `<button class="btn" data-do="gallery" data-scope="${next ? "" : "all"}" data-key="past">${next ? "끝난 경기" : "모든 경기"} 모아 보기</button>` : "";
  const skip = next ? `<button class="btn" data-do="reveal" data-key="reveal" ${allDone() ? "" : "disabled"} title="${allDone() ? "" : "계산이 모두 끝나면 누를 수 있습니다"}">결과 모두 공개</button>` : "";
  const info = [`${Object.keys(t.players).length}명`, byes ? `부전승 ${byes}명` : "", t.seeding === "lot" ? "추첨" : "예선 성적순 시드", `경기당 ${t.games}판`].filter(Boolean).join(", ");

  const R = t.rounds.length, perSide = Math.max(1, t.rounds[0].length / 2), cols = 2 * (R - 1) + 1;
  const W = cols * CARD + (cols - 1) * GAP, least = HEAD + Math.max(perSide * ROW, "third" in t.matches ? 250 : 120);
  const room = W * (innerHeight - 190) / (innerWidth - 60);  // 화면이 세로로 남으면 줄 간격을 넓힙니다
  const H = Math.round(Math.max(least, Math.min(room, least * 1.5)));
  const at = {}, cards = [], lines = [], heads = [];
  t.rounds.forEach((ids, r) => {
    const last = r === R - 1, side = ids.length / 2;
    ids.forEach((id, i) => {
      const right = !last && i >= side, col = last ? R - 1 : right ? cols - 1 - r : r;
      const k = right ? i - side : i, step = (H - HEAD) / (last ? 1 : side);
      at[id] = { x: col * (CARD + GAP), y: HEAD + step * (k + .5), right };
    });
    const label = match(ids[0]).name;
    heads.push([last ? R - 1 : r, label], ...(last ? [] : [[cols - 1 - r, label]]));
  });
  if (t.matches.third) {
    at.third = { x: at[t.rounds[R - 1][0]].x, y: at[t.rounds[R - 1][0]].y + 112 };
    heads.push(null);
  }
  for (const m of Object.values(t.matches)) {
    const { x, y } = at[m.id], bye = m.by === "bye", h = bye ? 30 : 60, open = shown(m.id) && !bye;
    const rows = (bye ? ["a"] : ["a", "b"]).map((s, k) => {
      const p = known(m, s);
      if (!p) return `<div class="p tbd"><i></i><span>${m.losers ? "준결승 패자" : "승자 대기"}</span></div>`;
      const cls = open ? (m.winner === m[s] ? "win" : "lose") : "";
      return `<div class="p ${cls}"><i>${p.seed}</i><span>${esc(p.name)}</span>${bye ? "<small>부전승</small>" : open ? `<b>${half(m.score[k])}</b>` : ""}</div>`;
    }).join("");
    const now = ids.includes(m.id) ? "now" : "";
    const style = `left:${x}px;top:${y - h / 2}px;width:${CARD}px`;
    cards.push(open ? `<button class="m" style="${style}" data-do="replay" data-id="${m.id}" data-key="m-${m.id}" aria-label="${esc(matchTitle(m))} 다시 보기">${rows}</button>`
      : `<div class="m ${bye ? "bye" : ""} ${now}" style="${style}">${rows}</div>`);
    if (m.losers) { cards.push(`<div class="col-name" style="left:${x}px;top:${y - 56}px;width:${CARD}px">3·4위전</div>`); continue; }
    (m.from || []).forEach((src, k) => {
      const f = at[src], x1 = f.right ? f.x : f.x + CARD, x2 = f.right ? x + CARD : x, mid = (x1 + x2) / 2, y2 = y + (k ? 15 : -15);
      lines.push(`<path class="${shown(src) && match(src).by !== "bye" ? "won" : ""}" d="M${x1} ${f.y}H${mid}V${y2}H${x2}"/>`);
    });
  }
  const names = heads.filter(Boolean).map(([c, n]) => `<div class="col-name" style="left:${c * (CARD + GAP)}px;top:0;width:${CARD}px">${n}</div>`).join("");
  paint($("#draw"), `<div class="row">${lead}${past}${skip}<span class="sub">${info}</span></div>
    <div class="bracket" data-scroll="bracket"><div class="canvas" style="width:${W}px;height:${H}px"><svg width="${W}" height="${H}" aria-hidden="true">${lines.join("")}</svg>${names}${cards.join("")}</div></div>`);
  fitBracket();
}

function fitBracket() {
  const box = $(".bracket"), canvas = $(".canvas", box);
  if (!canvas || !box.clientWidth) return;
  const w = canvas.offsetWidth + 16, h = canvas.offsetHeight + 16;
  const scale = Math.max(.55, Math.min(box.clientWidth / w, box.clientHeight / h, 1.7));
  canvas.style.transform = `scale(${scale})`;
  canvas.style.left = Math.max(6, (box.clientWidth - canvas.offsetWidth * scale) / 2) + "px";
  canvas.style.top = Math.max(6, (box.clientHeight - canvas.offsetHeight * scale) / 2) + "px";
}

/* ───────── 경기 ───────── */
function current(t) {
  const m = match(t.mid), done = m.games[t.g];
  return { m, game: done || (m.live && m.games.length === t.g ? m.live : null), over: !!done };
}

/* 화면에 보여 준 판까지만 더한 점수 */
function tally(t) {
  const score = [0, 0];
  for (const g of match(t.mid).games.slice(0, t.g + (t.ended ? 1 : 0))) {
    if (g.winner === "a") score[0]++; else if (g.winner === "b") score[1]++; else { score[0] += .5; score[1] += .5; }
  }
  return score;
}

function boardSvg(game, ply, ended) {
  const C = 100, O = 70, at = a => [O + (a % SIZE) * C, O + Math.floor(a / SIZE) * C], end = O + (SIZE - 1) * C, full = end + O;
  let grid = "";
  for (let i = 0; i < SIZE; i++) grid += `M${O} ${O + i * C}H${end}M${O + i * C} ${O}V${end}`;
  const dots = [20, 24, 40, 56, 60].map(a => `<circle cx="${at(a)[0]}" cy="${at(a)[1]}" r="8" fill="var(--grid)"/>`).join("");
  const moves = game ? game.moves.slice(0, ply) : [];
  const stones = moves.map((a, i) => {
    const [x, y] = at(a), black = i % 2 === 0, last = i === moves.length - 1, given = i < game.start;
    return `<g class="s ${last && !ended ? "new" : ""}"><circle cx="${x}" cy="${y + 4}" r="44" fill="rgba(70,40,10,.28)"/>
      <circle cx="${x}" cy="${y}" r="44" fill="url(#${black ? "k" : "w"})"/>
      <text x="${x}" y="${y + 13}" text-anchor="middle" font-size="36" font-weight="700" fill="${last && !given ? "#F0A23B" : black ? "#CFC3B8" : "#6B5443"}" ${last && !given && !black ? 'style="fill:#C8461F"' : ""}>${given ? "·" : i + 1 - game.start}</text>
      ${last && !ended ? `<circle class="dot" cx="${x}" cy="${y}" r="17" fill="${black ? "#F0A23B" : "#C8461F"}"/>` : ""}</g>`;
  }).join("");
  const win = ended && game.line.length ? game.line.map(a => `<circle class="win" cx="${at(a)[0]}" cy="${at(a)[1]}" r="46"/>`).join("") : "";
  return `<svg viewBox="0 0 ${full} ${full}" role="img" aria-label="오목판, ${moves.length}수">
    <rect width="${full}" height="${full}" fill="url(#wood)"/><path d="${grid}" stroke="var(--grid)" stroke-width="3"/>${dots}${stones}${win}</svg>`;
}

function renderGame() {
  $("#one").hidden = !view;
  $("#hall").hidden = !!view;
  view ? renderOne() : renderHall();
}

const speeds = () => `<div class="seg" role="group" aria-label="속도">${[1, 2, 4, 8].map(v => `<button data-do="speed" data-v="${v}" data-key="v${v}" aria-pressed="${show.speed === v}">${v}배</button>`).join("")}</div>`;
const playButton = () => `<button class="btn ${show.playing ? "" : "main"}" data-do="${show.playing ? "pause" : "resume"}" data-key="pp">${show.playing ? "멈추기" : "재생"}</button>`;

/* 판 하나를 크게 */
function renderOne() {
  const { m, game, over: ready } = current(view), t = T(), live = show.live, sides = { a: player(m.a), b: player(m.b) };
  const score = tally(view), ply = game ? Math.min(view.ply, game.moves.length) : 0;
  const blackTurn = ply % 2 === 0, over = !live ? "" : settled(view) ? "matchEnd" : view.phase === "intro" ? "intro" : "";
  const turn = game && !view.ended ? (blackTurn ? game.black : game.black === "a" ? "b" : "a") : "";
  const card = (s, k) => {
    const p = sides[s], black = game && game.black === s;
    return `<div class="side ${s} ${turn === s ? "turn" : ""}"><p class="sub">${p.seed}번 시드</p><p class="name">${esc(p.name)}</p><p class="sub">${esc(p.about)}</p>
      <p class="score">${half(score[k])}</p><p class="stone">${game ? `<i class="${black ? "black" : "white"}"></i>${black ? "흑" : "백"}` : ""}</p></div>`;
  };
  const extra = view.g >= t.games;
  let say = "";
  if (!game) say = over ? "" : "에이전트가 준비하는 중입니다…";
  else if (view.ended) {
    const w = game.winner, l = w === "a" ? "b" : "a", count = game.moves.length - game.start;
    say = w === null ? `무승부 (${count}수)` : game.reason === "five" ? `${esc(sides[w].name)} 승 (${count}수)`
      : `${esc(sides[l].name)} ${REASON[game.reason]} → ${esc(sides[w].name)} 승${game.detail ? `<details><summary>오류 내용</summary><pre>${esc(game.detail)}</pre></details>` : ""}`;
  } else if (ply >= game.moves.length && live && !ready) say = `${esc(sides[turn].name)} 생각 중…`;
  else say = `${esc(sides[turn].name)} 차례`;

  let cover = "";
  if (over === "intro") cover = `<div class="over"><p class="sub">${esc(matchTitle(m))}</p><p class="big"><span class="a">${esc(sides.a.name)}</span><br>대<br><span class="b">${esc(sides.b.name)}</span></p></div>`;
  if (over === "matchEnd") {
    const s = m.winner === m.a ? "a" : "b";
    cover = `<div class="over"><p class="sub">${esc(matchTitle(m))}</p><p class="big"><span class="${s}">${esc(sides[s].name)}</span> 승리</p>
      <p class="tally">${half(m.score[0])} : ${half(m.score[1])}</p>${BY[m.by] ? `<p>${BY[m.by]}</p>` : ""}</div>`;
  }

  const count = live ? Math.max(t.games, view.g + 1) : m.games.length;
  const pips = Array.from({ length: count }, (_, i) => {
    const seen = !live || i < view.g || (i === view.g && view.ended), g = m.games[i];
    const kind = seen && g ? (g.winner || "d") : "";
    return `<button class="pip ${kind}" data-do="game" data-g="${i}" data-key="g${i}" ${i === view.g ? 'aria-current="true"' : ""} ${live ? "disabled" : ""} aria-label="${i + 1}판${kind && kind !== "d" ? `, ${esc(sides[kind].name)} 승` : ""}">${i < t.games ? i + 1 : "연장"}</button>`;
  }).join("");
  const buttons = `${playButton()}
    <button class="btn" data-do="step" data-by="-1" data-key="prev" ${game && ply > game.start ? "" : "disabled"}>이전 수</button>
    <button class="btn" data-do="step" data-by="1" data-key="next" ${game && !view.ended ? "" : "disabled"}>다음 수</button>${speeds()}
    ${live ? `<button class="btn" data-do="skipGame" data-key="sg" ${view.phase === "done" ? "disabled" : ""}>이 판 건너뛰기</button><button class="btn" data-do="skipMatch" data-key="sm" ${view.phase === "done" ? "disabled" : ""}>경기 결과로</button>`
      : `<button class="btn" data-do="back" data-key="back">대진표로</button>`}`;
  const wider = tiles.length > 1 || !live || !settled(view) && T().order.filter(id => !shown(id) && match(id).name === m.name).length > 1;
  const zoom = `${wider ? `<button class="btn" data-do="out" data-key="out" title="Esc">모아 보기</button>` : ""}
    ${!live && !view.only && m.games.length > 1 ? `<button class="btn" data-do="gallery" data-scope="${m.id}" data-key="games">이 경기의 모든 판</button>` : ""}`;

  paint($("#one"), `<div class="game-head"><h2>${esc(matchTitle(m))}</h2><span class="sub">${live ? "" : "다시 보기, "}${extra ? `연장 ${view.g - t.games + 1}판` : `${view.g + 1}판`}${game?.start ? ", 돌 두 개를 놓고 시작" : ""}</span>${zoom}</div>
    <div class="arena">${card("a", 0)}<div class="board">${boardSvg(game, ply, view.ended)}${cover}</div>${card("b", 1)}</div>
    <div class="controls"><div class="say">${say}</div><div class="pips">${pips}</div><div class="row">${buttons}</div></div>`);
}

/* 여러 판을 작게 모아서 */
function renderHall() {
  const t = T(), live = show.live, one = tiles[0].only, left = tiles.filter(x => !settled(x)).length;
  const title = one ? `${matchTitle(match(tiles[0].mid))}의 모든 판` : !live && show.scope === "all" ? "모든 경기" : match(tiles[0].mid).name;
  const info = live ? (left ? `${tiles.length}경기 중 ${tiles.length - left}경기 끝남` : "모두 끝났습니다") : "다시 보기";
  const names = [...new Set(t.order.filter(shown).map(id => match(id).name))];
  const chips = live ? "" : `<div class="seg" role="group" aria-label="라운드">${[...names.map(n => [n, n]), ...(names.length > 1 ? [["all", "전체"]] : [])]
    .map(([v, label]) => `<button data-do="gallery" data-scope="${v}" data-key="sc-${v}" aria-pressed="${show.scope === v}">${label}</button>`).join("")}</div>`;
  const body = $("#hall .hall-body");
  paint(body, `<div class="hall-scroll" data-scroll="hall"><div class="hall-grid">${tiles.map((x, i) => {
    const m = match(x.mid);
    return `<button class="tile" data-do="zoom" data-i="${i}" data-key="t${i}" aria-label="${esc(player(m.a).name)} 대 ${esc(player(m.b).name)}${one ? `, ${x.g + 1}판` : ""}, 크게 보기"></button>`;
  }).join("")}</div></div>`);
  body.querySelectorAll(".tile").forEach((el, i) => paint(el, tileHtml(tiles[i])));
  fitHall();
  paint($("#hall .hall-head"), `<h2>${esc(title)}</h2><span class="sub">${info}. 판을 누르면 크게 봅니다.</span>${chips}
    <div class="seg zoom" role="group" aria-label="판 크기"><button data-do="size" data-by="-1" data-key="zo" aria-label="작게" title="작게 (-)" ${show.now <= TILE_MIN ? "disabled" : ""}>−</button><button data-do="size" data-by="0" data-key="zf" title="모든 판이 한 화면에 들어오는 크기 (0)" aria-pressed="${!show.size}">화면에 맞추기</button><button data-do="size" data-by="1" data-key="zi" aria-label="크게" title="크게 (+)" ${show.now >= show.most ? "disabled" : ""}>+</button></div>`);
  paint($("#hall .hall-foot"), `${playButton()}${speeds()}<button class="btn" data-do="skipAll" data-key="sa">${live ? "모두 결과로" : "마지막 모양 보기"}</button>
    ${live ? "" : `<button class="btn" data-do="back" data-key="back">대진표로</button>`}`);
}

function tileHtml(t) {
  const { m, game } = current(t), score = tally(t), ply = game ? Math.min(t.ply, game.moves.length) : 0;
  const win = t.only ? (t.ended ? game.winner : null) : settled(t) ? (m.winner === m.a ? "a" : "b") : null;
  const rows = ["a", "b"].map((s, k) => `<span class="p ${s} ${win ? (win === s ? "win" : "lose") : ""}"><i class="${game ? (game.black === s ? "black" : "white") : ""}"></i><span>${esc(player(m[s]).name)}</span><b>${t.only ? (win === s ? "승" : "") : half(score[k])}</b></span>`).join("");
  let note = "";
  if (settled(t) && !t.only && BY_SHORT[m.by]) note = BY_SHORT[m.by];
  else if (t.ended && game.winner === null) note = "무승부";
  else if (t.ended && game.reason !== "five") note = `${esc(player(m[game.winner === "a" ? "b" : "a"]).name)} ${REASON[game.reason]}`;
  const count = show.live ? Math.max(T().games, t.g + 1) : m.games.length;
  const label = t.only ? (t.g < T().games ? `${t.g + 1}판` : `연장 ${t.g - T().games + 1}판`) + (note ? "" : `, ${game.moves.length - game.start}수`) : note ? "" : esc(matchTitle(m));
  const dots = t.only || settled(t) && note ? "" : Array.from({ length: count }, (_, i) => `<i class="${i < t.g || i === t.g && t.ended ? m.games[i]?.winner || "d" : i === t.g ? "on" : ""}"></i>`).join("");
  const wait = game ? "" : `<em>${m.status === "play" ? "준비 중" : "차례를 기다리는 중"}</em>`;
  return `${rows}<span class="bd">${boardSvg(game, ply, t.ended)}${wait}</span><span class="ft"><span>${label}${note ? `<b>${label ? ", " : ""}${note}</b>` : ""}</span><span class="dots">${dots}</span></span>`;
}

/* 판의 크기를 정합니다. 따로 고르지 않았으면 모든 판이 한 화면에 들어오는 가장 큰 크기입니다. */
const TILE_MIN = 120, TILE_GAP = 14;
let fitted = "";
function fitHall() {
  const body = $("#hall .hall-body"), box = $(".hall-scroll", body), el = $(".tile", body), n = tiles.length;
  const key = `${box?.offsetWidth}/${box?.offsetHeight}/${n}/${show.size}`;
  if (!box?.clientWidth || key === fitted) return;
  fitted = key;
  const w = box.offsetWidth - 24, h = box.offsetHeight - 26;
  for (let pass = 0; pass < 5; pass++) {  // 글자 크기도 판을 따라 바뀌므로 몇 번 맞춰 봅니다
    const extra = el.offsetHeight - el.offsetWidth;
    let fit = 0;
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      fit = Math.max(fit, Math.min((w - TILE_GAP * (cols - 1)) / cols, (h - TILE_GAP * (rows - 1)) / rows - extra));
    }
    show.most = Math.max(TILE_MIN, Math.floor(Math.min(w - 18, h - extra)));  // 판 하나가 화면을 채우는 크기
    show.now = Math.max(TILE_MIN, Math.min(Math.floor(show.size ?? fit), show.most));
    body.style.setProperty("--size", show.now + "px");
  }
}

function rescale(by, anchor) {
  if (by && show.now === (by > 0 ? show.most : TILE_MIN)) return;
  show.size = by ? show.now * 1.25 ** by : null;
  renderHall();
  anchor?.scrollIntoView({ block: "center" });  // 보던 판이 화면 밖으로 밀려나지 않게 합니다
}

/* 고른 판이 있던 자리에서 커지거나 작아지는 것처럼 보이게 합니다. from, to는 같은 판의 앞 화면과 새 화면에서의 위치입니다. */
const place = el => el?.getBoundingClientRect();
function glide(box, from, to) {
  if (!from?.width || !to?.width || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const o = place(box), k = from.width / to.width;
  const shift = `translate(${from.x - o.x - k * (to.x - o.x)}px, ${from.y - o.y - k * (to.y - o.y)}px) scale(${k})`;
  box.animate([{ transformOrigin: "0 0", transform: shift, opacity: .4 }, { transformOrigin: "0 0", transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.2, .7, .3, 1)" });
}

function zoomIn(i) {
  const from = place($(`#hall [data-key="t${i}"] svg`));
  view = tiles[i];
  render();
  if (tab === "game") glide($("#one"), from, place($("#one .board")));
}

function zoomOut() {
  const from = place($("#one .board")), i = tiles.indexOf(view);
  view = null;
  render();
  if (tab !== "game") return;
  const el = $(`#hall [data-key="t${i}"]`);
  el.scrollIntoView({ block: "nearest" });
  glide($("#hall"), from, place($("svg", el)));
}

/* ───────── 자동 진행 ─────────
   next(대진표) → play(대국) → next … → 시상식. 대국 중에는 판마다 따로 시간이 흐릅니다.
   판마다: intro(선수 소개) → play(대국) → gameEnd(판 결과) → play … → matchEnd(경기 결과) → done */
let timer;
const TIME = { next: 2600, intro: 2400, gameEnd: 1900, matchEnd: 3600 }, MOVE = 430, WAIT = 250;
const hold = phase => TIME[phase] / Math.min(show.speed, 3);

function run() {
  clearTimeout(timer);
  if (!show.playing || !T()) return;
  if (show.phase === "next") { timer = setTimeout(enter, hold("next"), "play"); return; }
  const wait = Math.max(0, Math.min(...tiles.map(t => t.rest)));
  if (wait === Infinity) return show.live ? enter("next") : play(false);
  timer = setTimeout(() => {
    if (!T()) return;
    const ending = show.live && view?.phase === "matchEnd";
    for (const t of tiles) if ((t.rest -= wait) < 15) advance(t);
    if (ending && view.phase === "done" && tiles.some(t => t.phase !== "done")) zoomOut();  // 다른 경기가 남았으면 돌아갑니다
    else render();
    run();
  }, wait);
}

function enter(phase) {
  show.phase = phase;
  show.live = true;
  view = null;
  tiles = [];
  if (phase === "next") {
    if (!stage().length) return award();
    go("draw");
  } else {
    seat();
    go("game");
  }
  run();
}

/* 이번 경기들의 판을 놓습니다. 보던 판이 있으면 그대로 이어집니다. */
function seat() {
  for (const id of stage()) if (!pool.has(id)) pool.set(id, { mid: id, g: 0, ply: 0, ended: false, phase: "intro", rest: hold("intro") });
  tiles = stage().map(id => pool.get(id));
  view = tiles.length === 1 ? tiles[0] : null;
}

function begin(t, g) {
  t.g = g;
  Object.assign(t, { ply: current(t).game?.start ?? 0, ended: false, phase: "play", rest: 400 / show.speed });
}

/* 판 하나를 다음 단계로 넘깁니다. */
function advance(t) {
  const { m, game, over } = current(t);
  const to = (phase, rest) => Object.assign(t, { phase, rest });
  if (t.phase === "intro" && game) return begin(t, t.g);
  if (t.phase === "play" && game) {
    t.ply = Math.max(t.ply, game.start);
    if (t.ply < game.moves.length) { t.ply++; t.rest = MOVE / show.speed; return; }
    if (over) { t.ended = true; return to("gameEnd", hold("gameEnd")); }
  }
  if (t.phase === "gameEnd") {
    if (!t.only && (m.games.length > t.g + 1 || m.live)) return begin(t, t.g + 1);
    if (m.status === "done") return finish(t);
  }
  if (settled(t)) return to("done", Infinity);
  t.rest = WAIT;  // 아직 계산 중입니다
}

/* 경기의 마지막 장면으로 갑니다. 계산이 끝나지 않았으면 false입니다. */
function finish(t) {
  const m = match(t.mid);
  if (m.status !== "done") return false;
  if (!t.only) t.g = m.games.length - 1;
  Object.assign(t, { ply: m.games[t.g].moves.length, ended: true, phase: show.live ? "matchEnd" : "done", rest: show.live ? hold("matchEnd") : Infinity });
  if (show.live) reveal([t.mid]);
  return true;
}

function play(on) {
  show.playing = on;
  render();
  run();
}

function award() {
  clearTimeout(timer);
  pool.clear();
  tiles = [];
  view = null;
  Object.assign(show, { playing: false, live: false, phase: "idle" });
  if (T().ranking.length) { go("rank"); confetti(); } else go("draw");
}

/* 공개한 경기를 작은 판으로 모아 다시 봅니다. scope는 라운드 이름, 경기 id, all(전체) 중 하나입니다. 경기가 하나뿐이면 그 경기의 모든 판을 펼칩니다. */
function gallery(scope, keep) {
  const ids = T().order.filter(id => shown(id) && (scope === "all" || id === scope || match(id).name === scope));
  const name = match(ids[0]).name, alone = T().order.filter(id => shown(id) && match(id).name === name).length === 1;
  const only = ids.length === 1, spots = only ? match(ids[0]).games.map((_, g) => [ids[0], g]) : ids.map(id => [id, 0]);
  Object.assign(show, { live: false, phase: "play", scope: only && alone ? name : scope });
  tiles = spots.map(([mid, g]) => {
    if (keep && keep.mid === mid && (!only || keep.g === g)) return Object.assign(keep, { only });
    const t = { mid, only };
    begin(t, g);
    return t;
  });
  view = keep ? tiles.find(t => t === keep) : null;
}

const ACTIONS = {
  tab: d => go(d.to),
  more: d => { opened.has(d.id) ? opened.delete(d.id) : opened.add(d.id); render(); },
  approve: d => post("/api/entry", { id: d.id, approve: true }).then(poll),
  recheck: d => post("/api/recheck", { id: d.id }).then(poll),
  rescan: async () => { if (await post("/api/rescan")) { await poll(); toast("폴더를 다시 읽었습니다."); } },
  demo: d => post("/api/demo", { on: !!d.on }).then(poll),
  pick: () => { const i = Object.assign(document.createElement("input"), { type: "file", accept: ".zip", multiple: true }); i.onchange = () => upload([...i.files]); i.click(); },
  create: async () => { if (await post("/api/create", setup)) { resetShow(); await poll(); go("draw"); } },
  close: async () => {
    if (!finished() && !confirm("대회가 아직 끝나지 않았습니다. 이 대회를 그만두고 새 대회를 준비할까요?")) return;
    if (await post("/api/close")) { resetShow(); await poll(); go("people"); }
  },
  reset: () => {
    for (const k of ["again", "close"]) $(`#reset [data-do=${k}]`).hidden = !T();
    $("#reset").showModal();
  },
  again: () => {
    localStorage.removeItem(showKey());
    resetShow();
    go("draw");
  },
  clear: async () => {
    if (!confirm("참가자와 대회를 모두 비울까요?")) return;
    const done = await post("/api/reset");
    if (done) resetShow();
    await poll();
    if (!done) return;
    go("people");
    toast(done.result ? `모두 비웠습니다. 제출물은 assignment/results/${done.result} 폴더에 있습니다.` : "모두 비웠습니다.");
  },
  mode: d => {
    show.mode = d.v;
    localStorage.setItem("gomoku-mode", d.v);
    if (show.live && show.phase === "play") seat();
    play(show.playing);
  },
  play: () => {
    if (show.playing && show.live) return show.phase === "next" ? enter("play") : go("game");
    show.playing = true;
    enter(stage().some(id => pool.has(id)) ? "play" : "next");
  },
  pause: () => play(false),
  resume: () => {
    if (!show.live) {  // 다 본 판은 처음부터 다시 둡니다
      const again = view ? [view] : tiles.every(t => t.phase === "done") ? tiles : [];
      for (const t of again) if (t.phase === "done") begin(t, t.only ? t.g : 0);
    }
    play(true);
  },
  speed: d => {
    for (const t of tiles) t.rest *= show.speed / +d.v;
    show.speed = +d.v;
    play(show.playing);
  },
  step: d => {
    const { game, over } = current(view);
    if (d.by < 0) { if (view.ended) view.ended = false; else view.ply = Math.max(game.start, view.ply - 1); }
    else if (view.ply < game.moves.length) view.ply = Math.max(game.start, view.ply) + 1;
    else if (over) view.ended = true;
    Object.assign(view, { phase: view.ended ? "gameEnd" : "play", rest: view.ended ? hold("gameEnd") : MOVE });
    play(false);
  },
  skipGame: () => {
    const { game, over } = current(view);
    if (!view.ended && (!game || !over)) return toast("아직 두고 있는 판입니다.");
    if (view.ended) view.rest = 0;
    else Object.assign(view, { ply: game.moves.length, ended: true, phase: "gameEnd", rest: hold("gameEnd") });
    play(true);
  },
  skipMatch: () => {
    if (settled(view)) view.rest = 0;
    else if (!finish(view)) return toast("아직 두고 있는 경기입니다.");
    play(true);
  },
  skipAll: () => {
    const left = tiles.filter(t => !settled(t));
    if (!left.length) for (const t of tiles) t.rest = 0;
    const busy = left.filter(t => !finish(t)).length;
    if (busy) toast(`${busy}경기는 아직 두고 있습니다.`);
    play(true);
  },
  zoom: d => zoomIn(+d.i),
  out: () => {
    const one = view;
    if (tiles.length === 1) {
      if (show.live) { show.mode = "grid"; localStorage.setItem("gomoku-mode", "grid"); seat(); }
      else gallery(match(one.mid).name, one);
      view = one;
    }
    zoomOut();
    run();
  },
  size: d => rescale(+d.by),
  game: d => {
    if (view.only) view = tiles[+d.g];
    begin(view, +d.g);
    play(true);
  },
  replay: d => {
    const t = { mid: d.id };
    Object.assign(show, { live: false, phase: "play" });
    begin(t, 0);
    tiles = [view = t];
    go("game");
    play(true);
  },
  gallery: d => {
    const last = T().order.filter(shown).at(-1);
    gallery(d.scope || match(last).name);
    go("game");
    play(true);
  },
  back: () => { play(false); go("draw"); },
  reveal: () => {
    if (!confirm("아직 보지 않은 경기의 결과까지 모두 공개할까요?")) return;
    reveal(T().order);
    award();
  },
};

function resetShow() {
  clearTimeout(timer);
  pool.clear();
  tiles = [];
  view = null;
  Object.assign(show, { seen: new Set(), phase: "idle", playing: false, live: false });
}

/* ───────── 결과 ───────── */
function renderRank() {
  const t = T(), list = t.ranking, spot = r => list.filter(x => x.rank === r).map(x => player(x.player));
  const wins = id => Object.values(t.matches).reduce((n, m) => n + m.games.filter(g => g.winner && m[g.winner] === id).length, 0);
  const games = id => Object.values(t.matches).reduce((n, m) => n + (m.a === id || m.b === id ? m.games.length : 0), 0);
  const tied = r => list.filter(x => x.rank === r).length > 1;
  const step = r => spot(r).map(p => `<div class="r${r}"><span>${tied(r) ? "공동 " : ""}${r}위</span><b>${esc(p.name)}</b><span class="sub">${esc(p.about)}</span></div>`);
  const podium = [...step(2), ...step(1), ...step(3)].join("");
  const rows = list.map(({ rank, player: id }) => {
    const p = player(id);
    return `<tr><td class="n">${tied(rank) ? "공동 " : ""}${rank}위</td><td><strong>${esc(p.name)}</strong><span class="sub">${esc(p.about)}</span></td><td class="n">${p.seed}번</td>
      <td class="n">${half(p.vs.starter)}</td><td class="n">${half(p.vs.rule)}</td><td class="n">${half(p.vs.untrained)}</td><td class="n">${games(id)}판 중 ${wins(id)}승</td></tr>`;
  }).join("");
  paint($("#rank"), `<div class="podium">${podium}</div>
    <div class="card"><div class="row"><h2>전체 순위</h2>${RECORDED ? "" : `<a class="btn" style="color:inherit;text-decoration:none" href="/api/result.html" download>다시 보기 파일(HTML)</a><a class="btn" style="color:inherit;text-decoration:none" href="/api/result.csv" download>성적표(CSV)</a>`}</div>
    <div class="scroll" data-scroll="rank"><table><thead><tr><th class="n">순위</th><th>이름</th><th class="n">시드</th><th class="n">기본 에이전트</th><th class="n">규칙 봇</th><th class="n">학습 전 자신</th><th class="n">본선</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="sub" style="margin-top:.8rem">가운데 세 칸은 예선 ${S.rules.checkGames}판에서 얻은 점수입니다. 위쪽의 ‘경기’에서는 여러 경기를 모아서, 대진표에서는 한 경기씩 골라 다시 볼 수 있습니다.</p></div>`);
}

function confetti() {
  const box = document.createElement("div"), colors = ["#E35D35", "#F0A23B", "#4A9BB8", "#4F9470", "#2B2320", "#FFFDF8"];
  box.className = "confetti";
  box.innerHTML = Array.from({ length: 90 }, () => `<i style="left:${Math.random() * 100}%;background:${colors[Math.random() * 6 | 0]};animation-duration:${2.5 + Math.random() * 3}s;animation-delay:${Math.random() * 1.5}s"></i>`).join("");
  $("#rank").append(box);
  setTimeout(() => box.remove(), 8000);
}

/* ───────── 파일 올리기 ───────── */
async function upload(files) {
  const zips = files.filter(f => /\.zip$/i.test(f.name));
  if (!zips.length) return toast("zip 파일만 올릴 수 있습니다. 폴더는 assignment/submissions에 넣으세요.");
  let ok = 0, replaced = 0;
  for (const f of zips) {
    const r = await post(`/api/upload?name=${encodeURIComponent(f.name)}`, f);
    if (r) { ok++; replaced += r.replaced; }
  }
  if (!ok) return;
  await post("/api/rescan");
  await poll();
  toast(`${ok}개를 올렸습니다.${replaced ? ` 그중 ${replaced}개는 이름이 같은 파일을 바꿨습니다.` : ""}`);
}

let drags = 0;
const droppable = e => !RECORDED && !T() && [...(e.dataTransfer?.types || [])].includes("Files");
addEventListener("dragenter", e => { if (droppable(e)) { drags++; $("#drop").hidden = false; } });
addEventListener("dragleave", e => { if (droppable(e) && --drags <= 0) { drags = 0; $("#drop").hidden = true; } });
addEventListener("dragover", e => e.preventDefault());
addEventListener("drop", e => {
  e.preventDefault();
  drags = 0;
  $("#drop").hidden = true;
  if (RECORDED) return;
  if (T()) return toast("진행 중인 대회가 있습니다. 먼저 ‘새 대회 준비하기’를 누르세요.");
  go("people");
  upload([...e.dataTransfer.files]);
});

/* ───────── 입력 ───────── */
addEventListener("click", e => {
  const b = e.target.closest("[data-do], nav [data-tab]");
  if (!b || b.disabled) return;
  b.closest("dialog")?.close();
  if (b.dataset.tab === "game" && !tiles.length) return ACTIONS.gallery({});
  if (b.dataset.tab) return go(b.dataset.tab);
  if (b.type !== "checkbox") ACTIONS[b.dataset.do](b.dataset);
});
addEventListener("change", e => {
  const d = e.target.dataset;
  if (d.do === "include") post("/api/entry", { id: d.id, include: e.target.checked }).then(poll);
  if (d.set) { setup[d.set] = d.set === "games" ? +e.target.value : d.set === "third" ? e.target.checked : e.target.value; render(); }
});
addEventListener("keydown", e => {
  if (tab !== "game" || $("#reset").open || e.target.closest("button, summary, input") && e.key === " ") return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = { " ": "pp", ArrowLeft: "prev", ArrowRight: "next", Escape: "out", "+": "zi", "=": "zi", "-": "zo", "0": "zf" }[e.key];
  const b = key && $(`#game > :not([hidden]) [data-key="${key}"]`);
  if (b && !b.disabled) { e.preventDefault(); b.click(); }
});
/* 터치패드로 두 손가락을 벌리거나 Ctrl을 누르고 휠을 돌리면 판의 크기가 바뀝니다. */
let turned = 0;
$("#game").addEventListener("wheel", e => {
  if (!e.ctrlKey || !tiles.length) return;
  e.preventDefault();
  turned = Math.sign(turned) === Math.sign(e.deltaY) ? turned + e.deltaY : e.deltaY;
  if (Math.abs(turned) < 30) return;
  const by = turned < 0 ? 1 : -1;
  turned = 0;
  if (!view) rescale(by, e.target.closest(".tile"));
  else if (by < 0) $('#one [data-key="out"]')?.click();
}, { passive: false });
addEventListener("resize", () => { if (S && (tab === "draw" || tab === "game")) render(); });

/* ───────── 시작 ───────── */
let lost = false;
async function poll() {
  try {
    const data = await (await fetch(`/api/state?v=${S?.version ?? 0}`)).json();
    if (lost) { lost = false; toast("다시 연결했습니다."); }
    if (data.same) return;
    const first = !S, before = T()?.id;
    S = data;
    if (T() && T().id !== before) {
      resetShow();
      show.seen = new Set([].concat(JSON.parse(localStorage.getItem(showKey()) || "[]")).filter(id => T().order.includes(id)));
    }
    if (first) {
      const want = location.hash.slice(2);
      go(["people", "draw", "rank"].includes(want) ? want : T() ? "draw" : "people");
    } else render();
  } catch (e) {
    if (!(e instanceof TypeError)) throw e;
    if (!lost) toast("서버와 연결이 끊겼습니다. 검은 창이 켜져 있는지 확인하세요.");
    lost = true;
  }
}

if (RECORDED) {
  S = RECORDED;
  show.seen = new Set(T().order);
  go("rank");
} else {
  show.mode = localStorage.getItem("gomoku-mode") || "grid";
  (async function loop() { await poll(); setTimeout(loop, 500); })();
}
