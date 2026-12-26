"""[보충] 6.5절 Q 러닝의 간단한 구현 (샘플 모델)

q_learning.py는 정책 pi와 b를 확률 분포로 들고 있었습니다(분포 모델). 그런데 필요한 것은 행동 하나뿐입니다.
Q에서 바로 행동을 뽑으면(샘플 모델) 정책을 저장할 필요가 없습니다. 1장의 get_action()과 같은 모양이 됩니다.

예측해 보기: 이번에는 1000 에피소드만 학습합니다. 모든 칸의 Q 값이 제대로 채워질까요?
"""
import os, sys; sys.path.append(os.path.join(os.path.dirname(__file__), '..'))  # for importing the parent dirs
from collections import defaultdict
import numpy as np
from common.gridworld import GridWorld
from common.check import check_q  # [보충] 정답과 비교하는 도구


class QLearningAgent:
    def __init__(self):
        self.gamma = 0.9
        self.alpha = 0.8
        self.epsilon = 0.1
        self.action_size = 4
        self.Q = defaultdict(lambda: 0)

    def get_action(self, state):
        if np.random.rand() < self.epsilon:  # epsilon의 확률로 무작위 행동
            return np.random.choice(self.action_size)
        else:                                # (1 - epsilon)의 확률로 탐욕 행동
            qs = [self.Q[state, a] for a in range(self.action_size)]
            return np.argmax(qs)

    def update(self, state, action, reward, next_state, done):
        if done:
            next_q_max = 0
        else:
            next_qs = [self.Q[next_state, a] for a in range(self.action_size)]
            next_q_max = max(next_qs)

        target = reward + self.gamma * next_q_max
        self.Q[state, action] += (target - self.Q[state, action]) * self.alpha


env = GridWorld()
agent = QLearningAgent()

episodes = 1000
for episode in range(episodes):
    state = env.reset()

    while True:
        action = agent.get_action(state)
        next_state, reward, done = env.step(action)

        agent.update(state, action, reward, next_state, done)
        if done:
            break
        state = next_state

# [보충] 정답과 비교. 좋은 길을 일찍 찾으면 그쪽으로만 다니므로 오른쪽 아래 칸들은 덜 배움.
# Q 값이 모두 0인 칸의 행동 UP은 배운 것이 아니라 동점일 때 첫 번째 행동을 고른 결과
check_q(agent.Q, env, agent.gamma)
env.render_q(agent.Q)
