"""실력 확인과 제출 파일 만들기. 대회와 똑같은 조건에서 실행합니다.

    python check.py                 연습 상대들과 10판씩 두기
    python check.py --games 30      더 많이 두기(판 수가 많을수록 정확합니다)
    python check.py --show rule     규칙 봇과 둔 두 판을 글자로 보기 (random, starter, rule)
    python check.py --zip 홍길동    제출 파일 홍길동.zip 만들기
"""
import argparse
import sys
import zipfile
from pathlib import Path

from gomoku import SIZE, TIME_LIMIT
from referee import RESERVE, AgentError, Player, play_pairs, points

HERE = Path(__file__).resolve().parent
RIVALS = [("random", "무작위"), ("starter", "기본 에이전트"), ("rule", "규칙 봇")]
REASON = {"illegal": "둘 수 없는 자리", "timeout": "시간 초과", "error": "실행 오류", "start": "불러오기 실패"}
NOT_SUBMITTED = {"gomoku.py", "referee.py", "check.py", "name.txt", "README.md", "requirements.txt"}
SKIP_DIRS = {"bots", "__pycache__"}


def compare(games):
    """네 상대와 차례로 두고 결과를 출력합니다. 고쳐야 할 점이 있으면 목록으로 돌려줍니다."""
    problems, faults, slowest = [], {}, 0.0
    if not (HERE / "weights.pt").exists():
        problems.append("weights.pt가 없습니다. 먼저 python agent.py로 학습하세요.")
    with Player(HERE) as me:
        rivals = [(label, HERE / "bots" / key, True) for key, label in RIVALS] + [("학습 전 자신", HERE, False)]
        for label, folder, trained in rivals:
            score, won, lost = 0.0, [], []
            with Player(folder, trained) as rival:
                for n, game in enumerate(play_pairs(me, rival, f"check/{label}"), 1):
                    if game["reason"] == "start":
                        sys.exit(f"\n에이전트를 불러오지 못했습니다.\n\n{game['detail']}")
                    score += points(game)[0]
                    slowest = max(slowest, game["slowest"]["a"])
                    if game["winner"] == "a":
                        won.append(len(game["moves"]))
                    if game["winner"] == "b":
                        lost.append(len(game["moves"]))
                        if game["reason"] != "five":
                            if game["reason"] not in faults:  # 같은 종류의 반칙은 처음 한 번만 보여 줍니다
                                print(f"\n\n[{REASON[game['reason']]}] {game['detail']}\n")
                            faults[game["reason"]] = faults.get(game["reason"], 0) + 1
                    print(f"\r  {label}: {n}/{games}판", end="", flush=True)
                    if n == games:
                        break
            speed = f"  이긴 판 평균 {sum(won) / len(won):.0f}수" if won else ""
            speed += f"  진 판 평균 {sum(lost) / len(lost):.0f}수" if lost else ""
            print(f"\r  {label} 상대로 {games}판 중 {score:g}점{speed}")
    print(f"\n  가장 오래 걸린 수: {slowest:.2f}초 (제한 {TIME_LIMIT:g}초)")
    problems += [f"{REASON[kind]}로 {n}판을 졌습니다. 위에 나온 내용을 확인하세요." for kind, n in faults.items()]
    if slowest > TIME_LIMIT:
        problems.append(f"한 수에 {TIME_LIMIT:g}초를 넘겼습니다. 넘긴 시간의 합이 한 판에 {RESERVE:g}초를 넘으면 집니다.")
    if score < games * 0.8:
        problems.append("학습 전 자신을 확실히 이기지 못합니다. 학습이 실력에 도움이 되는지 확인하세요.")
    return problems


def show(rival):
    label = dict(RIVALS)[rival]
    with Player(HERE) as me, Player(HERE / "bots" / rival) as bot:
        for n, game in enumerate(play_pairs(me, bot, "show"), 1):
            mine = "흑(홀수)" if game["black"] == "a" else "백(짝수)"
            result = {"a": "승리", "b": "패배", None: "무승부"}[game["winner"]]
            print(f"\n{n}판: {label} 상대, 나는 {mine}, {result}. 숫자는 둔 순서입니다.\n")
            order = {a: i for i, a in enumerate(game["moves"], 1)}
            for y in range(SIZE):
                print("  " + " ".join(f"{order.get(y * SIZE + x, '·'):>2}" for x in range(SIZE)))
            if game["detail"]:
                print("\n" + game["detail"])
            if n == 2:
                return


def make_zip(name):
    files = [p for p in sorted(HERE.rglob("*")) if p.is_file() and p.suffix not in (".zip", ".pyc", ".ipynb")
             and not any(part in SKIP_DIRS or part.startswith(".") or part == "venv" for part in p.relative_to(HERE).parts)
             and p.relative_to(HERE).as_posix() not in NOT_SUBMITTED]
    path = HERE / f"{name}.zip"
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("name.txt", name)
        for p in files:
            z.write(p, p.relative_to(HERE).as_posix())
    print(f"\n{path.name}을 만들었습니다({path.stat().st_size / 1e6:.1f}MB). 들어 있는 파일:")
    for p in files:
        print("  " + p.relative_to(HERE).as_posix())


def main():
    parser = argparse.ArgumentParser(description="실력 확인과 제출 파일 만들기")
    parser.add_argument("--games", type=int, default=10, help="상대마다 두는 판 수")
    parser.add_argument("--show", choices=[key for key, _ in RIVALS], help="이 상대와 둔 판을 글자로 보기")
    parser.add_argument("--zip", metavar="이름", help="제출 파일 만들기")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    try:
        if args.show:
            return show(args.show)
        print("\n실력을 확인합니다. 이기면 1점, 비기면 0.5점입니다.\n")
        problems = compare(max(2, args.games + args.games % 2))
    except AgentError as e:
        sys.exit(f"\n에이전트를 실행하지 못했습니다.\n\n{e.detail}")

    if problems:
        print("\n확인할 점")
        for p in problems:
            print("  - " + p)
    if args.zip:
        if not (HERE / "weights.pt").exists():
            sys.exit("\nweights.pt가 없어서 제출 파일을 만들지 않았습니다.")
        if set(args.zip) & set('\\/:*?"<>|'):
            sys.exit('\n이름에 \\ / : * ? " < > | 는 쓸 수 없습니다.')
        make_zip(args.zip.strip())
    elif not problems:
        print("\n문제가 없습니다. 제출 파일은 python check.py --zip 이름 으로 만듭니다.")


if __name__ == "__main__":
    main()
