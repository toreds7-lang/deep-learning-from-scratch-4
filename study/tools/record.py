"""제작자용 도구: 책의 코드를 실제로 한 번 실행해 '기준 기록'을 만듭니다.

학생은 이 파일을 실행할 필요가 없습니다. 앱은 여기서 만든 recorded/ 폴더만 읽습니다.

    python study/tools/record.py notebooks          노트북에 저장된 출력 추출
    python study/tools/record.py trace [레슨id ...]  한 걸음씩 재생용 기록
    python study/tools/record.py run   [파일 ...]    원본·실험을 끝까지 실행한 결과

필요한 환경: study/tools/requirements-record.txt
"""
import ast
import base64
import builtins
import contextlib
import io
import json
import os
import re
import runpy
import subprocess
import sys
import tempfile
import time
import warnings
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

STUDY = Path(__file__).resolve().parents[1]
ROOT = STUDY.parent
REC = STUDY / "recorded"
sys.path.insert(0, str(STUDY))
for s in (sys.stdout, sys.stderr):
    s.reconfigure(encoding="utf-8")

import content  # noqa: E402
from content.dsl import compile_lesson, read_source, resolve  # noqa: E402

RUN_INSTEAD = {"common/gridworld.py": "ch04/gridworld_play.py"}     # 직접 실행할 것이 없는 모듈
SKIP_RUN = {"common/utils.py", "pytorch/dqn.py", "pytorch/simple_pg.py", "pytorch/reinforce.py", "pytorch/actor_critic.py"}


def slug(s):
    return s.replace("/", "_").replace(".py", "")


