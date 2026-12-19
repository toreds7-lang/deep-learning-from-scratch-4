"""대회 진행: 제출물을 검사하고, 대진표의 경기를 여러 개씩 동시에 치르고, 기록을 저장합니다."""
import json
import os
import queue
import random
import re
import sys
import threading
import time
import traceback
from pathlib import Path

HERE = Path(__file__).resolve().parent
HOME = HERE.parent
KIT = HOME / "student"
sys.path.insert(0, str(KIT))

import bracket  # noqa: E402
import entries  # noqa: E402
from gomoku import TIME_LIMIT  # noqa: E402
from referee import RESERVE, AgentError, Player, play_pairs, points  # noqa: E402

CHECK_GAMES = 6     # 예선에서 상대마다 두는 판 수
LEARNED = 5         # 학습 전 자신에게 이만큼 이겨야 "학습 확인"
EXTRA_PAIRS = 3     # 동점일 때 더 두는 쌍의 수(한 쌍 = 흑백 한 판씩)
CHECK_VERSION = 1   # 검사 방법을 바꾸면 올립니다. 저장된 검사 결과를 버리고 다시 검사합니다


def write_json(path, data):
    part = path.with_suffix(".part")
    part.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    for _ in range(20):  # Windows에서는 백신 등이 파일을 잠깐 잡고 있을 수 있습니다
        try:
            return os.replace(part, path)
        except PermissionError:
            time.sleep(0.05)
    os.replace(part, path)


def read_json(path, default=None):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


class Stopped(Exception):
    pass


