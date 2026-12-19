"""예시: 학습하지 않고 몬테카를로 트리 탐색(MCTS)만 씁니다.

학습한 것이 없으므로 과제의 조건에 맞지 않습니다. 참가자 화면에서 "학습 효과 불분명"으로 표시됩니다.
"""
import math
import time

import numpy as np

from gomoku import TIME_LIMIT, Gomoku

ABOUT = "탐색만 (학습 없음)"


class Node:
    def __init__(self, env):
        self.env, self.children = env, {}
        self.untried = list(np.random.permutation(env.legal_actions())) if not env.done else []
        self.n, self.w = 0, 0.0   # w는 이 판을 만든 사람이 얻은 점수


def rollout(env):
    env = env.copy()
    start = env.turn
    for a in np.random.permutation(env.legal_actions()):
        if env.done:
            break
        env.step(a)
    return env.winner * -start  # 방금 둔 사람의 점수


class Agent:
    def __init__(self, weights=None):
        pass

    def act(self, state):
        root, end = Node(Gomoku.from_state(state)), time.perf_counter() + TIME_LIMIT * 0.8
        while time.perf_counter() < end:
            node, path = root, [root]
            while not node.untried and node.children:
                node = max(node.children.values(), key=lambda c: c.w / c.n + 1.0 * math.sqrt(math.log(node.n) / c.n))
                path.append(node)
            if node.untried:
                env = node.env.copy()
                a = int(node.untried.pop())
                env.step(a)
                node.children[a] = node = Node(env)
                path.append(node)
            score = rollout(node.env) if not node.env.done else abs(node.env.winner)
            for visited in reversed(path):
                visited.n += 1
                visited.w += score
                score = -score
        return max(root.children, key=lambda a: root.children[a].n)
