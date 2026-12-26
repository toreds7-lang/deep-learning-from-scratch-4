"""[보충] 6.1절 TD법으로 정책 평가하기

수익 G를 끝까지 기다리지 않습니다. 한 걸음 뒤의 보상과 다음 상태의 '현재 추정치'로 대신합니다(식 6.9).
    V(S) += α { R + γV(S') - V(S) }
                └─ TD 목표 ─┘
4장은 규칙이 필요하고, 5장은 에피소드가 끝나야 배웁니다. TD법은 규칙 없이도 한 걸음마다 배웁니다.

예측해 보기: ch05/mc_eval.py와 같은 문제(무작위 정책, 1000 에피소드)입니다. 결과도 비슷할까요?
"""
import os, sys; sys.path.append(os.path.join(os.path.dirname(__file__), '..'))  # for importing the parent dirs
from collections import defaultdict
import numpy as np
from common.gridworld import GridWorld
from common.check import check_v  # [보충] 정답과 비교하는 도구


class TdAgent:
    def __init__(self):
        self.gamma = 0.9
        self.alpha = 0.01
        self.action_size = 4

        random_actions = {0: 0.25, 1: 0.25, 2: 0.25, 3: 0.25}
        self.pi = defaultdict(lambda: random_actions)
        self.V = defaultdict(lambda: 0)

    def get_action(self, state):
        action_probs = self.pi[state]
        actions = list(action_probs.keys())
        probs = list(action_probs.values())
        return np.random.choice(actions, p=probs)

    def eval(self, state, reward, next_state, done):
        next_V = 0 if done else self.V[next_state]  # 목표 지점의 가치 함수는 0
        target = reward + self.gamma * next_V
        self.V[state] += (target - self.V[state]) * self.alpha


env = GridWorld()
agent = TdAgent()

episodes = 1000
for episode in range(episodes):
    state = env.reset()

    while True:
        action = agent.get_action(state)
        next_state, reward, done = env.step(action)

        agent.eval(state, reward, next_state, done)  # 매번 호출
        if done:
            break
        state = next_state

check_v(agent.V, env, agent.gamma)  # [보충] 4장의 방법으로 구한 정답과 비교

# [그림 6-5] TD법으로 얻은 가치 함수
env.render_v(agent.V)
