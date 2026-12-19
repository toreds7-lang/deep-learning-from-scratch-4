"""콘텐츠 검사: 모든 수식·플로차트·빈칸·버그의 코드 연결이 실제 소스와 맞는지 확인합니다.
    python study/tools/check.py
"""
import ast, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.stdout.reconfigure(encoding="utf-8")
import content
from content.dsl import ContentError, compile_lesson

errors, n = [], {"equations": 0, "terms": 0, "nodes": 0, "blanks": 0, "bugs": 0, "quiz": 0, "experiments": 0}
for lid, l in content.LESSONS.items():
    try:
        c = compile_lesson(l)
    except ContentError as e:
        errors.append(str(e)); continue
    n["equations"] += len(c["equations"]); n["terms"] += sum(len(e["terms"]) for e in c["equations"])
    n["nodes"] += len(c["flow"]["nodes"]) if c["flow"] else 0
    for k in ("blanks", "bugs", "quiz", "experiments"):
        n[k] += len(c[k])
    def ok(code, what):
        try: ast.parse(code)
        except SyntaxError as e: errors.append(f"{lid}: {what} 문법 오류 → {e}")
    if c["source"]: ok(c["source"], "원본")
    lines = c["source"].split("\n")
    for i, b in enumerate(c["bugs"]):
        ok("\n".join(lines[:b["line"] - 1] + [b["bad"]] + lines[b["line"]:]), f"버그 {i}")
    for x in c["experiments"]:
        ok(x["code"], "실험 " + x["title"])
    for b in c["blanks"]:
        for a in b["answers"]:
            ok("\n".join(lines[:b["line"] - 1] + [b["pre"] + a + b["post"]] + lines[b["line"]:]), f"빈칸 정답 {a!r}")
    deck = Path(__file__).resolve().parents[2] / "slides" / c["deck"]
    total = deck.read_text(encoding="utf-8").count('<section class="slide')
    if not all(1 <= s <= total for s in c["slides"]):
        errors.append(f"{lid}: 슬라이드 번호가 범위를 벗어남 (1~{total})")
print(f"레슨 {len(content.LESSONS)}개 ·", " · ".join(f"{k} {v}" for k, v in n.items()))
for e in errors: print("✗", e)
print("모두 정상" if not errors else f"문제 {len(errors)}개")
sys.exit(bool(errors))
