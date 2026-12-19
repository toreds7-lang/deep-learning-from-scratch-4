"""오목 강화 학습 토너먼트 — 강사용 대회 진행 서버.

    python tournament/server.py               브라우저가 자동으로 열립니다
    python tournament/server.py --workers 2   동시에 치르는 경기 수를 정합니다

이 PC(127.0.0.1)에서만 접속할 수 있습니다.
"""
import argparse
import csv
import io
import json
import sys
import threading
import time
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))

from engine import HERE, HOME, Engine  # noqa: E402
from entries import BadSubmission  # noqa: E402

WEB = HERE / "web"
FONT = HOME.parent / "slides" / "assets" / "vendor" / "fonts" / "PretendardVariable.woff2"  # 없으면 기본 글꼴
STATIC = {"/": ("index.html", "text/html; charset=utf-8"), "/app.js": ("app.js", "text/javascript; charset=utf-8"),
          "/app.css": ("app.css", "text/css; charset=utf-8")}
MAX_UPLOAD = 300_000_000
engine = None


def export_html(state):
    """기록을 안에 담은 HTML 파일 하나를 만듭니다. 인터넷이나 서버 없이 다시 볼 수 있습니다."""
    t = state["tournament"]
    players = {k: {f: p[f] for f in ("id", "seed", "name", "about", "vs")} for k, p in t["players"].items()}
    matches = {k: {f: v for f, v in m.items() if f != "live"} for k, m in t["matches"].items()}
    data = {"tournament": {**t, "players": players, "matches": matches}, "rules": state["rules"], "entries": [], "version": 0}
    blob = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
    page = (WEB / "index.html").read_text(encoding="utf-8")
    css, js = ((WEB / f).read_text(encoding="utf-8") for f in ("app.css", "app.js"))
    css = "\n".join(line for line in css.splitlines() if not line.startswith("@font-face"))  # 보는 사람의 글꼴을 씁니다
    page = page.replace('<link rel="stylesheet" href="/app.css">', f"<style>{css}</style>")
    return page.replace('<script src="/app.js"></script>', f"<script>window.RECORDED = {blob}</script>\n<script>{js}</script>")


