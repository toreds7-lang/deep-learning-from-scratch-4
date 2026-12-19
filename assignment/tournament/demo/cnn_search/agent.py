"""참고 답안: 학습한 Q 함수를 길잡이로 쓰는 몬테카를로 트리 탐색(MCTS). 학생에게 나누어 주지 마세요.

10장의 알파고와 같은 생각입니다. 신경망이 좋아 보인다고 한 수부터 살펴보고(prior),
더 둘 수 없을 때까지 두어 보는 대신 신경망이 매긴 값으로 판을 평가합니다(value).
신경망과 학습은 cnn.py에 있습니다.
"""
import time

import numpy as np

import cnn
from gomoku import TIME_LIMIT, Gomoku

ABOUT = "CNN + 자기 대국 DQN + MCTS"
C_PUCT = 1.0        # 클수록 덜 살펴본 수를 더 시도합니다
TEMPERATURE = 0.1   # 작을수록 Q 값이 큰 수에 집중합니다


class Node:
    """판 하나. value는 이 판에서 둘 차례인 사람이 본 가치입니다."""

    def __init__(self, env, net):
        self.env, self.children = env, {}
        if env.done:
            self.value = -1.0 if env.winner else 0.0  # 방금 상대가 이겼거나 비긴 판
            return
        self.actions = env.legal_actions()
        self.n, self.w = np.zeros((2, len(self.actions)))
        qs = net.q_values(env.state()[None])[0][self.actions]
        self.value = float(qs.max())
        p = np.exp((qs - qs.max()) / TEMPERATURE)
        self.prior = p / p.sum()

    def select(self):
        q = np.where(self.n > 0, self.w / np.maximum(self.n, 1), self.value)
        return int((q + C_PUCT * self.prior * np.sqrt(self.n.sum() + 1) / (1 + self.n)).argmax())


class Agent:
    def __init__(self, weights=None):
        self.net = cnn.Agent(weights)

    def act(self, state):
        root, end = Node(Gomoku.from_state(state), self.net), time.perf_counter() + TIME_LIMIT * 0.8
        while time.perf_counter() < end:
            node, path = root, []
            while not node.env.done:
                i = node.select()
                path.append((node, i))
                if i not in node.children:
                    env = node.env.copy()
                    env.step(node.actions[i])
                    node.children[i] = node = Node(env, self.net)
                    break
                node = node.children[i]
            value = node.value
            for parent, i in reversed(path):  # 한 수 위로 올라갈 때마다 입장이 바뀝니다
                value = -value
                parent.n[i] += 1
                parent.w[i] += value
        return int(root.actions[root.n.argmax()])


if __name__ == "__main__":
    cnn.train()
