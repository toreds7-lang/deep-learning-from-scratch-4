"""대진표: 시드 배치, 부전승, 승자 진출, 최종 순위. 대국은 하지 않는 순수한 계산입니다."""


def seed_order(size):
    """1번과 2번 시드가 결승에서야 만나도록 자리를 정합니다. 예: 8 → 1 8 4 5 2 7 3 6"""
    order = [1]
    while len(order) < size:
        n = len(order) * 2 + 1
        order = [s for x in order for s in (x, n - x)]
    return order


def round_name(slots):
    return {2: "결승", 4: "준결승"}.get(slots, f"{slots}강")


def build(players, third_place=True):
    """시드 순서로 놓인 선수 id 목록으로 대진표를 만듭니다.

    자리는 2의 거듭제곱(size)으로 맞춥니다. 모자라는 size - n자리의 상대가 될 상위 시드는
    1회전을 부전승으로 통과합니다. 2회전부터는 언제나 짝이 맞으므로 홀수 문제가 다시 생기지 않습니다.
    """
    n = len(players)
    if n < 2:
        raise ValueError("두 명 이상이 필요합니다.")
    size = 2
    while size < n:
        size *= 2
    slots = [players[s - 1] if s <= n else None for s in seed_order(size)]

    matches, rounds, count = {}, [], size
    while count >= 2:
        r, ids = len(rounds), []
        for i in range(count // 2):
            mid = f"r{r + 1}m{i + 1}"
            m = new_match(mid, r, i, round_name(count))
            if r == 0:
                m["a"], m["b"] = slots[2 * i], slots[2 * i + 1]
            else:
                m["from"] = [f"r{r}m{2 * i + 1}", f"r{r}m{2 * i + 2}"]
            matches[mid] = m
            ids.append(mid)
        rounds.append(ids)
        count //= 2

    if third_place and n >= 4:  # 세 명이면 준결승 패자가 한 명뿐이라 3·4위전이 없습니다
        m = new_match("third", len(rounds) - 1, 1, "3·4위전")
        m["from"], m["losers"] = list(rounds[-2]), True
        matches["third"] = m

    for mid in rounds[0]:
        m = matches[mid]
        if m["b"] is None:
            m.update(status="done", winner=m["a"], by="bye")
    advance(matches)
    order = [mid for ids in rounds[:-1] for mid in ids if matches[mid]["by"] != "bye"]
    order += (["third"] if "third" in matches else []) + rounds[-1]
    return {"rounds": rounds, "matches": matches, "order": order}


def new_match(mid, r, slot, name):
    return {"id": mid, "round": r, "slot": slot, "name": name, "a": None, "b": None, "from": None, "losers": False,
            "status": "wait", "games": [], "score": [0, 0], "winner": None, "by": None}


def loser(m):
    return m["b"] if m["winner"] == m["a"] else m["a"]


def advance(matches):
    """끝난 경기의 승자(3·4위전은 패자)를 다음 경기의 자리에 넣습니다."""
    for m in matches.values():
        for side, src in zip("ab", m["from"] or ()):
            if matches[src]["status"] == "done":
                m[side] = loser(matches[src]) if m["losers"] else matches[src]["winner"]


def ready(matches):
    return [m for m in matches.values() if m["status"] == "wait" and m["a"] and m["b"]]


def ranking(draw):
    """[(순위, 선수 id)]. 같은 회전에서 진 선수는 공동 순위입니다."""
    matches, rounds = draw["matches"], draw["rounds"]
    final = matches[rounds[-1][0]]
    if final["status"] != "done" or any(m["status"] != "done" for m in matches.values()):
        return []
    table = [(1, final["winner"]), (2, loser(final))]
    for ids in reversed(rounds[:-1]):
        out = [loser(matches[mid]) for mid in ids if matches[mid]["by"] != "bye"]
        if "third" in matches and ids is rounds[-2]:
            out = []
            table += [(3, matches["third"]["winner"]), (4, loser(matches["third"]))]
        rank = len(table) + 1
        table += [(rank, p) for p in out]
    return table
