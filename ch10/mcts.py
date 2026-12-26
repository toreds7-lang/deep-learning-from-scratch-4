"""10.4.1절 몬테카를로 트리 탐색(MCTS): 틱택토에서 미리 내다보기

모든 수를 끝까지 따져 보는 대신, 유망한 수를 더 많이 살펴봅니다. 다음 네 단계를 되풀이합니다.
  (1) 선택      : 지금까지의 결과를 보고 유망한 수를 따라 내려간다
  (2) 확장      : 처음 온 국면이면 그다음 수들을 트리에 붙인다
  (3) 시뮬레이션: 거기서부터 끝까지 아무렇게나 두어 본다 (5장의 몬테카를로법)
  (4) 역전파    : 이겼는지 졌는지를 지나온 모든 국면에 기록한다
(1)은 1장의 밴디트 문제와 같습니다. 칸 하나하나가 슬롯머신입니다. ε-탐욕 정책 대신 덜 해 본 수에 가산점을 주는
UCB(Upper Confidence Bound)를 씁니다.
      UCB = (평균 결과) + c × sqrt( ln(부모의 방문 횟수) / (그 수의 방문 횟수) )

예측해 보기: 아래 판에서 X가 둘 차례입니다. 숫자는 칸의 번호입니다. X는 어디에 두어야 할까요?
       X | 1 | 2
      ---+---+---
       3 | O | 5
      ---+---+---
       6 | O | X
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
import random
from functools import lru_cache
import numpy as np
from common.utils import set_seed

# ----- 게임 규칙: 판은 길이 9인 튜플이고, 언제나 '지금 둘 사람'의 눈으로 봄 (1 = 내 돌, -1 = 상대 돌, 0 = 빈칸)
LINES = [(0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6)]
START = (0,) * 9


def legal_moves(board):
    return [i for i in range(9) if board[i] == 0]


def play(board, move):  # 돌을 놓고 판을 상대의 눈으로 뒤집어 돌려줌
    board = list(board)
    board[move] = 1
    return tuple(-x for x in board)


def result(board):  # 지금 둘 사람의 결과: -1 = 방금 상대가 이김, 0 = 비김, None = 아직 안 끝남
    if any(board[a] == board[b] == board[c] == -1 for a, b, c in LINES):
        return -1
    return 0 if 0 not in board else None


# ----- 몬테카를로 트리 탐색
class Node:  # 게임 트리의 한 국면
    def __init__(self, prior=0.0):
        self.prior = prior    # 신경망이 매긴 확률 P(순수 MCTS에서는 쓰지 않음. alphazero.py에서 사용)
        self.n = 0            # 방문한 횟수 N
        self.w = 0.0          # 결과의 합 W(이 국면에서 둘 사람의 눈으로)
        self.children = {}    # 수 → 다음 국면

    def q(self):              # 평균 결과 Q = W / N
        return self.w / self.n if self.n else 0.0


def rollout(board):  # 끝까지 아무렇게나 두어 보고 결과를 돌려줌
    sign = 1
    while result(board) is None:
        board = play(board, random.choice(legal_moves(board)))
        sign = -sign  # 둘 사람이 바뀌면 결과의 부호도 바뀜
    return sign * result(board)


def ucb(parent, child, c=1.4):  # ★ 평균이 좋은 수 + 덜 해 본 수
    if child.n == 0:
        return float('inf')
    return -child.q() + c * np.sqrt(np.log(parent.n) / child.n)  # 자식은 상대 차례라 부호를 뒤집음


def mcts(board, simulations):
    root = Node()
    for _ in range(simulations):
        node, b, path = root, board, [root]

        while node.children:  # (1) 선택: UCB가 가장 큰 수를 따라 내려감
            parent = node
            move = max(parent.children, key=lambda m: ucb(parent, parent.children[m]))
            node, b = parent.children[move], play(b, move)
            path.append(node)

        if result(b) is None:  # (2) 확장: 다음 수들을 트리에 붙임
            node.children = {m: Node() for m in legal_moves(b)}

        value = rollout(b)  # (3) 시뮬레이션

        for node in reversed(path):  # (4) 역전파: 지나온 국면에 결과를 더함
            node.n += 1
            node.w += value
            value = -value
    return root


def most_visited(root):  # 평균이 가장 좋은 수가 아니라 가장 많이 방문한 수를 고름(몇 번 안 해 본 수의 평균은 운일 수 있음)
    return max(root.children, key=lambda m: root.children[m].n)


# ----- 정답과 비교: 틱택토는 작아서 4장처럼 끝에서부터 거꾸로 계산할 수 있음
@lru_cache(maxsize=None)
def solve(board):  # 양쪽이 완벽하게 둘 때의 결과
    r = result(board)
    return r if r is not None else max(-solve(play(board, m)) for m in legal_moves(board))


def best_moves(board):  # 정답인 수의 목록
    return [m for m in legal_moves(board) if -solve(play(board, m)) == solve(board)]


def make_test_boards(count=500):  # 잘못 고를 수 있는 국면만 모아 count개를 뽑음
    seen, stack = set(), [START]
    while stack:
        b = stack.pop()
        if b not in seen and result(b) is None:
            seen.add(b)
            stack.extend(play(b, m) for m in legal_moves(b))
    hard = [b for b in sorted(seen) if len(best_moves(b)) < len(legal_moves(b))]
    return random.Random(1).sample(hard, count)


def accuracy(choose, test_boards):  # 정답인 수를 고른 비율
    return np.mean([choose(b) in best_moves(b) for b in test_boards])


if __name__ == '__main__':
    board = (1, 0, 0,
             0, -1, 0,
             0, -1, 1)  # 1 = X(지금 둘 사람), -1 = O
    set_seed()
    for simulations in (20, 100, 500):
        root = mcts(board, simulations)
        visits = {move: child.n for move, child in root.children.items()}
        print(f'탐색 {simulations:3d}번   수마다 방문한 횟수: {visits}   -> {most_visited(root)}번 칸')
    print('수마다 평균 결과:', {move: round(-child.q(), 2) for move, child in root.children.items()})
    # 정답은 1번. 막지 않으면 O가 1, 4, 7번을 이어 이김. 탐색할수록 방문이 정답에 몰림

    print('---')
    print('완벽하게 두면 빈 판의 결과는', solve(START), '(0 = 비김)')
    test_boards = make_test_boards()
    set_seed()
    print(f'아무렇게나 둘 때의 정답률: {accuracy(lambda b: random.choice(legal_moves(b)), test_boards):.1%}')
    for simulations in (10, 25, 50, 100, 200):
        rate = accuracy(lambda b: most_visited(mcts(b, simulations)), test_boards)
        print(f'한 수에 {simulations:3d}번 탐색할 때 : {rate:.1%}')
    # 신경망도 학습도 없이 얻은 결과. 대신 둘 때마다 처음부터 다시 탐색해야 함 → alphazero.py
