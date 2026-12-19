"""심판 — 고치지 마세요. check.py와 대회 프로그램이 함께 쓰는 대국 진행 코드입니다.

에이전트는 저마다 별도의 프로세스에서 실행됩니다. 한 에이전트가 멈추거나 오류를 내도
그 판만 지고, 나머지 대국은 계속됩니다.
"""
import json
import os
import queue
import random
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

if __name__ != "__main__":  # 아래 worker()로 실행될 때는 나중에 불러옵니다
    from gomoku import SIZE, TIME_LIMIT, Gomoku

START_TIMEOUT = 90.0  # 에이전트를 불러오는 데 쓸 수 있는 시간(초)
RESERVE = 5.0         # 한 수 1초를 넘겼을 때 꺼내 쓰는 여유 시간(초). 판마다 새로 받습니다


class AgentError(Exception):
    """에이전트 때문에 판을 계속할 수 없을 때 납니다. kind: start, error, timeout, illegal"""

    def __init__(self, kind, detail=""):
        super().__init__(detail)
        self.kind, self.detail = kind, detail


class Player:
    """에이전트 폴더(agent.py, weights.pt) 하나를 별도 프로세스로 실행합니다."""

    def __init__(self, folder, trained=True):
        self.folder, self.trained = Path(folder), trained
        self.about = ""
        self.proc = self.log = None
        self.last_output = ""          # 끝난 프로세스가 마지막으로 출력한 글자. 오류의 원인을 찾을 때 씁니다
        self.stopped = False           # True면 다시 켜지 않습니다
        self.closing = threading.Lock()  # 대회를 멈출 때 다른 스레드에서도 close()를 부릅니다

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()

    def start(self):
        """프로세스를 켜고 에이전트를 불러옵니다. 이미 켜져 있으면 그대로 둡니다."""
        proc = self.proc
        if proc and proc.poll() is None:
            return
        self.close()
        if self.stopped:
            raise AgentError("start", "대회가 멈췄습니다.")
        # 모두 같은 조건(CPU, 스레드 1개)에서 둡니다.
        env = dict(os.environ, CUDA_VISIBLE_DEVICES="-1", OMP_NUM_THREADS="1", MKL_NUM_THREADS="1",
                   OPENBLAS_NUM_THREADS="1", PYTHONDONTWRITEBYTECODE="1", PYTHONIOENCODING="utf-8")
        log = tempfile.TemporaryFile()
        proc = subprocess.Popen(
            [sys.executable, "-X", "utf8", "-u", str(Path(__file__).resolve()), str(self.folder.resolve()),
             "trained" if self.trained else "untrained"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=log, cwd=self.folder, env=env,
            start_new_session=os.name != "nt",
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
        self.replies, self.log, self.proc = queue.Queue(), log, proc
        threading.Thread(target=self._read, args=(proc, self.replies), daemon=True).start()
        if self.stopped:  # 켜는 사이에 멈추라는 요청이 왔습니다
            self.close()
        try:
            self.about = str(self._ask(None, START_TIMEOUT).get("about") or "")[:60]
        except AgentError as e:
            raise AgentError("start", "불러오는 데 90초가 넘게 걸렸습니다." if e.kind == "timeout" else e.detail) from None

    def reset(self, seed):
        self.start()
        self._ask({"seed": seed}, START_TIMEOUT)

    def act(self, state, timeout):
        """(행동, 걸린 시간)을 돌려줍니다. 시간을 넘기면 프로세스를 끝냅니다."""
        begin = time.perf_counter()
        reply = self._ask({"state": state.reshape(-1).tolist()}, timeout)
        return reply.get("action"), time.perf_counter() - begin

    def stop(self):
        """프로세스를 끝내고 다시 켜지 못하게 합니다. 어느 스레드에서 불러도 됩니다."""
        self.stopped = True
        self.close()

    def close(self):
        with self.closing:
            proc, self.proc = self.proc, None
        if not proc:
            return
        if proc.poll() is None:
            if os.name == "nt":  # 에이전트가 띄운 프로세스까지 함께 끝냅니다
                subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True,
                               creationflags=subprocess.CREATE_NO_WINDOW)
            else:
                import signal
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
            proc.kill()
        proc.wait()
        self.log.seek(max(0, self.log.seek(0, os.SEEK_END) - 2000))
        self.last_output = self.log.read().decode("utf-8", "replace").strip()
        for f in (proc.stdin, proc.stdout, self.log):
            try:
                f.close()
            except OSError:
                pass

    @staticmethod
    def _read(proc, replies):
        try:
            for line in proc.stdout:
                replies.put(line)
        except (OSError, ValueError):
            pass
        replies.put(None)

    def _ask(self, message, timeout):
        proc = self.proc
        line = None
        try:
            if proc and message is not None:
                proc.stdin.write((json.dumps(message) + "\n").encode())
                proc.stdin.flush()
            if proc:
                line = self.replies.get(timeout=timeout)
        except queue.Empty:
            self.close()
            raise AgentError("timeout", "제한 시간을 넘겼습니다.") from None
        except (OSError, ValueError):  # 이미 끝난 프로세스
            pass
        try:
            reply = json.loads(line) if line else {}
        except ValueError:
            reply = {}
        if not isinstance(reply, dict) or not reply.get("ok"):
            self.close()
            detail = reply.get("error") if isinstance(reply, dict) else None
            raise AgentError("error", detail or self.last_output or "에이전트 프로세스가 갑자기 끝났습니다.")
        return reply


def opening(seed):
    """가운데 5×5 안에 흑백 돌을 하나씩 놓은 시작 모양을 만듭니다."""
    center = [y * SIZE + x for y in range(2, 7) for x in range(2, 7)]
    return random.Random(seed).sample(center, 2)


def play_game(black, white, start, sides, seed, on_move=None):
    """한 판을 진행하고 기록을 돌려줍니다. sides는 흑과 백이 각각 누구인지 나타냅니다.

    reason  five(오목), draw(무승부), illegal(둘 수 없는 자리), timeout(시간 초과),
            error(실행 오류), start(불러오기 실패)
    """
    env = Gomoku()
    state = env.reset()
    moves = [int(a) for a in start]
    for a in moves:
        state, _, _ = env.step(a)
    record = {"black": sides["black"], "start": len(moves), "moves": moves, "winner": None, "reason": "draw",
              "line": [], "detail": "", "slowest": {"a": 0.0, "b": 0.0}}
    players = {1: black, -1: white}
    reserve = {1: RESERVE, -1: RESERVE}
    names = {1: sides["black"], -1: sides["white"]}

    side = env.turn
    try:
        for side in (1, -1):
            players[side].reset(seed + (side == -1))
        while not env.done:
            side = env.turn
            action, spent = players[side].act(state, TIME_LIMIT + reserve[side])
            reserve[side] -= max(0.0, spent - TIME_LIMIT)
            record["slowest"][names[side]] = max(record["slowest"][names[side]], round(spent, 3))
            if reserve[side] < 0:
                raise AgentError("timeout", "여유 시간 5초를 모두 썼습니다.")
            if not isinstance(action, int) or not 0 <= action < SIZE * SIZE or env.board.reshape(-1)[action]:
                raise AgentError("illegal", f"act()가 둘 수 없는 자리를 반환했습니다: {action}")
            state, _, _ = env.step(action)
            moves.append(action)
            if on_move:
                on_move(record)
        if env.winner:
            record.update(winner=names[env.winner], reason="five", line=[int(c) for c in env.line])
    except AgentError as e:
        record.update(winner=names[-side], reason=e.kind, detail=e.detail[-1500:])
    return record


def play_pairs(a, b, seed, on_move=None):
    """a와 b가 흑백을 바꿔 가며 계속 둡니다. 한 판이 끝날 때마다 기록을 내놓습니다(제너레이터).

    두 판이 한 쌍입니다. 한 쌍은 같은 모양에서 시작하므로 흑이 유리한 만큼이 상쇄됩니다.
    첫 쌍은 빈 판에서, 다음 쌍부터는 돌 두 개가 놓인 판에서 시작합니다.
    기록의 black은 흑을 잡은 쪽("a" 또는 "b"), winner는 이긴 쪽("a", "b" 또는 None)입니다.
    """
    game = 0
    while True:
        pair, swapped = divmod(game, 2)
        sides = {"black": "b", "white": "a"} if swapped else {"black": "a", "white": "b"}
        start = opening(f"{seed}/{pair}") if pair else []
        yield play_game(b if swapped else a, a if swapped else b, start, sides,
                        random.Random(f"{seed}/{game}").randrange(2 ** 31), on_move)
        game += 1


def points(record):
    """한 판에서 a와 b가 얻은 점수. 이기면 1, 비기면 0.5입니다."""
    return {"a": (1, 0), "b": (0, 1), None: (0.5, 0.5)}[record["winner"]]


def worker(folder, trained):
    """에이전트 프로세스의 본체. 표준 입출력으로 JSON을 한 줄씩 주고받습니다."""
    # 학생 코드의 print()가 통신에 섞이지 않도록 표준 출력을 따로 떼어 둡니다.
    channel = os.fdopen(os.dup(1), "w", encoding="utf-8", buffering=1)
    os.dup2(2, 1)
    requests = os.fdopen(os.dup(0), "r", encoding="utf-8")
    null = os.open(os.devnull, os.O_RDONLY)
    os.dup2(null, 0)

    def send(**message):
        channel.write(json.dumps(message, ensure_ascii=True) + "\n")
        channel.flush()

    # 대회 프로그램이 꺼지면 입력이 끊깁니다. 계산 중이더라도 함께 끝나도록 따로 지켜봅니다.
    inbox = queue.Queue()

    def listen():
        for line in requests:
            inbox.put(line)
        os._exit(0)

    threading.Thread(target=listen, daemon=True).start()
    import traceback
    try:
        import numpy as np
        import gomoku  # 원본 환경을 먼저 불러와서 제출물 안의 같은 이름 파일보다 우선합니다
        try:
            import torch
            torch.set_num_threads(1)
        except ImportError:
            torch = None
        sys.path.insert(0, folder)
        import importlib.util
        spec = importlib.util.spec_from_file_location("agent", os.path.join(folder, "agent.py"))
        module = importlib.util.module_from_spec(spec)
        sys.modules["agent"] = module
        spec.loader.exec_module(module)
        weights = Path(folder) / "weights.pt"
        agent = module.Agent(weights if trained and weights.exists() else None)
        send(ok=True, about=str(getattr(module, "ABOUT", "")))
    except BaseException:
        send(ok=False, error=traceback.format_exc(limit=-4))
        return

    while True:
        message = json.loads(inbox.get())
        try:
            if "seed" in message:
                random.seed(message["seed"])
                np.random.seed(message["seed"])
                if torch:
                    torch.manual_seed(message["seed"])
                if hasattr(agent, "reset"):
                    agent.reset()
                send(ok=True)
            else:
                state = np.array(message["state"], dtype=np.int8).reshape(gomoku.SIZE, gomoku.SIZE)
                action = agent.act(state)
                send(ok=True, action=int(action))
        except BaseException:
            send(ok=False, error=traceback.format_exc(limit=-4))
            return


if __name__ == "__main__":
    worker(sys.argv[1], sys.argv[2] == "trained")
