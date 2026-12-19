"""연습 상대: 학습하지 않고 사람이 정한 규칙으로 둡니다.

다섯 칸짜리 줄을 모두 살펴서, 내 돌이나 상대 돌이 많이 모인 줄에 높은 점수를 줍니다.
이길 수 있으면 이기고, 질 것 같으면 막습니다.

실력을 재는 상대로만 쓰세요. 이런 규칙을 여러분의 에이전트에 넣는 것은 규칙 위반입니다.
"""
import numpy as np

from gomoku import ACTIONS, DIRECTIONS, SIZE, WIN

ABOUT = "규칙 기반"

# LINES[i] = 다섯 칸짜리 줄 하나에 들어 있는 칸 번호 5개
LINES = np.array([
    [(y + dy * k) * SIZE + (x + dx * k) for k in range(WIN)]
    for y in range(SIZE) for x in range(SIZE) for dy, dx in DIRECTIONS
    if 0 <= y + dy * (WIN - 1) < SIZE and 0 <= x + dx * (WIN - 1) < SIZE
])
MINE = np.array([1, 10, 100, 1000, 100000])    # 내 돌만 0~4개 있는 줄의 점수
THEIRS = np.array([1, 8, 80, 800, 20000])      # 상대 돌만 0~4개 있는 줄의 점수


class Agent:
    def __init__(self, weights=None):
        pass

    def act(self, state):
        cells = state.reshape(-1)
        mine = (cells[LINES] == 1).sum(axis=1)
        theirs = (cells[LINES] == -1).sum(axis=1)
        value = np.where(theirs == 0, MINE[np.minimum(mine, 4)], 0) + \
                np.where(mine == 0, THEIRS[np.minimum(theirs, 4)], 0)

        score = np.zeros(ACTIONS)
        np.add.at(score, LINES.reshape(-1), np.repeat(value, WIN))
        score[cells != 0] = -1
        return int(np.random.choice(np.flatnonzero(score == score.max())))
