"""slides/ 와 study/ 를 읽어 휴대폰 앱에 넣을 웹 파일을 www/ 에 만든다.

    python mobile_study/tools/build_web.py

원본 폴더는 읽기만 한다. 슬라이드나 레슨을 고쳤다면 이 스크립트를 다시 실행하면 된다.
AI 기능에 쓰이는 파일(engine.py, prompts/, chat.js, 예측 질문, 추천 질문)은 넣지 않는다.
"""
import json
import re
import shutil
import sys
import time
from html import unescape
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
ROOT = HERE.parent
SLIDES, STUDY, WEB, OUT = ROOT / "slides", ROOT / "study", HERE / "web", HERE / "www"
REC = STUDY / "recorded"
sys.path.insert(0, str(STUDY))
sys.dont_write_bytecode = True

import content  # noqa: E402
from content.dsl import compile_lesson  # noqa: E402

DECK_RE = re.compile(r"(ch\d\d_\w+|bridge)\.html")
VERSION = json.loads((HERE / "version.json").read_text(encoding="utf-8"))


def slug(s):
    return s.replace("/", "_").replace(".py", "")


def load(path):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def dump(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def swap(text, old, new, where):
    """원본이 바뀌어 고칠 자리를 못 찾으면 조용히 넘어가지 않고 멈춘다."""
    if text.count(old) != 1:
        sys.exit(f"{where}: 바꿀 자리를 정확히 한 번 찾아야 하는데 {text.count(old)}번 나왔습니다 → {old!r}")
    return text.replace(old, new)


# ───────────────────────── 레슨 ─────────────────────────
def lessons():
    used = set()
    for lid, src in content.LESSONS.items():
        d = compile_lesson(src)
        for k in ("ask", "predict"):                       # AI 에게 묻는 문장
            d.pop(k)
        file = "ch04/gridworld_play.py" if d["file"] == "common/gridworld.py" else d["file"]
        runs = (load(REC / "runs" / (slug(file) + ".json")) if file else None) or {}
        d["trace"] = load(REC / "traces" / (slug(lid) + ".json"))
        d["notebook"] = load(REC / "notebooks" / (slug(lid) + ".json"))
        d["run"] = runs.get("base")
        for x in d["experiments"]:
            x.pop("code")
            x["run"] = runs.get("exps", {}).get(x["title"])
        for r in [d["run"], d["notebook"], *(x["run"] for x in d["experiments"])]:
            used.update((r or {}).get("figs") or [])
        dump(OUT / "data" / "lessons" / (slug(lid) + ".json"), d)
    (OUT / "img").mkdir(parents=True, exist_ok=True)
    for n in used:
        shutil.copyfile(REC / "img" / n, OUT / "img" / n)
    dump(OUT / "data" / "curriculum.json", [
        {"no": no, "title": title, "lessons": [{"id": l["id"], "title": l["title"], "file": l["file"], "deck": l["deck"]} for l in ls]}
        for no, title, ls in content.CHAPTERS])
    return len(content.LESSONS), len(used)


# ───────────────────────── 슬라이드 ─────────────────────────
def plain(s):
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", s))).strip()


def decks():
    shutil.copytree(SLIDES / "assets", OUT / "slides" / "assets", copy_function=shutil.copyfile, dirs_exist_ok=True,
                    ignore=shutil.ignore_patterns("deck.js"))          # 휴대폰용 엔진(mdeck.js)이 대신한다
    for n in ("mdeck.js", "mobile.css"):
        shutil.copyfile(WEB / "deck" / n, OUT / "slides" / "assets" / n)

    js = OUT / "slides" / "assets" / "js"
    p = js / "demos.js"                                     # 데모 그림을 화면 너비에 맞춘다
    p.write_text(swap(p.read_text(encoding="utf-8"), "function canvas(parent, w, h) {",
                      "function canvas(parent, w, h) {\n    if (window.MDeck && window.MDeck.canvasWidth) w = window.MDeck.canvasWidth(parent, w);", "demos.js"), encoding="utf-8")

    index = (SLIDES / "index.html").read_text(encoding="utf-8")
    cards = {m[1]: m[0] for m in re.finditer(r'<a class="chap" href="([^"]+)".*?</a>', index, re.S)}
    tocs = {m[1]: m[0] for m in re.finditer(r'<details class="toc"[^>]*>.*?href="([^"]+)".*?</details>', index, re.S)}
    out = []
    for p in sorted(SLIDES.glob("*.html")):
        if not DECK_RE.fullmatch(p.name):
            continue
        t = p.read_text(encoding="utf-8")
        t = swap(t, '<script defer src="assets/js/deck.js"></script>', '<script defer src="assets/mdeck.js"></script>', p.name)
        t = swap(t, "</head>", '<link rel="stylesheet" href="assets/mobile.css">\n</head>', p.name)
        (OUT / "slides" / p.name).write_text(t, encoding="utf-8")
        d = {"file": p.name, "n": len(re.findall(r'<section class="slide', t)), "demos": len(re.findall(r"data-demo=", t))}
        if p.name == "bridge.html":
            d |= {"no": "", "title": "장과 장 사이", "desc": "앞 장에서 무엇이 바뀌어 다음 장이 되었는지 개념, 수식, 코드, 흐름도로 나란히 비교합니다.",
                  "links": [[plain(b), a] for a, b in re.findall(r'<a(?: class="main")? href="(bridge\.html#\w+)">(.*?)</a>', index)]}
        else:
            c = cards[p.name]
            d |= {"no": re.search(r"CHAPTER<b>(\d+)</b>", c)[1], "title": plain(re.search(r"<h3>(.*?)</h3>", c)[1]), "desc": plain(re.search(r"<p>(.*?)</p>", c)[1]),
                  "toc": [[m[1], plain(m[2]), m[3]] for m in re.finditer(r'<li class="(\w+)"><span>(.*?)</span><span class="pg">(.*?)</span>', tocs.get(p.name, ""))]}
        out.append(d)
    parts = [[plain(a), plain(b)] for a, b in re.findall(r'<div class="part"><h3>(.*?)</h3><p>(.*?)</p>', index)]
    order = sorted((d for d in out if d["no"]), key=lambda d: int(d["no"])) + [d for d in out if not d["no"]]
    dump(OUT / "data" / "decks.json", {"parts": parts, "decks": order})
    return len(out), sum(d["n"] for d in out)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    began = time.time() - 2
    d = decks()
    l = lessons()
    for n in ("index.html", "app.css"):
        shutil.copyfile(WEB / n, OUT / n)
    shutil.copytree(WEB / "js", OUT / "js", copy_function=shutil.copyfile, dirs_exist_ok=True)
    (OUT / "vendor").mkdir(exist_ok=True)
    shutil.copyfile(STUDY / "web" / "vendor" / "mermaid.min.js", OUT / "vendor" / "mermaid.min.js")
    dump(OUT / "data" / "version.json", VERSION)
    stale = [p for p in OUT.rglob("*") if p.is_file() and p.stat().st_mtime < began]
    if stale:
        sys.exit("예전 빌드의 파일이 남아 있습니다. 지운 뒤 다시 실행해 주세요.\n" + "\n".join(map(str, stale)))

    for p in OUT.rglob("*"):                                # AI 기능이 섞여 들어오지 않았는지 확인
        if p.suffix in (".js", ".html", ".json") and "vendor" not in p.parts and re.search(r"/api/ask|engine\.py|claude auth", p.read_text(encoding="utf-8")):
            sys.exit(f"AI 기능이 남아 있습니다: {p}")
    size = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print(f"www/ 완성 · 슬라이드 묶음 {d[0]}개({d[1]}장) · 레슨 {l[0]}개 · 실행 그림 {l[1]}개 · {size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