def dump(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")


# ───────────────────────── 실행 환경 준비 ─────────────────────────
def prepare(target_dir):
    """화면 없이, 시드를 고정하고, 원본 디렉터리에서 실행하는 것처럼 꾸민다."""
    warnings.filterwarnings("ignore")
    os.environ["SDL_VIDEODRIVER"] = "dummy"
    import random

    import matplotlib
    matplotlib.use("Agg")
    import numpy as np
    sys.path[:0] = [str(target_dir), str(ROOT)]
    np.random.seed(0)
    random.seed(0)
    try:
        import gymnasium as gym
        gym.logger.min_level = gym.logger.ERROR
        make = gym.make

        def seeded_make(name, **kw):
            kw["render_mode"] = "rgb_array"
            env = make(name, **kw)
            reset, first = env.reset, [True]

            def seeded_reset(**k):
                if first[0]:
                    first[0] = False
                    k.setdefault("seed", 0)
                return reset(**k)
            env.reset = seeded_reset
            return env
        gym.make = seeded_make
    except ImportError:
        pass


# ───────────────────────── 값 표시 ─────────────────────────
def plain(x):
    """dezero.Variable / 원소 하나짜리 배열 → 파이썬 값"""
    import numpy as np
    if type(x).__name__ in ("Variable", "Parameter"):
        x = x.data
    if isinstance(x, np.ndarray) and x.size == 1:
        x = x.reshape(-1)[0]
    if isinstance(x, np.generic):
        x = x.item()
    return x


def num(x):
    if isinstance(x, bool) or not isinstance(x, (int, float)):
        return str(x)
    if isinstance(x, int):
        return str(x)
    s = f"{x:.4g}"
    return "0" if s == "-0" else s


def tex(x):
    x = plain(x)
    if isinstance(x, str):
        return x
    if x is None or isinstance(x, bool):
        return r"\text{%s}" % x
    s = num(x)
    m = re.fullmatch(r"(-?[\d.]+)e([+-]\d+)", s)
    return rf"{m[1]}\times10^{{{int(m[2])}}}" if m else s


def show(x):
    """변수 표에 쓸 짧은 문자열. 보여 줄 만한 값이 아니면 None."""
    import numpy as np
    x = plain(x)
    if x is None or isinstance(x, (bool, int, float)):
        return num(x)
    if isinstance(x, str):
        return repr(x)[:40]
    if isinstance(x, np.ndarray):
        flat = x.reshape(-1)
        if flat.size <= 4 and x.dtype != object:
            return "[" + ", ".join(num(plain(v)) for v in flat) + "]"
        return f"배열 {x.shape}"
    if isinstance(x, (tuple, list)):
        if len(x) <= 5:
            parts = [show(v) for v in x]
            if None not in parts:
                a, b = ("(", ")") if isinstance(x, tuple) else ("[", "]")
                return (a + ", ".join(parts) + b)[:90]
        return f"{type(x).__name__} {len(x)}개"
    if isinstance(x, dict) and 0 < len(x) <= 4 and type(x) is dict:
        parts = [f"{show(k)}: {show(v)}" for k, v in x.items()]
        return ("{" + ", ".join(parts) + "}")[:90]
    return None


# ───────────────────────── 한 걸음씩 기록 ─────────────────────────
class Stop(Exception):
    pass


class Recorder:
    def __init__(self, lesson):
        self.l = lesson
        self.path = str(ROOT / lesson["file"])
        src = read_source(lesson["file"])
        self.lines = src.split("\n")
        t = lesson["trace"]
        self.hide = set(t["hide"]) | {"self"}
        self.grid = t["grid"]
        self.live = {resolve(self.lines, k, lesson["id"] + "/live")["a"]: re.split(r"«(.+?)»", v) for k, v in t["live"].items()}
        self.todo = [dict(s, line=resolve(self.lines, s["at"], lesson["id"] + "/seg")["a"]) for s in t["segments"]]
        self.out, self.cur, self.pending = [], None, {}
        self.last_grid, self.problems = None, set()
        self.module_names = {n.id for n in ast.walk(ast.parse(src)) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)}

    # 값 읽기
    def env(self, f):
        return {**f.f_globals, **f.f_locals}

    def eval(self, expr, f):
        return eval(expr, self.env(f))  # noqa: S307 (제작자가 쓴 식만 평가)

    def vars(self, f):
        out = {}
        for k, v in f.f_locals.items():
            if k.startswith("_") or k in self.hide or (f.f_code.co_name == "<module>" and k not in self.module_names):
                continue
            s = show(v)
            if s is not None:
                out[k] = s
        return out

    def grid_now(self, f):
        if not self.grid:
            return None
        kind, expr = self.grid
        e = self.env(f)
        try:
            d = dict(self.eval(expr, f))
        except Exception:
            e2 = self.env(self.module) if getattr(self, "module", None) else {}
            try:
                d = dict(eval(expr, e2))
            except Exception:
                return None
        g = {"k": kind}
        val = lambda k: round(float(plain(d.get(k, 0)) or 0), 3)
        if kind == "v":
            g["d"] = [[val((y, x)) for x in range(4)] for y in range(3)]
        else:
            g["d"] = [[[val(((y, x), a)) for a in range(4)] for x in range(4)] for y in range(3)]
        is_pos = lambda p: isinstance(p, tuple) and len(p) == 2 and all(isinstance(i, int) for i in p)
        if is_pos(e.get("state")):
            g["s"] = e["state"]
        if is_pos(e.get("next_state")):
            g["n"] = e["next_state"]
        return g

    # 걸음 만들기
    def finish(self, f, ret=None, has_ret=False):
        p = self.pending.pop(id(f), None)
        if not p or self.cur is None or p["seg"] is not self.cur:
            return
        step = p["step"]
        after = self.vars(f)
        target = step
        if p["called"]:      # 같은 파일의 함수로 들어갔다 나온 줄 → '돌아온 뒤' 걸음을 따로 만든다
            changed = [k for k, v in after.items() if step["v"].get(k) != v]
            if not changed and not p["live"]:
                return
            target = {"l": step["l"], "f": step["f"], "back": 1}
            self.cur["steps"].append(target)
        target["c"] = [k for k, v in after.items() if p["before"].get(k) != v]
        target["v"] = after
        if has_ret and ret is not None and show(ret) is not None:
            target["r"] = show(ret)
        if p["live"]:
            try:
                parts = p["live"]
                target["t"] = "".join(x if i % 2 == 0 else (p["pre"][x] if x in p["pre"] else tex(self.eval(x, f))) for i, x in enumerate(parts))
            except Exception as e:
                self.problems.add(f"live {step['l']}: {type(e).__name__} {e}")
        g = self.grid_now(f)
        if g and g != self.last_grid:
            target["g"] = g
            self.last_grid = g

    def on_line(self, f):
        self.finish(f)
        if self.cur is None:
            if not self.todo:
                raise Stop
            s = self.todo[0]
            if f.f_lineno != s["line"]:
                return
            if s["when"]:
                try:
                    if not self.eval(s["when"], f):
                        return
                except Exception:
                    return
            self.todo.pop(0)
            self.cur = {"label": s["label"], "steps": [], "n": s["n"]}
            self.out.append(self.cur)
            self.pending.clear()
            self.last_grid = None
        if len(self.cur["steps"]) >= self.cur["n"]:
            self.cur = None
            if not self.todo:
                raise Stop
            return
        before = self.vars(f)
        step = {"l": f.f_lineno, "f": f.f_code.co_name, "v": before, "c": []}
        self.cur["steps"].append(step)
        live, pre = self.live.get(f.f_lineno), {}
        for i, x in enumerate(live or []):
            if i % 2 and x.startswith("<"):
                try:
                    pre[x] = tex(self.eval(x[1:], f))
                except Exception as e:
                    self.problems.add(f"live< {f.f_lineno}: {x} {type(e).__name__} {e}")
                    live = None
                    break
        self.pending[id(f)] = {"seg": self.cur, "step": step, "before": before, "live": live, "pre": pre, "called": False}

    def local(self, f, event, arg):
        if event == "line":
            self.on_line(f)
        elif event == "return":
            self.finish(f, arg, f.f_code.co_name != "<module>")
        return self.local

    def glob(self, f, event, arg):
        c = f.f_code
        if c.co_filename != self.path or (c.co_name.startswith("<") and c.co_name != "<module>"):
            return None
        if c.co_name == "<module>":
            self.module = f
        elif f.f_back and id(f.f_back) in self.pending:
            p = self.pending[id(f.f_back)]
            p["called"] = True
            p["step"]["call"] = c.co_name
        return self.local

    def run(self):
        prepare(Path(self.path).parent)
        with contextlib.redirect_stdout(io.StringIO()):
            sys.settrace(self.glob)
            try:
                runpy.run_path(self.path, run_name="__main__")
            except Stop:
                pass
            finally:
                sys.settrace(None)
        for s in self.out:
            s.pop("n")
        missing = [s["label"] for s in self.todo]
        return {"segments": self.out}, sorted(self.problems) + [f"구간을 못 찾음: {m}" for m in missing]


