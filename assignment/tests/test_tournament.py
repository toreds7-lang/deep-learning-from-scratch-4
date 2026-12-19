"""대진표, 제출물 읽기, 심판, 대회 진행을 시험합니다.

    python -m unittest discover tests
"""
import io
import json
import shutil
import sys
import tempfile
import time
import unittest
import zipfile
from pathlib import Path

HOME = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(HOME / "tournament"), str(HOME / "student")]

import bracket  # noqa: E402
import engine as eng  # noqa: E402
import entries  # noqa: E402
import numpy as np  # noqa: E402
import referee  # noqa: E402
from gomoku import Gomoku  # noqa: E402

BOT = "import numpy as np\nclass Agent:\n    def __init__(self, weights=None): pass\n    def act(self, state):\n        {}\n"
FIRST = BOT.format("return int(np.flatnonzero(state.reshape(-1) == 0)[0])")
LAST = BOT.format("return int(np.flatnonzero(state.reshape(-1) == 0)[-1])")


def make_zip(files, utf8=True):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, data in files.items():
            z.writestr(name, data)
    return buf.getvalue()


def play_out(draw, stronger=min):
    """대국 없이 시드가 높은 쪽이 이긴 것으로 처리합니다."""
    played = 0
    while ms := bracket.ready(draw["matches"]):
        for m in ms:
            m.update(status="done", by="score", winner=stronger(m["a"], m["b"]))
            played += 1
        bracket.advance(draw["matches"])
    return played


class Bracket(unittest.TestCase):
    def test_every_size(self):
        for n in range(2, 70):
            for third in (False, True):
                with self.subTest(n=n, third=third):
                    draw = bracket.build(list(range(1, n + 1)), third)
                    first = [draw["matches"][i] for i in draw["rounds"][0]]
                    byes = [m["winner"] for m in first if m["by"] == "bye"]
                    size = 2 ** len(draw["rounds"])
                    self.assertEqual(sorted(byes), list(range(1, size - n + 1)))  # 부전승은 상위 시드부터
                    self.assertTrue(all(m["a"] for m in first))                   # 빈자리끼리 만나지 않음
                    played = play_out(draw)
                    self.assertEqual(played, n - 1 + ("third" in draw["matches"]))
                    self.assertEqual(len(draw["order"]), played)
                    rank = bracket.ranking(draw)
                    self.assertEqual(sorted(p for _, p in rank), list(range(1, n + 1)))
                    self.assertEqual(rank[:2], [(1, 1), (2, 2)])
                    for i, (r, _) in enumerate(rank):
                        self.assertTrue(r == i + 1 or r == rank[i - 1][0])

    def test_order_respects_dependencies(self):
        draw = bracket.build(list(range(1, 14)))
        seen = {m["id"] for m in draw["matches"].values() if m["by"] == "bye"}
        for mid in draw["order"]:
            self.assertTrue(set(draw["matches"][mid]["from"] or []) <= seen)
            seen.add(mid)
        self.assertEqual(draw["order"][-1], draw["rounds"][-1][0])

    def test_ranking_waits_for_every_match(self):
        self.assertEqual(bracket.ranking(bracket.build([1, 2, 3, 4, 5])), [])


class Rules(unittest.TestCase):
    def test_all_lines_win(self):
        for start, step in ((0, 1), (4, 9), (0, 10), (4, 8)):
            env = Gomoku()
            others = iter(a for a in (80, 78, 71, 69) if a not in {start + step * k for k in range(5)})
            for k in range(5):
                _, reward, done = env.step(start + step * k)
                if k < 4:
                    env.step(next(others))
            self.assertTrue(done and reward == 1 and env.winner == 1)
            self.assertEqual(env.line, [start + step * k for k in range(5)])

    def test_line_does_not_wrap_around_the_edge(self):
        env = Gomoku()
        for a, b in zip((5, 6, 7, 8, 9), (40, 42, 60, 62, 64)):
            env.step(a)
            self.assertFalse(env.done)
            env.step(b)

    def test_state_is_from_the_movers_view(self):
        env = Gomoku()
        state, _, _ = env.step(40)
        self.assertEqual(state[4, 4], -1)
        state, _, _ = env.step(41)
        self.assertEqual((state[4, 4], state[4, 5]), (1, -1))
        self.assertTrue(np.array_equal(Gomoku.from_state(state).state(), state))