class Engine:
    def __init__(self, home=HOME, workers=None):
        self.home = home
        self.inbox = home / "submissions"
        self.data = home / "tournament" / "data"
        self.results = home / "results"
        self.agents = self.data / "agents"
        for d in (self.inbox, self.agents, self.results):
            d.mkdir(parents=True, exist_ok=True)

        self.lock = threading.RLock()
        self.version = 1
        self.entries = {}       # id → 참가자
        self.problems = []      # 읽지 못한 제출 파일
        self.tournament = None
        self.error = ""         # 진행 프로그램 자체의 오류
        self.stopping = False
        self.live = set()       # 실행 중인 Player
        self.jobs = queue.PriorityQueue()
        self.ticket = 0
        self.roster = read_json(self.data / "roster.json", {})
        for key in ("out", "approved"):
            self.roster.setdefault(key, [])
        self.roster.setdefault("demo", False)

        self.rescan()
        self.resume()
        self.workers = workers or max(1, min(8, (os.cpu_count() or 2) // 3))
        for _ in range(self.workers):
            threading.Thread(target=self._work, daemon=True).start()

    # ───────── 작업 처리 ─────────
    def _submit(self, priority, job, *args):
        self.ticket += 1
        self.jobs.put((priority, self.ticket, job, args))

    def _work(self):
        while not self.stopping:
            *_, job, args = self.jobs.get()
            try:
                job(*args)
            except Stopped:
                pass
            except Exception:
                if not self.stopping:
                    traceback.print_exc()
                    with self.lock:
                        self.error = traceback.format_exc(limit=-3)
                        self.version += 1

    def _player(self, folder, trained=True):
        player = Player(folder, trained)
        self.live.add(player)
        return player

    def _release(self, *players):
        for p in players:
            self.live.discard(p)
            p.close()

    def stop(self):
        self.stopping = True
        for p in list(self.live):
            p.stop()

    # ───────── 제출물 ─────────
    def rescan(self):
        """submissions 폴더를 다시 읽습니다. 내용이 같은 제출물은 다시 검사하지 않습니다."""
        found, problems = [], []
        sources = sorted((p for p in self.inbox.iterdir() if p.is_dir() or p.suffix.lower() == ".zip"),
                         key=lambda p: p.name)
        demos = sorted(d for d in (HERE / "demo").iterdir() if d.is_dir()) if self.roster["demo"] else []
        for path in sources + demos:
            try:
                agents = entries.read_path(path)
            except (entries.BadSubmission, OSError) as e:
                problems.append({"file": path.name, "detail": str(e)})
                continue
            if not agents:
                problems.append({"file": path.name, "detail": "agent.py를 찾지 못했습니다."})
            found += [(name, files, path) for name, files in agents]

        starter = entries.digest(dict(entries.folder_files(KIT / "bots" / "starter")))
        fresh, names, digests = {}, {}, {}
        for name, files, path in found:
            names[name] = names.get(name, 0) + 1
            if names[name] > 1:
                name = f"{name} ({names[name]})"
            if "agent.py" not in files:
                problems.append({"file": f"{path.name} / {name}", "detail": "zip 파일을 열 수 없거나 agent.py가 없습니다."})
                continue
            code = entries.digest(files)
            eid = f"{code}-{name}"
            entry = {"id": eid, "name": name, "hash": code, "source": path.name, "demo": path.parent.name == "demo",
                     "notes": [], "status": "queued", "check": None, "progress": "",
                     "weights": "weights.pt" in files}
            entry["twin"] = "기본 에이전트" if code == starter else digests.get(code, "")
            digests.setdefault(code, name)
            try:
                entries.stage(files, self.agents / code)
            except OSError as e:
                problems.append({"file": path.name, "detail": f"파일을 풀지 못했습니다: {e}"})
                continue
            if not entry["demo"]:
                entry["notes"] = entries.scan(files)
            fresh[eid] = entry

        with self.lock:
            for eid, entry in fresh.items():
                old = self.entries.get(eid)
                if old and old["status"] != "review":
                    fresh[eid] = old
                    continue
                saved = read_json(self.agents / f"{entry['hash']}.json")
                if saved and saved.get("version") == CHECK_VERSION:
                    entry.update(status="error" if saved["error"] else "ok", check=saved)
                elif entry["notes"] and entry["hash"] not in self.roster["approved"]:
                    entry["status"] = "review"
            self.entries, self.problems = fresh, problems
            for eid, entry in fresh.items():
                if entry["status"] == "queued" and not entry["progress"]:
                    self._queue_check(entry)
            self.version += 1

    def _queue_check(self, entry):
        entry.update(status="queued", progress="대기 중")
        self._submit(5, self._check, entry["id"])

    def upload(self, filename, data):
        """브라우저에서 놓은 zip을 submissions 폴더에 저장합니다. 이름이 같으면 새 파일로 바꿉니다."""
        stem = re.sub(r"[\x00-\x1f<>:\"/\\|?*]", "_", Path(filename).stem).strip(" .")[:80] or "제출물"
        entries.find_agents(entries.zip_files(data), stem)  # 열 수 없는 파일이면 여기서 오류가 납니다
        path = self.inbox / f"{stem}.zip"
        replaced = path.exists()
        path.write_bytes(data)
        return replaced

    def set_entry(self, eid, include=None, approve=False):
        with self.lock:
            entry = self.entries[eid]
            if include is not None:
                self._mark("out", eid, not include)
            if approve and entry["status"] == "review":
                self._mark("approved", entry["hash"], True)
                self._queue_check(entry)
            self.version += 1

    def _mark(self, key, value, on):
        items = [v for v in self.roster[key] if v != value]
        self.roster[key] = items + [value] if on else items
        write_json(self.data / "roster.json", self.roster)

    def set_demo(self, on):
        with self.lock:
            self.roster["demo"] = bool(on)
            write_json(self.data / "roster.json", self.roster)
        self.rescan()

    def recheck(self, eid):
        with self.lock:
            entry = self.entries[eid]
            if entry["status"] in ("ok", "error"):
                (self.agents / f"{entry['hash']}.json").unlink(missing_ok=True)
                entry["check"] = None
                self._queue_check(entry)
                self.version += 1

    def _check(self, eid):
        """예선: 기본 에이전트, 규칙 봇, 학습하기 전의 자신과 차례로 둡니다."""
        with self.lock:
            entry = self.entries.get(eid)
            if not entry or entry["status"] != "queued":
                return
            entry["status"] = "running"
            self.version += 1
        folder = self.agents / entry["hash"]
        result = {"version": CHECK_VERSION, "error": "", "about": "", "vs": {}, "slowest": 0.0, "faults": [], "wins": []}
        rivals = [("starter", "기본 에이전트", KIT / "bots" / "starter", True),
                  ("rule", "규칙 봇", KIT / "bots" / "rule", True),
                  ("untrained", "학습 전 자신", folder, False)]
        me = self._player(folder)
        try:
            for key, label, path, trained in rivals:
                rival, score = self._player(path, trained), 0.0
                try:
                    for n, game in enumerate(play_pairs(me, rival, f"check/{key}"), 1):
                        if self.stopping:
                            raise Stopped
                        if game["reason"] == "start" and game["winner"] == "b":
                            raise AgentError("start", game["detail"])
                        score += points(game)[0]
                        result["slowest"] = max(result["slowest"], game["slowest"]["a"])
                        if game["winner"] == "b" and game["reason"] != "five":
                            result["faults"].append({"reason": game["reason"], "detail": game["detail"]})
                        if game["winner"] == "a" and key != "untrained":
                            result["wins"].append(len(game["moves"]))
                        with self.lock:
                            entry["progress"] = f"{label} {n}/{CHECK_GAMES}판"
                            self.version += 1
                        if n == CHECK_GAMES:
                            break
                finally:
                    self._release(rival)
                result["vs"][key] = score
            result["about"] = me.about
        except AgentError as e:
            result["error"] = e.detail
        finally:
            self._release(me)
        if self.stopping:
            return
        write_json(self.agents / f"{entry['hash']}.json", result)
        with self.lock:
            entry.update(status="error" if result["error"] else "ok", check=result, progress="")
            self.version += 1

    def entrants(self):
        return [e for e in self.entries.values() if e["id"] not in self.roster["out"] and e["status"] != "error"]

    # ───────── 토너먼트 ─────────
    def create(self, games=6, seeding="check", third=True):
        with self.lock:
            people = self.entrants()
            if any(e["status"] != "ok" for e in people):
                raise ValueError("아직 검사가 끝나지 않은 참가자가 있습니다.")
            if len(people) < 2:
                raise ValueError("참가자가 두 명 이상이어야 합니다.")
            if games not in (2, 4, 6, 10) or seeding not in ("check", "lot"):
                raise ValueError("잘못된 설정입니다.")
            seed = random.SystemRandom().randrange(10 ** 9)
            random.Random(seed).shuffle(people)  # 추첨. 성적순일 때는 동점자의 순서가 됩니다
            if seeding == "check":
                people.sort(key=lambda e: self._strength(e["check"]), reverse=True)
            players = {}
            for i, e in enumerate(people, 1):
                players[f"p{i}"] = {"id": f"p{i}", "seed": i, "name": e["name"], "about": e["check"]["about"],
                                    "hash": e["hash"], "vs": e["check"]["vs"]}
            self._abandon()
            tid = time.strftime("%Y-%m-%d_%H%M%S")
            self.tournament = {"id": tid, "seed": seed, "games": games, "seeding": seeding, "players": players,
                               "ranking": [], **bracket.build(list(players), third)}
            self._save()
            self._schedule()
            self.version += 1

    @staticmethod
    def _strength(check):
        """예선 성적: 점수가 높을수록, 같으면 더 빨리 이길수록 위입니다."""
        wins = check["wins"]
        return check["vs"]["starter"] + check["vs"]["rule"], -(sum(wins) / len(wins)) if wins else -99

    def close_tournament(self):
        with self.lock:
            self._abandon()
            (self.data / "current.json").unlink(missing_ok=True)
            self.version += 1

    def reset(self):
        """참가자와 대회를 모두 비웁니다. 제출물은 지우지 않고 results 안의 보관 폴더로 옮기고, 그 폴더 이름을 돌려줍니다."""
        with self.lock:
            self.close_tournament()
            shelf, stuck = self.results / time.strftime("보관_%Y-%m-%d_%H%M%S"), []
            while shelf.exists():
                shelf = shelf.with_name(shelf.name + "_")
            for path in sorted(self.inbox.iterdir()):
                shelf.mkdir(exist_ok=True)
                try:
                    path.rename(shelf / path.name)
                except OSError:
                    stuck.append(path.name)
            self.roster = {"out": [], "approved": [], "demo": False}
            write_json(self.data / "roster.json", self.roster)
            self.rescan()
            if stuck:
                raise ValueError(f"옮기지 못한 제출물이 있습니다. 열려 있는 파일을 닫고 다시 초기화하세요: {', '.join(stuck)}")
            return shelf.name if shelf.exists() else ""

    def _abandon(self):
        self.tournament = None  # 진행 중이던 경기는 다음 판으로 넘어갈 때 멈춥니다

    def resume(self):
        """프로그램을 다시 켰을 때 마지막 대회를 이어서 진행합니다. 두던 경기는 처음부터 다시 둡니다."""
        current = read_json(self.data / "current.json", {}).get("id")
        t = read_json(self.results / current / "tournament.json") if current else None
        if not t:
            return
        for m in t["matches"].values():
            if m["status"] != "done":
                m.update(status="wait", games=[], score=[0, 0])
                m.pop("live", None)
        self.tournament = t
        self._schedule()

    def _save(self):
        t = self.tournament
        folder = self.results / t["id"]
        folder.mkdir(exist_ok=True)
        write_json(folder / "tournament.json", t)
        write_json(self.data / "current.json", {"id": t["id"]})

    def _schedule(self):
        order = self.tournament["order"]
        for m in bracket.ready(self.tournament["matches"]):
            m["status"] = "queued"
            self._submit(order.index(m["id"]) / 1000, self._play, self.tournament, m)

    def _play(self, t, m):
        """한 경기. 동점이면 연장을 두고, 그래도 같으면 이긴 판의 수가 적은 쪽, 시드가 높은 쪽 순서로 정합니다."""
        def check_alive():
            if self.stopping or self.tournament is not t:
                raise Stopped

        def on_move(record):
            check_alive()
            with self.lock:
                m["live"] = {**record, "moves": list(record["moves"])}
                self.version += 1

        check_alive()
        with self.lock:
            m["status"] = "play"
            self.version += 1
        a, b = (self._player(self.agents / t["players"][m[s]]["hash"]) for s in "ab")
        score, games, need = [0, 0], [], t["games"]
        try:
            for record in play_pairs(a, b, f"{t['seed']}/{m['id']}", on_move):
                check_alive()
                games.append(record)
                score = [s + p for s, p in zip(score, points(record))]
                n, gap = len(games), abs(score[0] - score[1])
                with self.lock:
                    m.pop("live", None)
                    m.update(games=list(games), score=score)
                    self.version += 1
                if n < need and gap > need - n:
                    break  # 남은 판을 모두 져도 뒤집히지 않습니다
                if n >= need and n % 2 == 0 and (gap or n >= need + 2 * EXTRA_PAIRS):
                    break
        finally:
            self._release(a, b)

        seeds = {s: t["players"][m[s]]["seed"] for s in "ab"}
        winner, by = self._decide(games, score, need, seeds)
        with self.lock:
            check_alive()
            m.update(status="done", winner=m[winner], by=by)
            bracket.advance(t["matches"])
            t["ranking"] = [{"rank": r, "player": p} for r, p in bracket.ranking(t)]
            self._save()
            self._schedule()
            self.version += 1

    @staticmethod
    def _decide(games, score, need, seeds):
        if score[0] != score[1]:
            return "a" if score[0] > score[1] else "b", "score" if len(games) <= need else "extra"
        length = {s: sum(len(g["moves"]) for g in games if g["winner"] == s) for s in "ab"}
        if length["a"] != length["b"]:
            return min("ab", key=length.get), "moves"  # 동점이면 이긴 판 수도 같습니다
        return min("ab", key=seeds.get), "seed"

    # ───────── 화면에 보낼 상태 ─────────
    def state(self):
        with self.lock:
            people = []
            for e in self.entries.values():
                people.append({k: e[k] for k in ("id", "name", "source", "demo", "notes", "status", "check", "progress",
                                                 "weights", "twin")} | {"include": e["id"] not in self.roster["out"]})
            people.sort(key=lambda e: e["name"])
            return {"version": self.version, "entries": people, "problems": self.problems, "demo": self.roster["demo"],
                    "error": self.error, "tournament": self.tournament, "workers": self.workers,
                    "rules": {"checkGames": CHECK_GAMES, "learned": LEARNED, "timeLimit": TIME_LIMIT, "reserve": RESERVE}}
