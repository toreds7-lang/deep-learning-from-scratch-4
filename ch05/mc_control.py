"""[보충] 5.4절 몬테카를로법으로 정책 제어하기

상태 가치 V만으로는 행동을 고를 수 없습니다(그 행동을 하면 어디로 가는지 알아야 하므로).
그래서 행동 가치 Q(s, a)를 배우고, Q가 가장 큰 행동을 고르는 쪽으로 정책을 개선합니다(식 5.3).
- 첫 번째 개선: ε-탐욕 정책. 가끔 다른 행동도 해 봐야 더 좋은 길을 찾을 수 있습니다.
- 두 번째 개선: 고정값 α. 정책이 계속 바뀌므로 최근의 수익을 더 중요하게 봅니다(1.5절).

예측해 보기: 시작 칸의 최대 Q 값은 최적 가치 0.9의 네제곱(0.656)보다 클까요, 작을까요?
"""
import os, sys; sys.path.append(os.path.join(os.path.dirname(__file__), '..')) # for importing the parent dirs
import numpy as np
from collections import defaultdict
from common.gridworld import GridWorld
from common.check import check_q  # [보충] 정답과 비교하는 도구
# from common.utils import greedy_probs


def greedy_probs(Q, state, epsilon=0, action_size=4):
    qs = [Q[(state, action)] for action in range(action_size)]
    max_action = np.argmax(qs)

    base_prob = epsilon / action_size
    action_probs = {action: base_prob for action in range(action_size)}  #{0: ε/4, 1: ε/4, 2: ε/4, 3: ε/4}
    action_probs[max_action] += (1 - epsilon)
    return action_probs


class McAgent:
    def __init__(self):
        self.gamma = 0.9
        self.epsilon = 0.1  # (첫 번째 개선) ε-탐욕 정책의 ε
        self.alpha = 0.1    # (두 번째 개선) Q 함수 갱신 시의 고정값 α
        self.action_size = 4

        random_actions = {0: 0.25, 1: 0.25, 2: 0.25, 3: 0.25}
        self.pi = defaultdict(lambda: random_actions)
        self.Q = defaultdict(lambda: 0)
        # self.cnts = defaultdict(lambda: 0)
        self.memory = []

    def get_action(self, state):
        action_probs = self.pi[state]
        actions = list(action_probs.keys())
        probs = list(action_probs.values())
        return np.random.choice(actions, p=probs)

    def add(self, state, action, reward):
        data = (state, action, reward)
        self.memory.append(data)

    def reset(self):
        self.memory.clear()

    def update(self):
        G = 0
        for data in reversed(self.memory):
            state, action, reward = data
            G = self.gamma * G + reward
            key = (state, action)
            # self.cnts[key] += 1
            # self.Q[key] += (G - self.Q[key]) / self.cnts[key]
            self.Q[key] += (G - self.Q[key]) * self.alpha
            self.pi[state] = greedy_probs(self.Q, state, self.epsilon)


env = GridWorld()
agent = McAgent()

episodes = 10000
for episode in range(episodes):
    state = env.reset()
    agent.reset()

    while True:
        action = agent.get_action(state)
        next_state, reward, done = env.step(action)

        agent.add(state, action, reward)
        if done:
            agent.update()
            break

        state = next_state

# [보충] 정답과 비교. 가끔 엉뚱한 행동을 하는 ε-탐욕 정책의 수익을 배우므로 최적 가치보다 조금 작음.
# 거의 가지 않는 칸 (1, 3)과 (2, 3)은 부정확할 수 있음
check_q(agent.Q, env, agent.gamma)

# [그림 5-17] 및 [그림 5-18]
env.render_q(agent.Q)
