"""10.4.1절 미니 알파제로: MCTS + 신경망 + 자기 대국

순수 MCTS(ch10/mcts.py)에서 바뀌는 것
- 어떤 수부터 볼까?        모두 똑같이 시작           → 정책 P가 유망하다고 한 수부터 (UCB → PUCT)
- 이 국면은 얼마나 좋을까? 끝까지 무작위로 두어 본다  → 가치 V로 바로 평가한다
      PUCT = (평균 결과) + c × P × sqrt(부모의 방문 횟수) / (1 + 그 수의 방문 횟수)

사람의 기보 없이 자기 자신과 두면서 배웁니다.
- 정책의 정답: MCTS가 각 수를 방문한 비율(탐색을 거친 판단은 신경망의 첫 느낌보다 정확하므로 따라 함)
- 가치의 정답: 그 판이 실제로 어떻게 끝났는지
탐색이 정책을 개선하고 신경망이 그것을 배우는 구조는 4장의 정책 반복법(평가 ↔ 개선)과 같습니다.

예측해 보기: 자기 대국 600판을 두고 나면, 탐색 없이 신경망의 첫 느낌만으로 정답을 고르는 비율은 얼마나 될까요?
"""
if '__file__' in globals():
    import os, sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
import random
from collections import deque
import numpy as np
np.int = int  # NumPy 1.24부터 없어진 이름. DeZero가 임포트될 때 필요함
import dezero
from dezero import Model
from dezero import optimizers
import dezero.functions as F
import dezero.layers as L
from common.utils import set_seed
from ch10.mcts import (START, Node, legal_moves, play, result, mcts, most_visited,
                       best_moves, make_test_boards, accuracy)


class PolicyValueNet(Model):  # 정책망과 가치망을 하나로: 판(9) → 128 → 64 → (수의 확률 9개, 결과 예측 1개)
    def __init__(self):
        super().__init__()
        self.l1 = L.Linear(128)
        self.l2 = L.Linear(64)
        self.l_pi = L.Linear(9)
        self.l_v = L.Linear(1)

    def forward(self, x):
        h = F.relu(self.l1(x))
        h = F.relu(self.l2(h))
        return F.log_softmax(self.l_pi(h)), F.tanh(self.l_v(h))

    def predict(self, board):  # 둘 수 있는 수의 확률과 결과 예측(-1~1)
        with dezero.no_grad():
            log_pi, v = self(np.array([board], dtype=np.float32))
        moves = legal_moves(board)
        probs = np.exp(log_pi.data[0][moves])
        return dict(zip(moves, probs / probs.sum())), float(v.data[0, 0])


def puct(parent, child, c=1.5):  # ★ 탐색 항에 신경망의 확률 P를 곱함
    return -child.q() + c * child.prior * np.sqrt(parent.n) / (1 + child.n)


def net_mcts(board, net, simulations, explore=False):
    root = Node()
    for _ in range(simulations):
        node, b, path = root, board, [root]

        while node.children:  # (1) 선택: UCB 대신 PUCT
            parent = node
            move = max(parent.children, key=lambda m: puct(parent, parent.children[m]))
            node, b = parent.children[move], play(b, move)
            path.append(node)

        value = result(b)
        if value is None:  # ★ (2) 확장 + (3) 평가: 끝까지 두어 보는 대신 신경망에 물어봄
            priors, value = net.predict(b)
            node.children = {m: Node(p) for m, p in priors.items()}
            if explore and node is root:  # 자기 대국에서는 첫 수의 확률에 잡음을 섞어 탐색
                noise = np.random.dirichlet([1.0] * len(priors))
                for child, eps in zip(node.children.values(), noise):
                    child.prior = 0.75 * child.prior + 0.25 * eps

        for node in reversed(path):  # (4) 역전파: mcts()와 같음
            node.n += 1
            node.w += value
            value = -value
    return root


def self_play(net, simulations=25):  # 한 판을 두고 (판, 방문 비율, 최종 결과)를 모음
    board, records = START, []
    while result(board) is None:
        root = net_mcts(board, net, simulations, explore=True)
        pi = np.zeros(9, dtype=np.float32)
        for move, child in root.children.items():
            pi[move] = child.n
        pi /= pi.sum()  # 많이 방문한 수일수록 큰 값
        records.append((board, pi))
        board = play(board, np.random.choice(9, p=pi))

    data, value = [], result(board)  # 마지막 판에서 둘 사람이 본 결과
    for b, pi in reversed(records):
        value = -value               # 한 수 앞은 상대 차례
        data.append((b, pi, value))
    return data


