"""학습 콘텐츠를 쓰기 위한 작은 DSL.

모든 연결(수식 항, 플로차트 상자, 빈칸, 버그)은 줄 번호가 아니라 **코드 조각**으로 적습니다.
소스가 바뀌어도 조각이 남아 있으면 줄 번호는 자동으로 다시 계산되고,
조각이 사라지면 tools/check.py 가 바로 알려 줍니다.

코드 조각 문법
    "target = reward"          이 조각이 들어 있는 줄 (파일에서 유일해야 함)
    "G = 0@@2"                 위에서부터 두 번째로 나오는 줄
    ("if done:", "max(next")   두 조각 사이의 줄 범위 (뒤 조각은 앞 조각 다음에서 찾음)

수식 문법
    r"[[target|R_t + \\gamma V(S_{t+1})]]"   target 이라는 항으로 묶음 (중첩 가능)
"""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class ContentError(Exception):
    pass


# ───────────────────────── 생성 함수 ─────────────────────────
def T(desc, *snips):
    """수식의 항 하나: 설명 + 대응하는 코드 조각들."""
    return {"desc": desc, "snips": list(snips)}


def eq(id, title, tex, terms=None, note=""):
    return {"id": id, "title": title, "tex": tex, "terms": terms or {}, "note": note}


def N(id, kind, label, *snips):
    """플로차트 상자. kind: start | end | proc | if | loop | io | sub"""
    return {"id": id, "kind": kind, "label": label, "snips": list(snips)}


def flow(nodes, edges, dir="TD"):
    return {"nodes": nodes, "edges": edges, "dir": dir}


def blank(line, hide, answers=(), hints=(), eq=""):
    """수식 → 코드 빈칸. line 조각이 있는 줄에서 hide 부분을 가린다."""
    return {"line": line, "hide": hide, "answers": list(answers), "hints": list(hints), "eq": eq}


def bug(line, find, replace, symptom, why):
    """버그 찾기. line 조각이 있는 줄의 find 를 replace 로 바꿔 심는다."""
    return {"line": line, "find": find, "replace": replace, "symptom": symptom, "why": why}


def quiz(q, choices, answer, why):
    return {"q": q, "choices": choices, "answer": answer, "why": why}


def exp(title, edits, watch):
    """'만약에?' 실험: (원래 조각, 바꿀 조각) 목록과 관찰 포인트."""
    return {"title": title, "edits": list(edits), "watch": watch}


def seg(label, at=None, when=None, n=40):
    """실행 재생 구간: at 조각이 있는 줄에서 when 식이 참이 되는 순간부터 n 걸음."""
    return {"label": label, "at": at, "when": when, "n": n}


def trace(*segments, live=None, grid=None, hide=()):
    """live: {코드 조각: TeX 템플릿}. «식» 은 그 줄 실행 뒤의 값, «<식» 은 실행 전의 값."""
    return {"segments": list(segments), "live": live or {}, "grid": grid, "hide": list(hide)}


def lesson(id, title, file, deck, slides, goal, **kw):
    d = dict(id=id, title=title, file=file, deck=deck, slides=list(slides), goal=goal,
             equations=[], flow=None, blanks=[], bugs=[], quiz=[], experiments=[],
             predict="", trace=None, recorded=None, caution="", ask=[])
    unknown = set(kw) - set(d)
    if unknown:
        raise ContentError(f"{id}: 알 수 없는 항목 {unknown}")
    d.update(kw)
    return d


# ───────────────────────── 줄 번호 해석 ─────────────────────────
def read_source(file):
    return (ROOT / file).read_text(encoding="utf-8").replace("\r\n", "\n")