class Folder(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def agent(self, name, code):
        d = self.tmp / name
        d.mkdir()
        (d / "agent.py").write_text(code, encoding="utf-8")
        return d


class Referee(Folder):
    def play(self, code, games=2, rival=FIRST):
        out = []
        with referee.Player(self.agent("a", code)) as a, referee.Player(self.agent("b", rival)) as b:
            for record in referee.play_pairs(a, b, 1):
                out.append(record)
                if len(out) == games:
                    return out

    def test_faults_lose_only_that_game(self):
        cases = {"illegal": "return 999", "error": "raise RuntimeError('boom')", "timeout": "import time; time.sleep(60)"}
        saved, referee.RESERVE = referee.RESERVE, 0.3
        try:
            for reason, body in cases.items():
                with self.subTest(reason):
                    self.tmp = Path(tempfile.mkdtemp())
                    games = self.play(BOT.format(body))
                    self.assertEqual([(g["winner"], g["reason"]) for g in games], [("b", reason)] * 2)
        finally:
            referee.RESERVE = saved
        self.assertIn("boom", self.play_error())

    def play_error(self):
        self.tmp = Path(tempfile.mkdtemp())
        return self.play(BOT.format("raise RuntimeError('boom')"))[0]["detail"]

    def test_prints_do_not_break_the_protocol(self):
        noisy = "print('hi')\n" + BOT.format("print('생각 중'); import os; os.write(1, b'raw'); return int(np.flatnonzero(state.reshape(-1) == 0)[-1])")
        self.assertTrue(all(g["reason"] in ("five", "draw") for g in self.play(noisy)))

    def test_broken_agents_do_not_start(self):
        for code in ("import nothing_here", "class Agent:\n  def __init__(self, w): raise ValueError", "x = ", "import os; os._exit(3)"):
            with self.subTest(code):
                self.tmp = Path(tempfile.mkdtemp())
                self.assertEqual(self.play(code, 1)[0]["reason"], "start")

    def test_colours_swap_from_the_same_opening(self):
        games = self.play(LAST, 4)
        self.assertEqual([g["black"] for g in games], ["a", "b", "a", "b"])
        self.assertEqual([g["start"] for g in games], [0, 0, 2, 2])
        self.assertEqual(games[2]["moves"][:2], games[3]["moves"][:2])

    def test_bundled_gomoku_wins_over_a_tampered_copy(self):
        d = self.agent("cheat", BOT.format("import gomoku; return 999 if hasattr(gomoku, 'FAKE') else int(np.flatnonzero(state.reshape(-1) == 0)[0])"))
        (d / "gomoku.py").write_text("FAKE = 1", encoding="utf-8")
        with referee.Player(d) as a, referee.Player(self.agent("b", LAST)) as b:
            self.assertNotEqual(next(referee.play_pairs(a, b, 1))["reason"], "illegal")


class Entries(Folder):
    def names(self, files, name="홍길동"):
        return [(n, sorted(f)) for n, f in entries.find_agents(entries.zip_files(make_zip(files)), name)]

    def test_layouts(self):
        flat = {"agent.py": FIRST, "weights.pt": b"w"}
        both = ["agent.py", "weights.pt"]
        self.assertEqual(self.names(flat), [("홍길동", both)])
        self.assertEqual(self.names({f"student/{k}": v for k, v in flat.items()}), [("홍길동", both)])
        kit = {**flat, "bots/rule/agent.py": LAST, "referee.py": "import subprocess", "check.py": "", "gomoku.py": ""}
        self.assertEqual(self.names(kit), [("홍길동", both)])
        self.assertEqual(self.names({**flat, "name.txt": "김철수"}, "제출"), [("김철수", both)])

    def test_class_bundle_from_an_lms(self):
        inner = make_zip({"agent.py": FIRST})
        got = self.names({"김철수_123_assignsubmission_file/김철수.zip": inner, "이영희_9_assignsubmission_file/이영희.zip": inner})
        self.assertEqual([n for n, _ in got], ["김철수", "이영희"])
        got = self.names({"김철수_123_assignsubmission_file_/agent.py": FIRST, "이영희_9_assignsubmission_file_/agent.py": LAST})
        self.assertEqual([n for n, _ in got], ["김철수", "이영희"])

    def test_unsafe_paths_are_dropped(self):
        files = entries.zip_files(make_zip({"../evil.py": "x", "/abs.py": "x", "C:/x.py": "x", "ok/agent.py": FIRST}))
        self.assertEqual(list(files), ["ok/agent.py"])

    def test_windows_korean_names(self):
        data = make_zip({"AAAA/agent.py": FIRST, "BBBB/agent.py": LAST})
        data = data.replace(b"AAAA", "철수".encode("cp949")).replace(b"BBBB", "영희".encode("cp949"))
        self.assertEqual([n for n, _ in entries.find_agents(entries.zip_files(data), "x")], ["영희", "철수"])

    def test_scan(self):
        def lines(code):
            return [n for _, n, _ in entries.scan({"agent.py": code.encode()})]
        self.assertEqual(lines("import numpy as np, torch\nx = [1]\nx.remove(1)\nopen('a').read()\nopen('a', 'rb')\nimport re\nre.compile('a')"), [])
        self.assertEqual(lines("import os\nos.remove('a')\nimport subprocess\neval('1')\nfrom os import system\nopen('a', 'w')"), [2, 3, 4, 5, 6])
        self.assertEqual(entries.scan({"agent.py": (HOME / "student" / "agent.py").read_bytes()}), [])


class Handout(unittest.TestCase):
    """나누어 주는 파일의 사본들이 서로 어긋나지 않았는지 봅니다."""

    def test_copies_match(self):
        same = lambda *paths: self.assertEqual(len({(HOME / p).read_bytes() for p in paths}), 1, paths)
        same("student/agent.py", "student/bots/starter/agent.py", "tournament/demo/starter/agent.py")
        same("student/bots/starter/weights.pt", "tournament/demo/starter/weights.pt")
        same("tournament/demo/cnn/agent.py", "tournament/demo/cnn_search/cnn.py")
        same("tournament/demo/cnn/weights.pt", "tournament/demo/cnn_search/weights.pt")

    def test_numbers_in_the_guide(self):
        text = (HOME / "student" / "README.md").read_text(encoding="utf-8")
        for phrase in (f"한 수에 {referee.TIME_LIMIT:g}초", f"여유 시간 {referee.RESERVE:g}초", f"{eng.CHECK_GAMES}판씩"):
            self.assertIn(phrase, text)


class Tournament(Folder):
    def wait(self, done, seconds=180):
        end = time.time() + seconds
        while time.time() < end:
            self.assertEqual(self.engine.error, "")
            if done():
                return
            time.sleep(0.1)
        self.fail("시간 안에 끝나지 않았습니다.")

    def start(self):
        self.engine = eng.Engine(self.tmp, workers=3)
        self.addCleanup(self.engine.stop)

    def test_five_entrants_one_broken_and_resume(self):
        (self.tmp / "submissions").mkdir()
        for name, code in {"가": FIRST, "나": LAST, "다": FIRST + "\n#", "라": "x =", "마": LAST + "\n#", "바": "import subprocess\n" + FIRST}.items():
            (self.tmp / "submissions" / f"{name}.zip").write_bytes(make_zip({"agent.py": code}))
        (self.tmp / "submissions" / "깨짐.zip").write_bytes(b"nope")
        self.start()
        status = lambda: {e["name"]: e["status"] for e in self.engine.entries.values()}
        self.assertEqual(status()["바"], "review")      # 확인 전에는 실행하지 않음
        self.assertEqual([p["file"] for p in self.engine.problems], ["깨짐.zip"])
        with self.assertRaises(ValueError):
            self.engine.create()
        self.engine.set_entry(next(i for i, e in self.engine.entries.items() if e["name"] == "바"), approve=True)
        self.wait(lambda: not {"queued", "running", "review"} & set(status().values()))
        self.assertEqual(status(), {"가": "ok", "나": "ok", "다": "ok", "라": "error", "마": "ok", "바": "ok"})

        self.engine.create(games=2)
        t = self.engine.tournament
        self.assertEqual(len(t["players"]), 5)
        self.wait(lambda: any(m["games"] for m in t["matches"].values()))
        self.engine.stop()                              # 대회 중에 꺼짐
        time.sleep(0.5)
        self.start()                                    # 다시 켜면 이어서 진행
        self.wait(lambda: self.engine.tournament["ranking"])
        t = self.engine.tournament
        self.assertEqual([r["rank"] for r in t["ranking"]], [1, 2, 3, 4, 5])
        self.assertEqual(sum(m["by"] == "bye" for m in t["matches"].values()), 3)
        for m in t["matches"].values():
            self.assertIn(m["winner"], (m["a"], m["b"]))
        json.dumps(self.engine.state())

        import server
        page, table = server.export_html(self.engine.state()), server.export_csv(self.engine.state())
        self.assertIn("window.RECORDED", page)
        self.assertNotIn("/app.js", page)
        self.assertEqual(len(table.strip().splitlines()), 6)

        shelf = self.engine.reset()                     # 모두 비우기. 제출물과 기록은 남습니다
        self.assertEqual((self.engine.entries, self.engine.tournament, self.engine.problems), ({}, None, []))
        self.assertEqual(list((self.tmp / "submissions").iterdir()), [])
        self.assertEqual(len(list((self.tmp / "results" / shelf).iterdir())), 7)
        self.assertTrue((self.tmp / "results" / t["id"] / "tournament.json").exists())
        self.assertEqual(self.engine.reset(), "")       # 비울 것이 없으면 보관 폴더도 만들지 않음
        self.engine.stop()
        self.start()                                    # 다시 켜도 빈 상태
        self.assertEqual((self.engine.entries, self.engine.tournament), ({}, None))

    def test_tie_breaks(self):
        g = lambda winner, n: {"winner": winner, "moves": [0] * n}
        seeds = {"a": 5, "b": 2}
        decide = eng.Engine._decide
        self.assertEqual(decide([g("a", 9)] * 2, [2, 0], 2, seeds), ("a", "score"))
        self.assertEqual(decide([g("a", 9), g("b", 11)], [1, 1], 2, seeds), ("a", "moves"))
        self.assertEqual(decide([g("a", 9), g("b", 9)], [1, 1], 2, seeds), ("b", "seed"))
        self.assertEqual(decide([g("a", 9), g("b", 9), g("a", 9), g(None, 81)], [2.5, 1.5], 2, seeds), ("a", "extra"))


if __name__ == "__main__":
    unittest.main()