def do_trace_one(lid):
    l = content.LESSONS[lid]
    data, problems = Recorder(l).run()
    dump(REC / "traces" / (slug(lid) + ".json"), data)
    n = sum(len(s["steps"]) for s in data["segments"])
    live = sum("t" in x for s in data["segments"] for x in s["steps"])
    print(f"{lid}: 구간 {len(data['segments'])} · 걸음 {n} · 수식 대입 {live}" + "".join("\n   ! " + p for p in problems))


# ───────────────────────── 끝까지 실행 ─────────────────────────
def summarize(g):
    """학습이 끝난 뒤의 전역 변수 → AI 예측의 근거로 쓸 숫자 요약."""
    import numpy as np
    out = []
    A = ["UP", "DOWN", "LEFT", "RIGHT"]
    objs = {"": g}
    if "agent" in g:
        objs["agent."] = vars(g["agent"])
    for pre, o in objs.items():
        V, Q = o.get("V"), o.get("Q")
        if isinstance(V, dict) and V and isinstance(next(iter(V)), tuple):
            out.append(f"{pre}V (행=y, 열=x):\n" + "\n".join("  " + " ".join("   벽  " if (y, x) == (1, 1) else f"{float(V.get((y, x), 0)):7.3f}" for x in range(4)) for y in range(3)))
        if isinstance(Q, dict) and Q and isinstance(next(iter(Q))[0], tuple):
            rows = []
            for y in range(3):
                for x in range(4):
                    if (y, x) in ((1, 1), (0, 3)):
                        continue
                    q = [float(plain(Q.get(((y, x), a), 0))) for a in range(4)]
                    rows.append(f"  ({y},{x}) " + " ".join(f"{A[a]}={q[a]:.3f}" for a in range(4)) + f"  → 탐욕: {A[int(np.argmax(q))]}")
            out.append(f"{pre}Q:\n" + "\n".join(rows))
    for k in ("rates", "total_rewards", "avg_rates", "reward_history", "loss_history"):
        v = g.get(k)
        if v is not None and len(v) > 10 and k not in ("avg_rates",) or (k == "avg_rates" and v is not None and "results" not in g):
            a = np.asarray(v, float).reshape(len(v), -1)[:, 0]
            cuts = np.array_split(np.arange(len(a)), 10)
            if k in ("reward_history", "loss_history"):
                out.append(f"{k} (길이 {len(a)}) 구간 10개의 평균: " + ", ".join(f"{a[c].mean():.4g}" for c in cuts) + f" · 최대 {a.max():.4g}")
            else:
                pts = sorted({0, 9, 49, 99, *[c[-1] for c in cuts]})
                out.append(f"{k} (길이 {len(a)}): " + ", ".join(f"[{i + 1}]={a[i]:.4g}" for i in pts if i < len(a)))
    if isinstance(g.get("results"), dict):
        for k, v in g["results"].items():
            out.append(f"results[{k!r}]: " + ", ".join(f"[{i + 1}]={v[i]:.3f}" for i in (0, 9, 49, 99, 199, 499, 999)))
    if "bandit" in g and hasattr(g["bandit"], "rates"):
        r = np.asarray(g["bandit"].rates, float)
        out.append(f"마지막 bandit.rates 최댓값 {r.max():.3f}")
    for k in ("W", "b"):
        if type(g.get(k)).__name__ == "Variable":
            out.append(f"{k} = {g[k].data.reshape(-1).tolist()}")
    return "\n".join(out)