def _find(lines, snip, start=0, where=""):
    snip, _, nth = snip.partition("@@")
    hits = [i for i in range(start, len(lines)) if snip in lines[i]]
    if not hits:
        raise ContentError(f"{where}: 코드 조각을 찾을 수 없음 → {snip!r}")
    if nth:
        if int(nth) > len(hits):
            raise ContentError(f"{where}: {snip!r} 는 {len(hits)}번만 나옴")
        return hits[int(nth) - 1]
    if len(hits) > 1 and start == 0:
        raise ContentError(f"{where}: 코드 조각이 유일하지 않음 → {snip!r} (줄 {[h + 1 for h in hits]})")
    return hits[0]


def resolve(lines, snip, where=""):
    """코드 조각 → {a, b, tok}. 줄 번호는 1부터."""
    if isinstance(snip, tuple):
        a = _find(lines, snip[0], 0, where)
        b = _find(lines, snip[1], a, where)
        return {"a": a + 1, "b": b + 1, "tok": ""}
    i = _find(lines, snip, 0, where)
    return {"a": i + 1, "b": i + 1, "tok": snip.partition("@@")[0]}


def tex_terms(tex):
    """[[id|tex]] 에서 쓰인 id 목록."""
    return re.findall(r"\[\[([a-z0-9_]+)\|", tex)


def tex_to_katex(tex):
    r"""[[id|...]] → \htmlData{term=id}{...} (중첩 처리)."""
    out, i, stack = [], 0, 0
    while i < len(tex):
        m = re.match(r"\[\[([a-z0-9_]+)\|", tex[i:])
        if m:
            out.append(r"\htmlData{term=%s}{" % m.group(1)); stack += 1; i += m.end(); continue
        if stack and tex.startswith("]]", i):
            out.append("}"); stack -= 1; i += 2; continue
        out.append(tex[i]); i += 1
    if stack:
        raise ContentError(f"수식의 [[ ]] 짝이 맞지 않음: {tex}")
    return "".join(out)


_SHAPE = {"start": ('(["', '"])'), "end": ('(["', '"])'), "proc": ('["', '"]'), "if": ('{"', '"}'),
          "loop": ('{{"', '"}}'), "io": ('[/"', '"/]'), "sub": ('[["', '"]]')}


_STYLE = {"start": "fill:#E4F2E8,stroke:#4F9470", "end": "fill:#E4F2E8,stroke:#4F9470", "proc": "fill:#FFFFFF,stroke:#D9BE9C",
          "if": "fill:#FFF0D4,stroke:#D98A1F", "loop": "fill:#E2F1F6,stroke:#3E8DAA", "io": "fill:#F1E6F6,stroke:#8E5BA8", "sub": "fill:#FFF5E8,stroke:#C9A57C"}


def to_mermaid(fl, where=""):
    """상자 id 앞에는 n_ 를 붙인다 (end 같은 mermaid 예약어와 겹치지 않도록)."""
    ids = {n["id"] for n in fl["nodes"]}
    out = [f"flowchart {fl['dir']}"]
    for n in fl["nodes"]:
        a, b = _SHAPE[n["kind"]]
        label = n["label"].replace('"', "#quot;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br/>")
        out.append(f'  n_{n["id"]}{a}{label}{b}:::k_{n["kind"]}')
    for e in filter(None, (x.strip() for x in fl["edges"].replace("\n", ";").split(";"))):
        pair, _, lab = e.partition(":")
        chain = [p.strip() for p in pair.split(">")]
        for s, t in zip(chain, chain[1:]):
            if s not in ids or t not in ids:
                raise ContentError(f"{where}: 플로차트 화살표 {e!r} 의 상자가 없음")
            out.append(f'  n_{s} -->|"{lab.strip()}"| n_{t}' if lab and t == chain[-1] else f"  n_{s} --> n_{t}")
    out += [f"  classDef k_{k} {v},color:#3A2A1F" for k, v in _STYLE.items()]
    return "\n".join(out)