def export_csv(state):
    t = state["tournament"]
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(["순위", "이름", "시드", "기본 에이전트 상대 점수", "규칙 봇 상대 점수", "학습 전 자신 상대 점수",
                "본선 승", "본선 무", "본선 패", "소개"])
    for row in t["ranking"]:
        p = t["players"][row["player"]]
        wins = draws = losses = 0
        for m in t["matches"].values():
            for side in "ab":
                if m[side] == p["id"]:
                    wins += sum(g["winner"] == side for g in m["games"])
                    draws += sum(g["winner"] is None for g in m["games"])
                    losses += sum(g["winner"] not in (side, None) for g in m["games"])
        cells = [row["rank"], p["name"], p["seed"], *(p["vs"][k] for k in ("starter", "rule", "untrained")),
                 wins, draws, losses, p["about"]]
        # 엑셀이 = 같은 글자로 시작하는 칸을 수식으로 실행하지 않게 합니다.
        w.writerow(["'" + c if isinstance(c, str) and c[:1] in "=+-@\t\r" else c for c in cells])
    return out.getvalue()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def allowed(self):
        """다른 웹사이트가 이 서버에 요청을 보내 코드를 실행시키지 못하게 막습니다."""
        port = self.server.server_address[1]
        hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        origin = self.headers.get("Origin")
        return self.headers.get("Host") in hosts and (origin is None or origin in {f"http://{h}" for h in hosts})

    def send(self, data=b"", ctype="application/json; charset=utf-8", status=200, **headers):
        if not isinstance(data, bytes):
            data = (data if isinstance(data, str) else json.dumps(data, ensure_ascii=False)).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for k, v in headers.items():
            self.send_header(k.replace("_", "-"), v)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        url = urlsplit(self.path)
        query = parse_qs(url.query)
        if not self.allowed():
            return self.send({"error": "허용되지 않은 요청입니다."}, status=403)
        if url.path in STATIC:
            name, ctype = STATIC[url.path]
            return self.send((WEB / name).read_bytes(), ctype)
        if url.path == "/font.woff2" and FONT.exists():
            return self.send(FONT.read_bytes(), "font/woff2")
        if url.path == "/api/home":
            return self.send({"home": str(engine.home)})
        if url.path == "/api/state":
            if query.get("v") == [str(engine.version)]:
                return self.send({"same": True})
            return self.send(engine.state())
        if url.path in ("/api/result.html", "/api/result.csv"):
            state = engine.state()
            if not state["tournament"] or not state["tournament"]["ranking"]:
                return self.send({"error": "아직 끝나지 않은 대회입니다."}, status=404)
            html = url.path.endswith(".html")
            body = export_html(state) if html else "\ufeff" + export_csv(state)
            name = quote(f"오목대회_{state['tournament']['id']}.{'html' if html else 'csv'}")
            return self.send(body, "text/html; charset=utf-8" if html else "text/csv; charset=utf-8",
                             Content_Disposition=f"attachment; filename*=UTF-8''{name}")
        self.send({"error": "없는 주소입니다."}, status=404)

    def do_POST(self):
        url = urlsplit(self.path)
        size = int(self.headers.get("Content-Length") or 0)
        if not self.allowed() or self.headers.get("X-Gomoku") != "1" or size > MAX_UPLOAD:
            self.close_connection = True
            return self.send({"error": "허용되지 않은 요청입니다."}, status=403)
        body = self.rfile.read(size)
        try:
            if url.path == "/api/upload":
                name = parse_qs(url.query).get("name", ["제출물.zip"])[0]
                return self.send({"replaced": engine.upload(name, body)})
            args = json.loads(body or b"{}")
            actions = {
                "/api/rescan": engine.rescan,
                "/api/entry": lambda: engine.set_entry(args["id"], args.get("include"), args.get("approve", False)),
                "/api/recheck": lambda: engine.recheck(args["id"]),
                "/api/demo": lambda: engine.set_demo(args["on"]),
                "/api/create": lambda: engine.create(args["games"], args["seeding"], args["third"]),
                "/api/close": engine.close_tournament,
                "/api/reset": engine.reset,
            }
            if url.path not in actions:
                return self.send({"error": "없는 주소입니다."}, status=404)
            return self.send({"ok": True, "result": actions[url.path]()})
        except (BadSubmission, ValueError) as e:
            return self.send({"error": str(e)}, status=400)
        except KeyError:
            return self.send({"error": "찾을 수 없는 참가자입니다. 화면을 새로 고쳐 주세요."}, status=400)


def running_home(address):
    """이 주소에 켜져 있는 대회 프로그램이 쓰는 폴더. 다른 프로그램이면 None입니다."""
    try:
        with urllib.request.urlopen(address + "/api/home", timeout=2) as res:
            return json.load(res).get("home")
    except (OSError, ValueError, AttributeError):
        return None


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False  # Windows에서 두 서버가 같은 포트를 함께 쓰는 것을 막습니다


def stay_awake():
    """켜져 있는 동안 Windows가 절전 모드로 들어가지 않게 합니다. 잠들면 두던 에이전트가 시간 초과로 집니다."""
    if sys.platform == "win32":
        import ctypes
        ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)  # ES_CONTINUOUS | ES_SYSTEM_REQUIRED


def main():
    global engine
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8585)
    parser.add_argument("--workers", type=int, default=None, help="동시에 치르는 경기 수")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--home", type=Path, default=HOME, help=argparse.SUPPRESS)  # 시험용 폴더
    args = parser.parse_args()

    home = str(args.home.resolve())
    for port in range(args.port, args.port + 20):
        address = f"http://127.0.0.1:{port}"
        try:
            server = Server(("127.0.0.1", port), Handler)
            break
        except OSError:
            if running_home(address) == home:  # 같은 대회를 두 번 켜면 기록이 엉키므로 켜져 있는 화면을 엽니다
                print(f"\n  이미 켜져 있습니다: {address}\n")
                if not args.no_browser:
                    webbrowser.open(address)
                return
    else:
        sys.exit("빈 포트를 찾지 못했습니다.")

    engine = Engine(Path(home), args.workers)
    print(f"\n  오목 토너먼트: {address}\n  이 창을 닫으면 대회가 멈춥니다. 다시 켜면 이어서 진행합니다.\n", flush=True)
    if not args.no_browser:
        threading.Thread(target=lambda: (time.sleep(0.5), webbrowser.open(address)), daemon=True).start()
    stay_awake()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        engine.stop()


if __name__ == "__main__":
    main()
