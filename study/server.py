"""RL 스터디 — 혼자 공부하는 학생을 위한 로컬 학습 도우미 서버.

    python study/server.py            브라우저가 자동으로 열립니다 (http://127.0.0.1:8484)
    python study/server.py --port 9000 --no-browser

표준 라이브러리만 사용합니다. 이 PC(127.0.0.1)에서만 접속할 수 있습니다.
"""
import argparse
import difflib
import html
import json
import mimetypes
import re
import sys
import tempfile
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

STUDY = Path(__file__).resolve().parent
ROOT = STUDY.parent
WEB, REC, DATA, SLIDES = STUDY / "web", STUDY / "recorded", STUDY / "data", ROOT / "slides"
sys.path.insert(0, str(STUDY))

import content  # noqa: E402
import engine  # noqa: E402
from content.dsl import compile_lesson  # noqa: E402

mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("font/woff2", ".woff2")
TMP = Path(tempfile.mkdtemp(prefix="rl-study-"))
MAX_BODY = 2_000_000


# ───────────────────────── 콘텐츠 ─────────────────────────
def slug(s):
    return s.replace("/", "_").replace(".py", "")


def load_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def run_record(file):
    return load_json(REC / "runs" / (slug("ch04/gridworld_play.py" if file == "common/gridworld.py" else file) + ".json")) if file else None


_compiled = {}


def get_lesson(lid):
    if lid not in content.LESSONS:
        return None
    if lid not in _compiled:
        d = compile_lesson(content.LESSONS[lid])
        d["trace"] = load_json(REC / "traces" / (slug(lid) + ".json"))
        d["notebook"] = load_json(REC / "notebooks" / (slug(lid) + ".json"))
        runs = run_record(d["file"]) or {}
        d["run"] = runs.get("base")
        for x in d["experiments"]:
            x["run"] = runs.get("exps", {}).get(x["title"])
        _compiled[lid] = d
    return _compiled[lid]


def curriculum():
    return [{"no": no, "title": title, "lessons": [{"id": l["id"], "title": l["title"], "file": l["file"], "deck": l["deck"], "slides": l["slides"],
                                                    "n": {"blanks": len(l["blanks"]), "bugs": len(l["bugs"]), "quiz": len(l["quiz"])}} for l in ls]}
            for no, title, ls in content.CHAPTERS]


_slides = {}


def slide_texts(deck):
    """슬라이드마다 읽을 수 있는 텍스트(수식은 TeX 그대로, 발표자 노트 포함)"""
    if deck not in _slides:
        p = SLIDES / deck
        if not re.fullmatch(r"ch\d\d_\w+\.html", deck) or not p.exists():
            return []
        out = []
        for s in re.findall(r'<section class="slide.*?</section>', p.read_text(encoding="utf-8"), re.S):
            s = re.sub(r'<img[^>]*alt="([^"]*)"[^>]*>', r" [그림: \1] ", s)
            s = re.sub(r'<aside class="notes">', "\n[노트] ", s)
            s = re.sub(r"</(h\d|p|li|tr|div|pre|table)>", "\n", s)
            s = html.unescape(re.sub(r"<[^>]+>", " ", s))
            out.append(re.sub(r"[ \t]*\n\s*", "\n", re.sub(r"[ \t]+", " ", s)).strip())
        _slides[deck] = out
    return _slides[deck]


# ───────────────────────── 프롬프트 조립 ─────────────────────────
def prompt_file(name):
    return (STUDY / "prompts" / (name + ".md")).read_text(encoding="utf-8")


def numbered(code):
    return "\n".join(f"L{i}: {l}" for i, l in enumerate(code.rstrip("\n").split("\n"), 1))


def clean_eq(tex):
    return re.sub(r"\\htmlData\{term=\w+\}", "", tex)


def lesson_context(d):
    out = [f"# 현재 레슨: {d['title']} ({d['id']})", f"목표: {d['goal']}"]
    for e in d["equations"]:
        out.append(f"\n[수식] {e['title']}: $${clean_eq(e['tex'])}$$" + (f"\n참고: {e['note']}" if e["note"] else ""))
        for t in e["terms"].values():
            refs = ", ".join(f"L{r['a']}" + (f"-{r['b']}" if r["b"] > r["a"] else "") for r in t["refs"])
            out.append(f"- {refs}: {t['desc']}")
    if d["caution"]:
        out.append(f"\n[주의할 점] {d['caution']}")
    out.append(f"\n[소스 코드] {d['file']}\n{numbered(d['source'])}")
    return "\n".join(out)


def record_context(d, limit=2600):
    parts = []
    r = d.get("run")
    if r:
        body = "\n".join(x for x in (r["stdout"].strip() and "출력:\n" + r["stdout"].strip(), r["summary"] and "학습 뒤 변수 요약:\n" + r["summary"], r["error"] and "오류: " + r["error"]) if x)
        parts.append(f"(원본 코드를 시드 0으로 실제 실행, {r['seconds']}초)\n{body[:limit]}")
    n = d.get("notebook")
    if n and n["stdout"].strip() and not (r and r["stdout"].strip()):
        parts.append(f"(notebooks/{n['notebook']} 셀 {n['cell']}에 저장된 출력)\n{n['stdout'].strip()[:limit]}")
    return "\n\n".join(parts)