def term_tex(tex, tid):
    """[[id|...]] 안쪽의 TeX (중첩된 표시는 벗겨 냄)"""
    i = tex.index(f"[[{tid}|") + len(tid) + 3
    depth, j = 1, i
    while depth:
        if re.match(r"\[\[[a-z0-9_]+\|", tex[j:]):
            depth += 1; j += 2
        elif tex.startswith("]]", j):
            depth -= 1; j += 2
        else:
            j += 1
    return re.sub(r"\[\[[a-z0-9_]+\||\]\]", "", tex[i:j - 2])


def compile_lesson(d):
    """DSL → 브라우저로 보낼 JSON 호환 dict."""
    w = d["id"]
    out = {k: d[k] for k in ("id", "title", "file", "deck", "slides", "goal", "predict", "caution", "ask")}
    src = read_source(d["file"]) if d["file"] else ""
    lines = src.split("\n")
    out["source"] = src

    def need(cond, msg):
        if not cond:
            raise ContentError(f"{w}: {msg}")

    out["equations"] = []
    for e in d["equations"]:
        used = tex_terms(e["tex"])
        for t in used:
            need(t in e["terms"], f"수식 {e['id']} 의 항 [[{t}|…]] 에 설명이 없음")
        terms = {}
        for tid, t in e["terms"].items():
            need(tid in used, f"수식 {e['id']} 의 설명 {tid!r} 이 수식 안에 없음")
            terms[tid] = {"tex": term_tex(e["tex"], tid), "desc": t["desc"], "refs": [resolve(lines, s, f"{w}/{e['id']}.{tid}") for s in t["snips"]]}
        out["equations"].append({"id": e["id"], "title": e["title"], "tex": tex_to_katex(e["tex"]), "terms": terms, "note": e["note"]})

    if d["flow"]:
        out["flow"] = {"mermaid": to_mermaid(d["flow"], w),
                       "nodes": {n["id"]: [resolve(lines, s, f"{w}/flow.{n['id']}") for s in n["snips"]] for n in d["flow"]["nodes"]}}
    else:
        out["flow"] = None

    out["blanks"] = []
    for i, b in enumerate(d["blanks"]):
        r = resolve(lines, b["line"], f"{w}/blank{i}")
        text = lines[r["a"] - 1]
        need(text.count(b["hide"]) == 1, f"빈칸 {b['hide']!r} 이 줄 {r['a']} 에 정확히 한 번 있어야 함")
        need(not b["eq"] or any(b["eq"] == e["id"] for e in d["equations"]), f"빈칸의 수식 {b['eq']!r} 없음")
        pre, post = text.split(b["hide"])
        out["blanks"].append({"line": r["a"], "pre": pre, "post": post, "answers": [b["hide"], *b["answers"]], "hints": b["hints"], "eq": b["eq"]})

    out["bugs"] = []
    for i, b in enumerate(d["bugs"]):
        r = resolve(lines, b["line"], f"{w}/bug{i}")
        text = lines[r["a"] - 1]
        need(text.count(b["find"]) == 1, f"버그 {b['find']!r} 이 줄 {r['a']} 에 정확히 한 번 있어야 함")
        code = text.split("#")[0]
        need(b["find"] in code, f"버그 {b['find']!r} 이 주석 안에 있음")
        out["bugs"].append({"line": r["a"], "good": text.strip(), "bad": text.replace(b["find"], b["replace"]), "symptom": b["symptom"], "why": b["why"]})

    out["quiz"] = d["quiz"]
    for q in d["quiz"]:
        need(0 <= q["answer"] < len(q["choices"]), f"퀴즈 정답 번호 오류: {q['q']}")

    out["experiments"] = []
    for x in d["experiments"]:
        code = src
        for old, new in x["edits"]:
            need(code.count(old) == 1, f"실험 {x['title']!r}: {old!r} 이 정확히 한 번 있어야 함 ({code.count(old)}번)")
            code = code.replace(old, new)
        out["experiments"].append({"title": x["title"], "code": code, "watch": x["watch"],
                                   "edits": [{"from": a, "to": b} for a, b in x["edits"]]})
    return out