cells = np.arange(9).reshape(3, 3)  # 판을 돌리고 뒤집은 8가지 모양. 모양만 다를 뿐 같은 국면이므로 데이터가 8배가 되는 셈
SYMMETRIES = [np.rot90(c, k).reshape(-1) for c in (cells, np.fliplr(cells)) for k in range(4)]


def train_alphazero(iterations=30, games=20, updates=30, seed=0, callback=None):
    set_seed(seed)
    net = PolicyValueNet()
    optimizer = optimizers.Adam(0.002).setup(net)
    memory = deque(maxlen=5000)
    for i in range(iterations):
        for _ in range(games):
            memory.extend(self_play(net))
        for _ in range(updates):
            batch = random.sample(memory, min(64, len(memory)))
            turn = [random.choice(SYMMETRIES) for _ in batch]
            boards = np.array([np.array(x[0])[t] for x, t in zip(batch, turn)], dtype=np.float32)
            pi = np.stack([x[1][t] for x, t in zip(batch, turn)])
            value = np.array([[x[2]] for x in batch], dtype=np.float32)

            log_pi, v = net(boards)
            loss_pi = -F.sum(log_pi * pi) / len(batch)  # ★ 정책망은 탐색 결과를 따라 하고
            loss_v = F.mean_squared_error(v, value)     # ★ 가치망은 실제 결과를 맞힘
            net.cleargrads()
            (loss_pi + loss_v).backward()
            optimizer.update()
        if callback:
            callback(i + 1, net)
    return net


def intuition(net):  # 탐색 없이 정책망의 확률이 가장 큰 수를 고름
    def choose(board):
        probs, _ = net.predict(board)
        return max(probs, key=probs.get)
    return choose


def match(player, opponent, games=200):  # 선공과 후공을 번갈아 가며 대국(player가 이김, 비김, 짐)
    record = {1: 0, 0: 0, -1: 0}
    for game in range(games):
        board, players = START, [player, opponent] if game % 2 == 0 else [opponent, player]
        turn = 0
        while result(board) is None:
            board = play(board, players[turn % 2](board))
            turn += 1
        value = result(board)  # 지금 둘 사람의 눈으로 본 결과
        record[value if players[turn % 2] is player else -value] += 1
    return f'이김 {record[1]:3d}  비김 {record[0]:3d}  짐 {record[-1]:3d}'


if __name__ == '__main__':
    test_boards = make_test_boards()

    def report(iteration, net):
        if iteration % 5 == 0:
            print(f'자기 대국 {iteration * 20:3d}판   탐색 없이 고른 수의 정답률: {accuracy(intuition(net), test_boards):.1%}')

    set_seed()
    report(0, PolicyValueNet())
    net = train_alphazero(callback=report)

    print('---')
    print('한 수에 탐색하는 횟수   순수 MCTS   미니 알파제로')
    set_seed()
    for simulations in (10, 25, 50):
        pure = accuracy(lambda b: most_visited(mcts(b, simulations)), test_boards)
        ours = accuracy(lambda b: most_visited(net_mcts(b, net, simulations)), test_boards)
        print(f'{simulations:12d} {pure:21.1%} {ours:13.1%}')

    def perfect(board):  # 언제나 정답을 두는 상대. 이길 수는 없고 지지 않는 것이 최선
        return random.choice(best_moves(board))

    print('---')
    print('완벽한 상대와 200판')
    print('  순수 MCTS, 25번 탐색    :', match(lambda b: most_visited(mcts(b, 25)), perfect))
    print('  신경망만, 탐색 없음     :', match(intuition(net), perfect))
    print('  미니 알파제로, 25번 탐색:', match(lambda b: most_visited(net_mcts(b, net, 25)), perfect))

    # 결과 읽는 법
    # - 10번만 탐색해도 순수 MCTS가 50번 탐색한 것과 비슷함. 신경망이 유망한 수부터 보게 해 주기 때문
    # - 언제나 완벽한 것은 아님. 시드에 따라 200판 중 45판을 진 적도 있음
    # - 진짜 알파제로도 구조는 같음. 신경망이 훨씬 깊고, 한 수에 800번 탐색하며, 자기 대국을 수천만 판 함
