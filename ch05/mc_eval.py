"""[보충] 5.3절 몬테카를로법으로 정책 평가하기

에피소드를 끝까지 해 보고, 각 상태에서 실제로 얻은 수익 G의 평균을 가치로 삼습니다(식 5.2).
4장과 달리 환경의 규칙(next_state, reward)을 쓰지 않고 step()으로 겪은 경험만 씁니다.
수익은 G = r + γG를 이용해 뒤에서부터 계산합니다. 한 번 훑기만 하면 모든 상태의 G를 얻습니다.

예측해 보기: 4장의 정책 평가([그림 4-13])와 비슷한 값이 나올까요? 몇 번쯤 틀릴까요?
"""
import os, sys; sys.path.append(os.path.join(os.path.dirname(__file__), '..'))  # for importing the parent dirs
from collections import defaultdict
import numpy as np
from common.gridworld import GridWorld
from common.check import check_v  # [보충] 정답과 비교하는 도구


class RandomAgent:
    def __init__(self):
        self.gamma = 0.9
        self.action_size = 4

        random_actions = {0: 0.25, 1: 0.25, 2: 0.25, 3: 0.25}
        self.pi = defaultdict(lambda: random_actions)
        self.V = defaultdict(lambda: 0)
        self.cnts = defaultdict(lambda: 0)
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

    def eval(self):
        G = 0
        for data in reversed(self.memory):  # 역방향으로(reversed) 따라가기
            state, action, reward = data
            G = self.gamma * G + reward
            self.cnts[state] += 1
            self.V[state] += (G - self.V[state]) / self.cnts[state]


env = GridWorld()
agent = RandomAgent()

episodes = 1000
for episode in range(episodes):  # 에피소드 1000번 수행
    state = env.reset()
    agent.reset()

    while True:
        action = agent.get_action(state)             # 행동 선택
        next_state, reward, done = env.step(action)  # 행동 수행

        agent.add(state, action, reward)  # (상태, 행동, 보상) 저장
        if done:   # 목표에 도달 시
            agent.eval()  # 몬테카를로법으로 가치 함수 갱신
            break         # 다음 에피소드 시작

        state = next_state

check_v(agent.V, env, agent.gamma)  # [보충] 4장의 방법으로 구한 정답과 비교

# [그림 5-12] 몬테카를로법으로 얻은 가치 함수
env.render_v(agent.V)