def do_run_child(path, code_file, tag):
    """원본 또는 실험 코드 하나를 끝까지 실행 → JSON 한 줄 출력"""
    target = ROOT / path
    prepare(target.parent)
    import matplotlib.pyplot as plt
    figs = []

    def save(*a, **k):
        for n in plt.get_fignums():
            name = f"{slug(path)}__{tag}_{len(figs)}.png"
            (REC / "img").mkdir(parents=True, exist_ok=True)
            plt.figure(n).savefig(REC / "img" / name, dpi=72, bbox_inches="tight")
            figs.append(name)
        plt.close("all")
    plt.show = save
    code = Path(code_file).read_text(encoding="utf-8")
    g = {"__name__": "__main__", "__file__": str(target), "__builtins__": builtins}
    buf, t0, err = io.StringIO(), time.time(), ""
    with contextlib.redirect_stdout(buf):
        try:
            exec(compile(code, str(target), "exec"), g)
        except Exception as e:
            err = f"{type(e).__name__}: {e}"
    text = buf.getvalue()
    if len(text) > 3000:
        ls = text.split("\n")
        text = "\n".join(ls[:25] + [f"… ({len(ls) - 45}줄 생략) …"] + ls[-20:])
    print("@@" + json.dumps({"stdout": text, "figs": figs, "summary": summarize(g), "error": err, "seconds": round(time.time() - t0, 1)}, ensure_ascii=False))


