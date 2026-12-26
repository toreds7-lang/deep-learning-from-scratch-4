"""학습 도우미 서버 테스트. 실제 Claude 대신 가짜 claude 를 써서 사용량이 들지 않습니다.

    python -m unittest discover study/tests
"""
import http.client
import json
import os
import stat
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path

STUDY = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDY))
import content  # noqa: E402
import engine  # noqa: E402
import server  # noqa: E402

FAKE = r'''
import json, sys, time
prompt = sys.stdin.buffer.read().decode("utf-8")
args = sys.argv[1:]
system = open(args[args.index("--system-prompt-file") + 1], encoding="utf-8").read()
def out(o): print(json.dumps(o), flush=True)
def say(t): out({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": t}}})
if "로그인테스트" in prompt:
    out({"type": "result", "is_error": True, "result": "Not logged in. Please run /login"}); sys.exit(1)
if "느린테스트" in prompt:
    say("시작")
    while True: time.sleep(0.1); open(sys.argv[0] + ".alive", "a").write(".")
if "되돌려줘" in prompt:
    say(json.dumps({"prompt": prompt, "system": system, "args": args})); out({"type": "result", "is_error": False, "result": ""}); sys.exit()
out({"type": "rate_limit_event", "rate_limit_info": {"status": "allowed", "unifiedWindows": {"five_hour": {"utilization": 0.25, "resetsAt": 1}}}})
out({"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "Read", "input": {"file_path": "ch06/sarsa.py"}}]}})
for t in ("안녕", "하세요"): say(t)
out({"type": "result", "is_error": False, "result": "안녕하세요"})
'''


def make_fake(folder):
    py = folder / "fake_claude.py"
    py.write_text(FAKE, encoding="utf-8")
    if os.name == "nt":      # npm 으로 설치한 claude.cmd 처럼 배치 파일을 거치게 한다
        exe = folder / "claude.cmd"
        exe.write_text(f'@"{sys.executable}" "{py}" %*\n')
    else:
        exe = folder / "claude"
        exe.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{py}" "$@"\n')
        exe.chmod(exe.stat().st_mode | stat.S_IXUSR)
    return exe, py


class StudyTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="rl-study-test-"))
        cls.exe, cls.py = make_fake(cls.tmp)
        os.environ["CLAUDE_BIN"] = str(cls.exe)
        server.DATA = cls.tmp / "data"
        cls.srv = server.Server(("127.0.0.1", 0), server.Handler)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def req(self, method, path, body=None, headers=None, raw=False):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=30)
        h = {"Content-Type": "application/json"} if body is not None else {}
        h.update(headers or {})
        c.request(method, path, json.dumps(body).encode() if body is not None else None, h)
        r = c.getresponse()
        data = r.read()
        c.close()
        return r if raw else (r.status, data)

    def ask(self, text, **kw):
        status, data = self.req("POST", "/api/ask", {"id": "test-" + str(time.time_ns()), "lesson": "ch06/sarsa", "kind": "chat", "text": text, **kw})
        if status != 200:
            return status, json.loads(data)
        return status, [json.loads(x[6:]) for x in data.decode("utf-8").split("\n\n") if x]

    # ── 콘텐츠 ──
    def test_every_lesson_is_served(self):
        _, data = self.req("GET", "/api/curriculum")
        ids = [l["id"] for c in json.loads(data) for l in c["lessons"]]
        self.assertEqual(ids, list(content.LESSONS))
        for lid in ids:
            status, data = self.req("GET", "/api/lesson/" + lid)
            d = json.loads(data)
            self.assertEqual(status, 200, lid)
            self.assertTrue(d["source"] and d["equations"] and d["flow"], lid)
            for b in d["bugs"]:
                self.assertNotEqual(b["good"].strip(), b["bad"].strip(), lid)
            for x in d["experiments"]:
                self.assertIsNotNone(x["run"], f"{lid}: '{x['title']}' 실행 기록 없음 → record.py run")
                self.assertFalse(x["run"]["error"], lid)

    # ── 보안 ──
    def test_rejects_other_sites(self):
        self.assertEqual(self.req("GET", "/api/status", headers={"Host": "evil.example"})[0], 403)
        self.assertEqual(self.req("GET", "/api/progress", headers={"Origin": "http://evil.example"})[0], 403)
        self.assertEqual(self.req("POST", "/api/progress", {}, {"Origin": "http://evil.example"})[0], 403)
        self.assertEqual(self.req("POST", "/api/ask", {}, {"Content-Type": "text/plain"})[0], 403)

    def test_static_files_stay_inside(self):
        for p in ("/../server.py", "/..%2fserver.py", "/slides/..%2f..%2fREADME.md", "/%2e%2e/engine.py", "/slides/..%5c..%5cREADME.md", "/img/../../data/progress.json", "/C:/Windows/win.ini"):
            self.assertEqual(self.req("GET", p)[0], 404, p)
        r = self.req("GET", "/", raw=True)
        self.assertEqual(r.status, 200)
        self.assertIn("script-src 'self'", r.getheader("Content-Security-Policy"))
        self.assertEqual(self.req("GET", "/slides/ch06_td.html")[0], 200)

    def test_status_hides_account(self):
        real = engine.subprocess.run

        class R:
            def __init__(self, s): self.stdout = s
        engine.subprocess.run = lambda cmd, **k: R("9.9.9 (Claude Code)" if "--version" in cmd else json.dumps({"loggedIn": True, "email": "a@b.c", "orgName": "Org", "subscriptionType": "pro"}))
        try:
            s = engine.status()
        finally:
            engine.subprocess.run = real
        self.assertTrue(s["ready"])
        self.assertNotIn("a@b.c", json.dumps(s))
        self.assertNotIn("Org", json.dumps(s))

    def test_bad_requests(self):
        self.assertEqual(self.ask("x", lesson="nope")[0], 400)
        self.assertEqual(self.ask("x", kind="shell")[0], 400)
        self.assertEqual(self.ask("x", kind="grade", blank=99)[0], 400)
        self.assertEqual(self.ask("x", id="../../x")[0], 400)

    # ── 학습 기록 ──
    def test_progress_roundtrip(self):
        obj = {"last": "ch06/sarsa", "notes": [{"text": "한글 ε"}]}
        self.assertEqual(self.req("POST", "/api/progress", obj)[0], 200)
        self.assertEqual(json.loads(self.req("GET", "/api/progress")[1]), obj)

    # ── 튜터 ──
    def test_chat_stream(self):
        _, ev = self.ask("안녕")
        self.assertEqual([e["type"] for e in ev], ["usage", "tool", "delta", "delta", "done"])
        self.assertEqual("".join(e.get("text", "") for e in ev), "안녕하세요")

    def test_prompt_carries_what_the_student_sees(self):
        code = "        target = reward + self.gamma * next_q"
        n = server.get_lesson("ch06/sarsa")["source"].split("\n").index(code) + 1
        _, ev = self.ask("되돌려줘", deck="ch06_td.html", slide=18, lines=[n, n + 1], step="STEP위치", extra="EXTRA내용", mode="hint", history=[{"role": "user", "text": "이전질문"}])
        got = json.loads(ev[0]["text"])
        for s in ("슬라이드 18", "Q 러닝의 특징", f"L{n}: {code}", "STEP위치", "EXTRA내용", "이전질문"):
            self.assertIn(s, got["prompt"])
        self.assertIn("ch06/sarsa.py", got["system"])
        self.assertNotIn("htmlData", got["system"])
        a = got["args"]
        self.assertEqual(a[a.index("--tools") + 1], "Read,Grep,Glob")
        self.assertIn("--restricted", a)
        self.assertFalse(any("dangerously" in x for x in a))

    def test_predict_has_no_tools_and_shows_changes(self):
        src = server.get_lesson("ch06/sarsa")["source"]
        _, ev = self.ask("", kind="predict", code=src.replace("self.alpha = 0.1", "self.alpha = 0.3") + "\n# 되돌려줘", guess="내예상")
        got = json.loads(ev[0]["text"])
        self.assertIn("+        self.alpha = 0.3", got["prompt"])
        self.assertIn("내예상", got["prompt"])
        self.assertEqual(got["args"][got["args"].index("--tools") + 1], "")

    def test_login_error_is_explained(self):
        _, ev = self.ask("로그인테스트")
        self.assertEqual((ev[-1]["type"], ev[-1]["kind"]), ("error", "login"))
        self.assertIn("claude auth login", ev[-1]["message"])

    def test_missing_claude(self):
        real = engine.find_claude
        engine.find_claude = lambda: None
        try:
            status, body = self.ask("x")
        finally:
            engine.find_claude = real
        self.assertEqual((status, body["kind"]), (503, "install"))

    def alive(self):
        f = Path(str(self.py) + ".alive")
        size = lambda: f.stat().st_size if f.exists() else 0
        a = size()
        time.sleep(0.8)
        return size() > a

    def start_slow(self, qid):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=20)
        c.request("POST", "/api/ask", json.dumps({"id": qid, "lesson": "ch06/sarsa", "kind": "chat", "text": "느린테스트"}), {"Content-Type": "application/json"})
        r = c.getresponse()
        self.assertIn("시작", r.readline().decode("utf-8"))
        time.sleep(0.4)
        self.assertTrue(self.alive())
        return c, r

    def test_stop_ends_claude(self):
        c, r = self.start_slow("test-stop-1")
        self.assertEqual(json.loads(self.req("POST", "/api/stop", {"id": "test-stop-1"})[1]), {"ok": True})
        self.assertIn('"stopped": true', r.read().decode("utf-8"))
        self.assertFalse(self.alive(), "멈춘 뒤에도 claude 가 계속 실행됨")
        self.assertFalse(engine.Ask.live)
        self.assertEqual(list(server.TMP.glob("system-test-stop-1*")), [])


if __name__ == "__main__":
    unittest.main()