def transcript(history):
    out = []
    for m in (history or [])[-8:]:
        who = "학생" if m.get("role") == "user" else "당신"
        out.append(f"<{who}>\n{str(m.get('text', ''))[:3500]}\n</{who}>")
    return "지금까지의 대화:\n" + "\n".join(out) + "\n\n" if out else ""


def cut(s, n=4000):
    return str(s or "")[:n]


def build_chat(b, d):
    mode = {"hint": "mode_hint", "teach": "mode_teachback"}.get(b.get("mode"))
    system = prompt_file("tutor") + ("\n" + prompt_file(mode) if mode else "") + "\n\n" + lesson_context(d)
    rec = record_context(d)
    if rec:
        system += "\n\n[실제 실행 기록]\n" + rec
    now = []
    texts, n = slide_texts(str(b.get("deck") or d["deck"])), b.get("slide")
    if isinstance(n, int) and 1 <= n <= len(texts):
        now.append(f"[학생이 보고 있는 슬라이드 {n}]\n{cut(texts[n - 1], 2500)}")
    sel = b.get("lines")
    if isinstance(sel, list) and len(sel) == 2 and all(isinstance(x, int) for x in sel):
        a, z = sel
        src = d["source"].split("\n")
        now.append(f"[학생이 선택한 코드 L{a}-{z}]\n" + "\n".join(f"L{i}: {src[i - 1]}" for i in range(max(1, a), min(len(src), z) + 1)))
    if b.get("step"):
        now.append(f"[한 걸음씩 실행 중인 위치]\n{cut(b['step'], 900)}")
    if b.get("extra"):
        now.append(cut(b["extra"], 9000))
    user = transcript(b.get("history")) + ("\n\n".join(now) + "\n\n" if now else "") + "<학생의 질문>\n" + cut(b.get("text"), 6000) + "\n</학생의 질문>"
    return system, user, True


def build_predict(b, d):
    code = cut(b.get("code") or d["source"], 30000).replace("\r\n", "\n")
    changed = code.rstrip() != d["source"].rstrip()
    user = [f"파일: {d['file']}\n\n[실행할 코드]\n{numbered(code)}"]
    if changed:
        diff = [l for l in difflib.unified_diff(d["source"].splitlines(), code.splitlines(), lineterm="", n=0) if not l.startswith(("---", "+++"))]
        user.append("[원본에서 바뀐 부분]\n" + cut("\n".join(diff), 5000))
    for m in sorted(set(re.findall(r"^from (common|ch\d\d)\.(\w+) import|^from (bandit) import", code, re.M))):
        p = ROOT / ("ch01/bandit.py" if m[2] else f"{m[0]}/{m[1]}.py")
        if p.exists():
            user.append(f"[import 되는 파일 {p.relative_to(ROOT).as_posix()}]\n{cut(p.read_text(encoding='utf-8'), 6000)}")
    rec = record_context(d)
    user.append(("[실제 실행 기록: 고치기 전 원본]\n" if changed else "[실제 실행 기록: 이 코드와 동일]\n") + rec if rec else "[실제 실행 기록]\n없음. 확실성을 낮게 잡으세요.")
    if b.get("guess"):
        user.append(f"[학생의 예상]\n{cut(b['guess'], 2000)}")
    user.append("위 코드의 실행 결과를 예측해 주세요.")
    return prompt_file("predict"), "\n\n".join(user), False


def build_grade(b, d):
    i = b.get("blank")
    if not isinstance(i, int) or not 0 <= i < len(d["blanks"]):
        raise ValueError("blank")
    q = d["blanks"][i]
    user = f"{d['file']} 의 코드:\n{numbered(d['source'])}\n\nL{q['line']} 의 빈칸: {q['pre'].strip()} ____ {q['post'].strip()}\n원래 코드: {q['answers'][0]}\n학생의 답: {cut(b.get('text'), 500)}"
    return prompt_file("grade"), user, False


BUILD = {"chat": build_chat, "predict": build_predict, "grade": build_grade}


# ───────────────────────── 저장(학습 기록) ─────────────────────────
_lock = threading.Lock()


def read_progress():
    return load_json(DATA / "progress.json") or {}


def write_progress(obj):
    with _lock:
        DATA.mkdir(parents=True, exist_ok=True)
        tmp = DATA / "progress.json.tmp"
        tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")
        tmp.replace(DATA / "progress.json")


# ───────────────────────── HTTP ─────────────────────────
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; "
       "connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'")