def run_child(path, code, tag, timeout):
    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False, encoding="utf-8") as f:
        f.write(code)
    try:
        p = subprocess.run([sys.executable, "-W", "ignore", __file__, "_run", path, f.name, tag], capture_output=True, text=True, encoding="utf-8", timeout=timeout)
        line = [l for l in p.stdout.split("\n") if l.startswith("@@")]
        return json.loads(line[0][2:]) if line else {"stdout": "", "figs": [], "summary": "", "error": p.stderr[-400:], "seconds": 0}
    except subprocess.TimeoutExpired:
        return {"stdout": "", "figs": [], "summary": "", "error": f"{timeout}초 안에 끝나지 않음", "seconds": timeout}
    finally:
        os.unlink(f.name)


def do_runs(only, workers=6, timeout=3000):
    jobs = {}
    for l in content.LESSONS.values():
        if not l["file"] or l["file"] in SKIP_RUN:
            continue
        path = RUN_INSTEAD.get(l["file"], l["file"])
        if only and path not in only:
            continue
        jobs.setdefault(path, {})["base"] = read_source(path)
        if path == l["file"]:
            for x in compile_lesson(l)["experiments"]:
                jobs[path][x["title"]] = x["code"]
    out = {p: {"base": None, "exps": {}} for p in jobs}
    with ThreadPoolExecutor(workers) as ex:
        futs = {ex.submit(run_child, p, code, "base" if t == "base" else f"x{i}", timeout): (p, t) for p, ts in jobs.items() for i, (t, code) in enumerate(ts.items())}
        for fu in futs:
            p, t = futs[fu]
            r = fu.result()
            if t == "base":
                out[p]["base"] = r
            else:
                out[p]["exps"][t] = r
            print(f"{p} · {t}: {r['seconds']}초 그림 {len(r['figs'])}" + (f"  ! {r['error']}" if r["error"] else ""), flush=True)
            dump(REC / "runs" / (slug(p) + ".json"), out[p])


# ───────────────────────── 노트북 출력 ─────────────────────────
def do_notebooks():
    for l in content.LESSONS.values():
        if not l["recorded"]:
            continue
        nb, book = l["recorded"]
        # 책의 파일 하나가 여러 셀로 나뉘어 있으므로, 셀 태그(["book", 파일 이름])로 찾아 출력을 모은다.
        cells = json.loads((ROOT / "notebooks" / nb).read_text(encoding="utf-8"))["cells"]
        found = [i for i, c in enumerate(cells) if book in c["metadata"].get("tags", [])]
        assert found, (l["id"], nb, book)
        idx, text, figs = found[0], "", []
        for o in [o for i in found for o in cells[i].get("outputs", [])]:
            if o["output_type"] == "stream":
                text += "".join(o["text"])
            elif "image/png" in o.get("data", {}):
                name = f"nb_{nb.split('_')[0]}_{idx}_{len(figs)}.png"
                (REC / "img").mkdir(parents=True, exist_ok=True)
                (REC / "img" / name).write_bytes(base64.b64decode(o["data"]["image/png"]))
                figs.append(name)
        ls = text.split("\n")
        if len(ls) > 60:
            text = "\n".join(ls[:25] + [f"… ({len(ls) - 45}줄 생략) …"] + ls[-20:])
        dump(REC / "notebooks" / (slug(l["id"]) + ".json"), {"notebook": nb, "cell": idx, "stdout": text, "figs": figs})
        print(l["id"], nb, idx, f"글자 {len(text)} · 그림 {len(figs)}")


if __name__ == "__main__":
    cmd, args = (sys.argv[1] if len(sys.argv) > 1 else ""), sys.argv[2:]
    if cmd == "notebooks":
        do_notebooks()
    elif cmd == "_trace":
        do_trace_one(args[0])
    elif cmd == "trace":
        ids = args or [i for i, l in content.LESSONS.items() if l["trace"]]
        with ThreadPoolExecutor(6) as ex:
            for r in ex.map(lambda i: subprocess.run([sys.executable, "-W", "ignore", __file__, "_trace", i], capture_output=True, text=True, encoding="utf-8", timeout=900), ids):
                print(r.stdout.strip() or r.stderr[-600:])
    elif cmd == "_run":
        do_run_child(*args)
    elif cmd == "run":
        do_runs(args)
    else:
        print(__doc__)