STATIC = {"/slides/": SLIDES, "/img/": REC / "img", "/": WEB}


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "RLStudy"

    def log_message(self, *a):
        pass

    # 다른 웹사이트가 이 로컬 서버를 몰래 부르지 못하게 막는다 (DNS rebinding · CSRF)
    def allowed(self):
        port = self.server.server_address[1]
        hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        if self.headers.get("Host") not in hosts:
            return False
        origin = self.headers.get("Origin")
        return origin is None or origin in {"http://" + h for h in hosts}

    def send(self, code, body, ctype="application/json; charset=utf-8", extra=()):
        data = body if isinstance(body, bytes) else (body if isinstance(body, str) else json.dumps(body, ensure_ascii=False)).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        for k, v in extra:
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def do_GET(self):
        if not self.allowed():
            return self.send(403, {"error": "forbidden"})
        path = unquote(urlsplit(self.path).path)
        if path == "/api/curriculum":
            return self.send(200, curriculum())
        if path.startswith("/api/lesson/"):
            d = get_lesson(path[len("/api/lesson/"):])
            return self.send(200, d) if d else self.send(404, {"error": "no lesson"})
        if path == "/api/status":
            return self.send(200, engine.status())
        if path == "/api/progress":
            return self.send(200, read_progress())
        self.static("/index.html" if path == "/" else path)

    do_HEAD = do_GET

    def static(self, path):
        prefix = next(p for p in STATIC if path.startswith(p))
        base = STATIC[prefix].resolve()
        f = (base / path[len(prefix):]).resolve()
        if not f.is_relative_to(base) or not f.is_file():
            return self.send(404, "not found", "text/plain; charset=utf-8")
        ctype = mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype.endswith(("json", "javascript")):
            ctype += "; charset=utf-8"
        heavy = "/vendor/" in path or prefix == "/img/"
        extra = [("Cache-Control", "max-age=86400" if heavy else "no-cache")]
        if prefix == "/":
            extra.append(("Content-Security-Policy", CSP))
        self.send(200, f.read_bytes(), ctype, extra)

    def do_POST(self):
        if not self.allowed() or not self.headers.get("Content-Type", "").startswith("application/json"):
            return self.send(403, {"error": "forbidden"})
        try:
            n = int(self.headers.get("Content-Length", 0))
            if n > MAX_BODY:
                return self.send(413, {"error": "too large"})
            b = json.loads(self.rfile.read(n) or b"{}")
            if not isinstance(b, dict):
                raise ValueError
        except ValueError:
            return self.send(400, {"error": "bad json"})
        path = urlsplit(self.path).path
        if path == "/api/progress":
            write_progress(b)
            return self.send(200, {"ok": True})
        if path == "/api/stop":
            a = engine.Ask.live.get(str(b.get("id")))
            if a:
                a.stop()
            return self.send(200, {"ok": bool(a)})
        if path == "/api/ask":
            return self.ask(b)
        self.send(404, {"error": "not found"})

    def ask(self, b):
        d = get_lesson(str(b.get("lesson")))
        kind, qid = b.get("kind"), str(b.get("id", ""))
        if not d or kind not in BUILD or not re.fullmatch(r"[a-z0-9-]{6,40}", qid):
            return self.send(400, {"error": "bad request"})
        try:
            system, user, tools = BUILD[kind](b, d)
            a = engine.Ask(qid, system, user, str(b.get("model", "sonnet")), tools, "medium" if kind == "predict" else "low", TMP)
        except ValueError:
            return self.send(400, {"error": "bad request"})
        except OSError:
            return self.send(503, {"kind": "install", "message": "Claude Code를 찾지 못했습니다. 설정(⚙)의 안내에 따라 설치한 뒤 다시 시도해 주세요."})
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        try:
            for e in a.events():
                self.wfile.write(b"data: " + json.dumps(e, ensure_ascii=False).encode("utf-8") + b"\n\n")
                self.wfile.flush()
        except OSError:      # 학생이 창을 닫음 → claude 도 함께 종료해 사용량을 아낀다
            pass
        finally:
            a.close()


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False


def main():
    for s in (sys.stdout, sys.stderr):
        if hasattr(s, "reconfigure"):
            s.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="RL 스터디 학습 도우미")
    ap.add_argument("--port", type=int, default=8484)
    ap.add_argument("--no-browser", action="store_true")
    ap.add_argument("--data", type=Path, help="학습 기록을 저장할 폴더 (기본: study/data)")
    o = ap.parse_args()
    if o.data:
        global DATA
        DATA = o.data.resolve()
    for port in [o.port, *range(o.port + 1, o.port + 20)]:
        try:
            srv = Server(("127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    else:
        sys.exit("사용할 수 있는 포트를 찾지 못했습니다. --port 로 다른 번호를 지정해 주세요.")
    url = f"http://127.0.0.1:{port}/"
    print(f"\n  RL 스터디가 열렸습니다 →  {url}\n  이 창을 닫거나 Ctrl+C 를 누르면 종료됩니다.\n", flush=True)
    if not o.no_browser:
        threading.Timer(0.4, webbrowser.open, [url]).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        for a in list(engine.Ask.live.values()):
            a.stop()
        time.sleep(0.1)


if __name__ == "__main__":
    main()
